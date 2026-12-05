// Prefer a locally installed Playwright (CI). Fall back to this machine's
// bundled copy so the script keeps working here without a reinstall.
const pw = await (async () => {
  try { return (await import('playwright')).default; }
  catch {
    return (await import('file:///C:/Users/ENOCH/.workbuddy-ai/binaries/node/workspace/node_modules/playwright/index.js')).default;
  }
})();

const { chromium } = pw;

const mockSummary = {
  success: true,
  range: { since: '2026-11-24', until: '2026-11-30' },
  totals: { sessions: 42, bot_sessions: 3, active_now: 1, bounce_rate: 35, avg_duration_sec: 95, avg_pages_per_session: 2.1, avg_clicks_per_session: 4, conversions: 5, conversion_rate: 11.9, rage_clicks: 1, dead_clicks: 2 },
  breakdowns: { devices: { desktop: 30, mobile: 10, tablet: 2 }, browsers: { chrome: 25, safari: 12 }, countries: [{ country: 'NG', count: 20 }] },
  timeseries: [{ date: '2026-11-30', sessions: 42, bounces: 15, conversions: 5 }],
  top_pages: [{ path: '/', views: 30, avg_duration_sec: 90, avg_scroll_depth: 60, exit_rate: 30 }, { path: '/shop', views: 12, avg_duration_sec: 120, avg_scroll_depth: 70, exit_rate: 20 }],
  top_referrers: [],
  custom_events: [],
};

const mkClick = (nx, ny, device, interactive, text, tag) => ({
  x: Math.round(nx * (device === 'mobile' ? 390 : 1440)),
  y: Math.round(ny * (device === 'mobile' ? 844 : 900)),
  vw: device === 'mobile' ? 390 : 1440,
  vh: device === 'mobile' ? 844 : 900,
  nx, ny, sy: 0, device, interactive, tag, text, id: '', href: '', at: '2026-11-30T10:00:00Z',
});

const mockClicks = [
  mkClick(0.12, 0.25, 'desktop', true, 'Shop Now', 'button'),
  mkClick(0.13, 0.26, 'desktop', true, 'Shop Now', 'button'),
  mkClick(0.12, 0.25, 'desktop', true, 'Shop Now', 'button'),
  mkClick(0.5, 0.4, 'desktop', true, 'About us', 'a'),
  mkClick(0.8, 0.7, 'desktop', false, '', 'div'),
  // A click made after scrolling 1200px down — its blob must sit at document
  // Y = 1200 + ny*900, not inside the first viewport.
  { ...mkClick(0.4, 0.3, 'desktop', true, 'Read more', 'a'), sy: 1200 },
  mkClick(0.3, 0.15, 'mobile', true, 'Buy now', 'button'),
  mkClick(0.31, 0.16, 'mobile', true, 'Buy now', 'button'),
];

const mockHeatmap = {
  success: true,
  path: '/',
  device: 'all',
  clicks: mockClicks,
  elements: [
    { key: 'button|Shop Now', tag: 'button', text: 'Shop Now', id: '', href: '', count: 3, interactiveCount: 3, linkCount: 0, nx: 0.12, ny: 0.25, sy: 0, deviceCounts: { desktop: 3 } },
    { key: 'button|Buy now', tag: 'button', text: 'Buy now', id: '', href: '', count: 2, interactiveCount: 2, linkCount: 0, nx: 0.3, ny: 0.15, sy: 0, deviceCounts: { mobile: 2 } },
    { key: 'a|About us', tag: 'a', text: 'About us', id: '', href: '/about', count: 1, interactiveCount: 1, linkCount: 1, nx: 0.5, ny: 0.4, sy: 0, deviceCounts: { desktop: 1 } },
    { key: 'div|', tag: 'div', text: '', id: '', href: '', count: 1, interactiveCount: 0, linkCount: 0, nx: 0.8, ny: 0.7, sy: 0, deviceCounts: { desktop: 1 } },
  ],
  scroll_buckets: [{ bucket: 0, reach_count: 30 }, { bucket: 1, reach_count: 18 }, { bucket: 2, reach_count: 9 }, { bucket: 3, reach_count: 4 }],
  click_count: 8,
  device_counts: { all: 8, desktop: 6, mobile: 2, tablet: 0 },
  above_fold_count: 7,
  below_fold_count: 1,
  viewports: ['1440x900', '390x844'],
};

const results = [];
const log = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });

const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));

