/**
 * Cloudflare zone analytics, served as `?action=cloudflare` on
 * `api/visitor-tracking.js`.
 *
 * This used to be its own serverless function. The Vercel Hobby plan allows
 * only 12 functions and we were at 12/12, so the handler moved here and is
 * dispatched from the analytics function instead. The public URL
 * `/api/cloudflare-analytics` is kept alive by a rewrite in `vercel.json`.
 */
import { applyCorsAllowlist } from './shared-auth.js';
import { requireAdminSession } from './admin-session.js';

export default async function handleCloudflareAnalytics(req, res) {
  applyCorsAllowlist(req, res, { allowCredentials: true });

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!requireAdminSession(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method not allowed' });

  // Read-only endpoint serving aggregated Cloudflare analytics to the admin
  // dashboard. The Cloudflare token itself is not a secret (it falls back to
  // a VITE_ value), so access is controlled by the admin session instead.

  const zoneId = process.env.CLOUDFLARE_ZONE_ID || process.env.VITE_CLOUDFLARE_ZONE_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN || process.env.VITE_CLOUDFLARE_API_TOKEN;

  const formatDateString = (value) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
  };

  const buildDailyIntervals = (startDateString, endDateString) => {
    const startDate = new Date(startDateString);
    const endDate = new Date(endDateString);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate > endDate) return [];

    const intervals = [];
    const current = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
    const last = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate()));

    while (current <= last) {
      intervals.push(current.toISOString().slice(0, 10));
      current.setUTCDate(current.getUTCDate() + 1);
    }

    return intervals;
  };

  const aggregateAdaptiveGroupCounts = (groups, dimensionKey) => {
    const counts = {};
    for (const item of groups || []) {
      const label = item?.dimensions?.[dimensionKey] || 'Unknown';
      const count = item?.count || 0;
      counts[label] = (counts[label] || 0) + count;
    }
    return Object.entries(counts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([label, count]) => [label, count]);
  };

  const fetchGraphQL = async (queryText, variables) => {
    const resp = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: queryText, variables }),
    });
    const data = await resp.json();
    return { resp, data };
  };

  const fetchAdaptiveGroups = async (queryText, dimensionKey, startDate, endDate) => {
    const intervals = buildDailyIntervals(startDate, endDate);
    if (!intervals.length) {
      return { aggregated: [], rawResponses: [] };
    }

    const responses = await Promise.all(
      intervals.map((day) => fetchGraphQL(queryText, { zoneTag: zoneId, start: day, end: day })),
    );

    const allGroups = responses.flatMap((r) => r.data?.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups || []);
    return { aggregated: aggregateAdaptiveGroupCounts(allGroups, dimensionKey), rawResponses: responses };
  };

  const fetchDailyGraphQLResponses = async (queryText, startDate, endDate) => {
    const intervals = buildDailyIntervals(startDate, endDate);
    if (!intervals.length) return [];
    return Promise.all(
      intervals.map((day) => fetchGraphQL(queryText, { zoneTag: zoneId, start: day, end: day })),
    );
  };

  if (!zoneId || !apiToken) {
    return res.status(500).json({ success: false, error: 'Missing Cloudflare credentials' });
  }

  const query = `
  query ZoneAnalytics($zoneTag: String!, $start: String!, $end: String!) {
    viewer {
      zones(filter: { zoneTag: $zoneTag }) {
        httpRequests1dGroups(
          limit: 7
          orderBy: [date_DESC]
          filter: { date_geq: $start, date_leq: $end }
        ) {
          dimensions { date }
          sum { requests pageViews bytes }
        }
      }
    }
  }
  `;

  const queryDate = formatDateString(new Date());

  try {
    const gqlResp = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        variables: {
          zoneTag: zoneId,
          start: queryDate,
          end: queryDate,
        },
      }),
    });
    const gqlData = await gqlResp.json();

    const zoneList = gqlData?.data?.viewer?.zones || [];
    if (zoneList.length === 0) {
      const zoneError = (gqlData?.errors || []).map((e) => e.message || JSON.stringify(e)).join(' | ')
        || 'Cloudflare token is valid but the zone ID was not found or is not accessible with the provided token.';
      console.error('[cloudflare-analytics] zone lookup failed', { zoneId });
      // Do not echo the raw gql payload back to the client.
      return res.status(500).json({
        success: false,
        error: 'Cloudflare zone lookup failed',
        details: zoneError,
      });
    }

    const q = req.query || {};
    const sinceParam = q.since || q.from || null;
    const untilParam = q.until || q.to || null;
    const since = formatDateString(sinceParam) || formatDateString(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const until = formatDateString(untilParam) || formatDateString(new Date());

    const totalsQuery = `
    query ZoneTotals($zoneTag: String!, $start: String!, $end: String!) {
      viewer {
        zones(filter: { zoneTag: $zoneTag }) {
          httpRequests1dGroups(
            filter: { date_geq: $start, date_leq: $end }
            limit: 1
          ) {
            sum {
              requests
              bytes
              cachedRequests
              cachedBytes
              pageViews
              encryptedRequests
            }
            uniq { uniques }
          }
        }
      }
    }
    `;

    const timeseriesQuery = `
    query ZoneTimeseries($zoneTag: String!, $start: String!, $end: String!) {
      viewer {
        zones(filter: { zoneTag: $zoneTag }) {
          httpRequests1dGroups(
            filter: { date_geq: $start, date_leq: $end }
            limit: 100
            orderBy: [date_DESC]
          ) {
            dimensions { date }
            sum {
              requests
              bytes
              pageViews
              cachedRequests
              cachedBytes
            }
            uniq { uniques }
          }
        }
      }
    }
    `;

    const topCountriesQuery = `
    query TopCountries($zoneTag: String!, $start: String!, $end: String!) {
      viewer {
        zones(filter: { zoneTag: $zoneTag }) {
          httpRequestsAdaptiveGroups(
            filter: { date_geq: $start, date_leq: $end }
            limit: 10
            orderBy: [count_DESC]
          ) {
            count
            dimensions { country: clientCountryName }
          }
        }
      }
    }
    `;

    const topUrlsQuery = `
    query TopURLs($zoneTag: String!, $start: String!, $end: String!) {
      viewer {
        zones(filter: { zoneTag: $zoneTag }) {
          httpRequestsAdaptiveGroups(
            filter: { date_geq: $start, date_leq: $end }
            limit: 10
            orderBy: [count_DESC]
          ) {
            count
            dimensions { path: clientRequestPath }
          }
        }
      }
    }
    `;

    const [totalsResponses, timeseriesResponses, countriesResult, urlsResult] = await Promise.all([
      fetchDailyGraphQLResponses(totalsQuery, since, until),
      fetchDailyGraphQLResponses(timeseriesQuery, since, until),
      fetchAdaptiveGroups(topCountriesQuery, 'country', since, until),
      fetchAdaptiveGroups(topUrlsQuery, 'path', since, until),
    ]);

    const totalsData = totalsResponses.map((r) => r.data);
    const timeseriesData = timeseriesResponses.map((r) => r.data);
    const countriesData = countriesResult.rawResponses.map((r) => r.data);
    const urlsData = urlsResult.rawResponses.map((r) => r.data);
    const topCountries = countriesResult.aggregated;
    const topUrls = urlsResult.aggregated;

    const totalsSum = totalsResponses
      .flatMap((r) => r.data?.data?.viewer?.zones?.[0]?.httpRequests1dGroups || [])
      .reduce((acc, group) => {
        const sum = group?.sum || {};
        const uniques = group?.uniq?.uniques || 0;
        return {
          requests: acc.requests + (sum.requests || 0),
          bytes: acc.bytes + (sum.bytes || 0),
          cachedRequests: acc.cachedRequests + (sum.cachedRequests || 0),
          cachedBytes: acc.cachedBytes + (sum.cachedBytes || 0),
          pageViews: acc.pageViews + (sum.pageViews || 0),
          encryptedRequests: acc.encryptedRequests + (sum.encryptedRequests || 0),
          uniques: acc.uniques + uniques,
        };
      }, { requests: 0, bytes: 0, cachedRequests: 0, cachedBytes: 0, pageViews: 0, encryptedRequests: 0, uniques: 0 });

    const timeseriesGroups = timeseriesResponses
      .flatMap((r) => r.data?.data?.viewer?.zones?.[0]?.httpRequests1dGroups || [])
      .sort((a, b) => (a?.dimensions?.date || '').localeCompare(b?.dimensions?.date || ''));
    const dashData = {
      totals: [{
        requests: totalsSum.requests || 0,
        bytes: totalsSum.bytes || 0,
        cachedRequests: totalsSum.cachedRequests || 0,
        cachedBytes: totalsSum.cachedBytes || 0,
        pageViews: totalsSum.pageViews || 0,
        encryptedRequests: totalsSum.encryptedRequests || 0,
        uniques: totalsSum.uniques || 0,
        visits: totalsSum.uniques || 0,
      }],
      timeseries: timeseriesGroups.map((g) => ({
        date: g?.dimensions?.date,
        requests: g?.sum?.requests || 0,
        bytes: g?.sum?.bytes || 0,
        pageViews: g?.sum?.pageViews || 0,
        cachedRequests: g?.sum?.cachedRequests || 0,
        cachedBytes: g?.sum?.cachedBytes || 0,
        uniques: g?.uniq?.uniques || 0,
      })),
      top_countries: topCountries,
      top_urls: topUrls,
      raw: { totals: totalsData, timeseries: timeseriesData, countries: countriesData, urls: urlsData },
    };

    const collectErrors = (payload) => {
      const errorList = [];
      if (!payload) return errorList;
      if (Array.isArray(payload)) {
        for (const item of payload) {
          if (item?.errors?.length) {
            errorList.push(...item.errors.map((e) => e.message || JSON.stringify(e)));
          }
          if (item?.data?.errors?.length) {
            errorList.push(...item.data.errors.map((e) => e.message || JSON.stringify(e)));
          }
        }
      } else {
        if (payload?.errors?.length) {
          errorList.push(...payload.errors.map((e) => e.message || JSON.stringify(e)));
        }
        if (payload?.data?.errors?.length) {
          errorList.push(...payload.data.errors.map((e) => e.message || JSON.stringify(e)));
        }
      }
      return errorList;
    };

    const errors = [];
    errors.push(...collectErrors(gqlData));
    errors.push(...collectErrors(totalsResponses));
    errors.push(...collectErrors(timeseriesResponses));
    errors.push(...collectErrors(countriesResult.rawResponses));
    errors.push(...collectErrors(urlsResult.rawResponses));

    const success = zoneList.length > 0 && !errors.length;
    if (!success) {
      // Errors might contain internal zone IDs / permission hints. Log full
      // detail server-side, return only the safe summary to the client.
      console.error('[cloudflare-analytics] fetch error', { errors });
      return res.status(500).json({
        success: false,
        error: 'Cloudflare analytics fetch returned errors',
        details: errors.length ? errors : 'Check server logs for details',
        dashboard: dashData,
      });
    }

    return res.status(200).json({ success: true, dashboard: dashData });
  } catch (err) {
    console.error('[cloudflare-analytics] error:', err?.message);
    return res.status(500).json({ success: false, error: 'Cloudflare analytics request failed' });
  }
}
