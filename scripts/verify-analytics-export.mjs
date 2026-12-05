// Prefer a locally installed Playwright (CI). Fall back to this machine's
// bundled copy so the script keeps working here without a reinstall.
const pw = await (async () => {
  try { return (await import('playwright')).default; }
  catch {
    return (await import('file:///C:/Users/ENOCH/.workbuddy-ai/binaries/node/workspace/node_modules/playwright/index.js')).default;
  }
})();
const { chromium } = pw;

const results = [];
const log = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };
const pageErrors = [];

const analyticsRows = {
  visitorSessions: [{ id: 's1', entry_path: '/', device_type: 'desktop', country: 'NG', started_at: '2026-11-30T10:00:00Z', page_count: 2, is_bounce: false }],
  pageViews: [{ id: 1, session_id: 's1', path: '/', entered_at: '2026-11-30T10:00:00Z', funnel_stage: 'landing' }],
  clickEvents: [{ id: 1, session_id: 's1', page_path: '/', tag_name: 'button', element_text: 'Join Waitlist', clicked_at: '2026-11-30T10:00:05Z' }],
  rageClicks: [], deadClicks: [], scrollHeatmap: [],
  customEvents: [{ id: 1, session_id: 's1', event_name: 'signup_completed', created_at: '2026-11-30T10:01:00Z' }],
  sessionEvents: [{ id: 1, session_id: 's1', seq: 1, event_type: 'click', timestamp: '2026-11-30T10:00:05Z' }],
};

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
page.on('pageerror', (e) => pageErrors.push(e.message));

let exportApiCalled = false;
await page.route('**/api/**', async (route) => {
  const url = route.request().url();
  let body = { success: true };
  if (url.includes('/api/visitor-tracking') && url.includes('action=export')) {
    exportApiCalled = true;
    body = { success: true, data: analyticsRows, truncated: {}, range: {} };
  } else if (url.includes('/api/visitor-tracking')) body = { success: true, summary: {}, top_pages: [], heatmap: { clicks: [], elements: [] }, sessions: [] };
  else if (url.includes('/api/data')) body = { success: true, emails: [], data: {} };
  await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
});

try {
  await page.goto('http://127.0.0.1:5173/vintage-dashboard', { waitUntil: 'domcontentloaded', timeout: 30000 });
  const exportBtn = page.getByRole('button', { name: /Export Data|Export/ }).first();
  await exportBtn.waitFor({ timeout: 15000 });
  await exportBtn.click();
  log('Nav export button opens modal', true);

  await page.waitForTimeout(800);
  log('Analytics export API called', exportApiCalled);

  const modal = page.getByRole('dialog');
  await modal.waitFor();
  log('Export dialog visible', true);

  for (const label of ['Visitor Sessions', 'Page Views', 'Click Events', 'Session Timelines']) {
    const ok = await modal.getByText(label, { exact: false }).count() > 0;
    log(`Analytics section listed: ${label}`, ok);
  }

  // Select only analytics + JSON so the download is small and deterministic.
  await modal.getByRole('button', { name: /Choose format/ }).click();
  await modal.getByRole('button', { name: /JSON/ }).first().click();

  const downloadPromise = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
  await modal.getByRole('button', { name: /Export data/ }).click();
  const download = await downloadPromise;
  log('Export download produced', !!download, download ? download.suggestedFilename() : 'no download');

  if (download) {
    const path = await download.path();
    const fs = await import('node:fs');
    const content = JSON.parse(fs.readFileSync(path, 'utf8'));
    const ids = (content.sections || []).map((s) => s.id);
    const hasAnalytics = ['visitorSessions', 'clickEvents', 'customEvents'].every(
      (id) => ids.includes(id),
    );
    const rows = (content.sections || []).find((s) => s.id === 'clickEvents')?.row_count ?? 0;
    log('Download contains analytics sections', hasAnalytics && rows > 0,
      `analytics rows: clickEvents=${rows}, ids: ${ids.join(', ')}`);
  }

  log('No page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'clean');
} catch (e) {
  log('Test completed without throwing', false, String(e));
} finally {
  await browser.close();
}

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