// Mock ALL api calls so nothing hits production Supabase.
await page.route('**/api/**', async (route) => {
  const url = route.request().url();
  let body = { success: true };
  if (url.includes('/api/visitor-tracking')) {
    if (url.includes('action=heatmap')) {
      const u = new URL(url);
      const dev = u.searchParams.get('device') || 'all';
      body = { ...mockHeatmap, device: dev, clicks: dev === 'all' ? mockClicks : mockClicks.filter(c => c.device === dev) };
    } else if (url.includes('action=summary')) body = mockSummary;
    else if (url.includes('action=funnel')) body = { success: true, funnel: [] };
    else if (url.includes('action=recent')) body = { success: true, sessions: [] };
    else if (url.includes('action=live')) body = { success: true, active_count: 0, visitors: [] };
    else body = { success: true, rage_clicks: [], dead_clicks: [] };
  } else if (url.includes('/api/data')) {
    body = { success: true, emails: [], data: [] };
  }
  await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
});

try {
  await page.goto('http://127.0.0.1:5173/vintage-dashboard', { waitUntil: 'domcontentloaded', timeout: 30000 });

  // Navigate to Analytics tab (desktop sidebar button).
  const analyticsBtn = page.getByRole('button', { name: /Analytics/ }).first();
  await analyticsBtn.waitFor({ timeout: 15000 });
  await analyticsBtn.click();
  log('Analytics tab opens', true);

  // Select "own" analytics source (default) then Heatmaps sub-tab.
  const heatmapsTab = page.getByRole('button', { name: /^Heatmaps$/ });
  await heatmapsTab.waitFor({ timeout: 15000 });
  await heatmapsTab.click();
  log('Heatmaps sub-tab opens', true);

  // The overlay component: one device at a time. No "All" tab — mixing a
  // phone's scroll offsets into a desktop page is what drew blobs on blank
  // white below the footer.
  const desktopBtn = page.getByRole('button', { name: /^Desktop\s*\d+$/ });
  await desktopBtn.waitFor({ timeout: 15000 });
  const allBtnCount = await page.getByRole('button', { name: /^All\s*\d+$/ }).count();
  log('Per-device tabs render with no misleading All mode', allBtnCount === 0, `All buttons: ${allBtnCount}`);

  // The iframe with preview flag.
  const iframe = page.locator('iframe[title*="Heatmap preview"]');
  await iframe.waitFor({ timeout: 15000 });
  const src = await iframe.getAttribute('src');
  log('Page iframe renders with preview opt-out', !!src && src.includes('__analytics_preview=1'), `src=${src}`);

  // Controls: sliders + mode + element boxes.
  const sliders = page.locator('input[type="range"]');
  const sliderCount = await sliders.count();
  log('Opacity + blob-size sliders render', sliderCount === 2, `${sliderCount} sliders`);

  const dotsBtn = page.getByRole('button', { name: 'Raw dots' });
  await dotsBtn.waitFor();
  await dotsBtn.click();
  log('Raw dots / Density toggle works', true);

  const elementToggle = page.getByText('Show element boxes');
  await elementToggle.waitFor();
  await page.getByRole('checkbox').check();
  await page.waitForTimeout(400);
  log('Element boxes toggle renders', true);

  // Boxes must sit on real DOM elements, not at averaged click coordinates.
  const boxInfo = await page.frameLocator('iframe[title*="Heatmap preview"]').locator('body').evaluate(() => {
    const layer = document.getElementById('__heatmap_layer');
    const boxes = Array.from(layer?.querySelectorAll('[title*="matched on the live page"], [title*="approximate position"]') || []);
    return {
      count: boxes.length,
      precise: boxes.filter((b) => b.getAttribute('title')?.includes('matched on the live page')).length,
      widths: boxes.map((b) => parseFloat(b.style.width) || 0),
    };
  });
  log('Element boxes resolve against the live DOM', boxInfo.precise > 0,
    `${boxInfo.precise}/${boxInfo.count} precise`);
  log('Boxes are sized to their elements, not a fixed 190px', boxInfo.widths.some((w) => w !== 190),
    `widths: ${boxInfo.widths.map(Math.round).join(', ')}`);

  // Element ranking.
  const ranking = page.getByText('What they click most');
  await ranking.waitFor();
  log('Element ranking renders', true);

  // The badge must not claim "not clickable" any more.
  const badBadge = await page.getByText('not clickable', { exact: true }).count();
  log('No misleading "not clickable" badge', badBadge === 0, `${badBadge} found`);

  // Full-page preview: a click at sy=1200 must be drawn far below the fold,
  // not compressed into the first viewport. Switch back to density first.
  await page.getByRole('button', { name: 'Density' }).click();
  await page.waitForTimeout(200);
  const blobTops = await page.frameLocator('iframe[title*="Heatmap preview"]')
    .locator('#__heatmap_layer div[style*="radial-gradient"]')
    .evaluateAll((els) => els.map((e) => parseFloat(e.style.top) || 0));
  log('Below-fold click positioned at document Y', blobTops.some((t) => t > 1200), `blob tops: ${blobTops.map(Math.round).join(', ')}`);

  const fullPageLabel = page.getByText(/full page/i);
  await fullPageLabel.waitFor();
  log('Full-page height indicator renders', true, await fullPageLabel.textContent());

  // Regression: every blob must sit on the actual page, never on blank white
  // past the footer. The heat layer itself must not stretch the document.
  const pageGeometry = await page.frameLocator('iframe[title*="Heatmap preview"]').locator('body').evaluate(() => {
    const root = document.getElementById('root');
    const layer = document.getElementById('__heatmap_layer');
    return {
      rootH: root ? root.getBoundingClientRect().height : 0,
      docH: document.documentElement.scrollHeight,
      layerH: layer ? layer.getBoundingClientRect().height : 0,
      blobs: Array.from(layer?.querySelectorAll('div[style*="radial-gradient"]') || [])
        .map((e) => parseFloat(e.style.top) || 0),
    };
  });
  log('No blobs painted below the page footer',
    pageGeometry.blobs.every((t) => t <= pageGeometry.rootH + 1),
    `max blob Y=${Math.round(Math.max(0, ...pageGeometry.blobs))} page=${Math.round(pageGeometry.rootH)}`);
  log('Heat layer does not stretch the document',
    pageGeometry.docH <= pageGeometry.rootH + 2,
    `doc=${Math.round(pageGeometry.docH)} root=${Math.round(pageGeometry.rootH)} layer=${Math.round(pageGeometry.layerH)}`);

  // The heat layer must be inside the iframe document — one scroll surface,
  // so no second scrollbar and no drift between page and blobs.
  const heatLayerCount = await page.frameLocator('iframe[title*="Heatmap preview"]').locator('#__heatmap_layer').count();
  log('Heat layer portalled into the iframe document', heatLayerCount === 1, `${heatLayerCount} layers`);
  const scrollbarHidden = await page.frameLocator('iframe[title*="Heatmap preview"]').locator('#__heatmap_preview_style').count();
  log('Duplicate iframe scrollbar hidden', scrollbarHidden === 1, `${scrollbarHidden} style tags`);

  // Exactly one scroll surface: the outer preview panel must not scroll at all.
  const outerScroll = await page.locator('iframe[title*="Heatmap preview"]').evaluate(
    (iframe) => {
      const panel = iframe.closest('div[class*="rounded-lg"]');
      return panel ? panel.scrollHeight - panel.clientHeight : -1;
    },
  );
  log('No second scroll surface on the preview panel', outerScroll <= 1, `overflow=${outerScroll}px`);

  // Scrolling the iframe moves the page and its blobs together.
  const frame = page.frameLocator('iframe[title*="Heatmap preview"]');
  await frame.locator('body').evaluate(() => window.scrollTo(0, 1200));
  await page.waitForTimeout(250);
  const frameScrollY = await frame.locator('body').evaluate(() => window.scrollY);
  log('Preview scrolls as one document', frameScrollY > 800, `scrollY=${frameScrollY}`);
  const blobStillThere = await frame.locator('#__heatmap_layer div[style*="radial-gradient"]').count();
  log('Heat blobs survive scrolling', blobStillThere > 0, `${blobStillThere} blobs`);

  // Device switch triggers API call with device param.
  let heatDeviceCalled = null;
  page.on('request', (r) => { const u = r.url(); if (u.includes('action=heatmap') && u.includes('device=mobile')) heatDeviceCalled = u; });
  const mobileBtn = page.getByRole('button', { name: /^Mobile\s*\d+$/ });
  await mobileBtn.click();
  await page.waitForTimeout(1200);
  log('Device tab triggers device-scoped query', !!heatDeviceCalled, heatDeviceCalled ? heatDeviceCalled.split('?')[1] : 'no request');

  // No page errors.
  log('No page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'clean');

} catch (e) {
  log('Test completed without throwing', false, String(e));
} finally {
  await browser.close();
}

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
