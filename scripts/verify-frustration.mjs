// Smoke test for the Frustration tab data quality fix.
// Run: node scripts/verify-frustration.mjs
import { annotateDeadClicks } from '../api/visitor-tracking.js';

const CUTOVER = '2026-12-01T00:00:00Z';
const rows = [
  { id: 1, clicked_at: '2026-11-28T07:57:00Z', page_path: '/', element_text: 'Blog card heading' },
  { id: 2, clicked_at: '2026-11-30T04:01:00Z', page_path: '/', element_text: 'Sell your coconut husk to us' },
  { id: 3, clicked_at: '2026-12-01T00:00:00Z', page_path: '/', element_text: 'exact cutover' },
  { id: 4, clicked_at: '2026-12-01T09:12:00Z', page_path: '/contact', element_text: 'real dead click' },
];

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

const annotated = annotateDeadClicks(rows, CUTOVER);
check('pre-fix row is marked legacy', annotated[0].legacy === true);
check('Nov 30 early row is marked legacy', annotated[1].legacy === true);
check('exact cutover is not legacy', annotated[2].legacy === false);
check('post-fix row is not legacy', annotated[3].legacy === false);
check('source rows are not mutated', rows[0].legacy === undefined);
check('null input yields empty array', annotateDeadClicks(null, CUTOVER).length === 0);
check('invalid cutover marks nothing legacy', annotateDeadClicks(rows, 'not-a-date').every((r) => r.legacy === false));

const visible = annotated.filter((r) => !r.legacy);
check('default view hides legacy noise', visible.length === 2 && visible.every((r) => r.id >= 3));
check('legacy toggle keeps every row reachable', annotated.length === rows.length);

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
