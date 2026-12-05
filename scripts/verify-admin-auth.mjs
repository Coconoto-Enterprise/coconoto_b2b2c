/**
 * Offline verification for the 2026-12-05 admin-session fix.
 * Run: node scripts/verify-admin-auth.mjs
 *
 * No network, no Supabase, no production writes. Mocks req/res only.
 */
import {
  ADMIN_COOKIE_NAME,
  isAdminSessionConfigured,
  createAdminSessionToken,
  readAdminSession,
  requireAdminSession,
} from '../lib/admin-session.js';

const TEST_SECRET = 'verification-only-secret-not-a-real-key';
process.env.ADMIN_SESSION_SECRET = TEST_SECRET;

let pass = 0;
let fail = 0;
const check = (name, condition) => {
  if (condition) { pass += 1; console.log(`  PASS  ${name}`); }
  else { fail += 1; console.error(`  FAIL  ${name}`); }
};

const fakeRes = () => {
  const out = { statusCode: null, body: null, headers: {} };
  out.status = (code) => { out.statusCode = code; return out; };
  out.json = (body) => { out.body = body; return out; };
  out.setHeader = (key, value) => { out.headers[key] = value; return out; };
  return out;
};

const now = Math.floor(Date.now() / 1000);
const cookieFor = (token) => ({ method: 'GET', headers: { cookie: `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}` } });

console.log('\nAdmin session verification\n');

// 1. Configuration & token shape -------------------------------------------
check('secret detected from env', isAdminSessionConfigured());
const token = createAdminSessionToken({ id: 'admin-1', email: 'team@coconoto.africa', role: 'admin' }, now);
check('token has payload.signature', /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token));
check('token does not contain raw email', !token.includes('coconoto.africa'));

// 2. Round trip -------------------------------------------------------------
const session = readAdminSession(cookieFor(token), now);
check('valid token decodes', Boolean(session));
check('session id preserved', session?.id === 'admin-1');
check('audience is admin', session?.aud === 'admin');
check('expiry is in the future', session?.exp > now);

// 3. Tampering & expiry -----------------------------------------------------
const [payload, signature] = token.split('.');
const tampered = `${payload}.${signature.slice(0, -1)}${signature.at(-1) === 'A' ? 'B' : 'A'}`;
check('tampered signature rejected', readAdminSession(cookieFor(tampered), now) === null);
check('expired token rejected', readAdminSession(cookieFor(token), session.exp + 1) === null);
check('no cookie returns null', readAdminSession({ headers: {} }, now) === null);

// 4. Cross-cookie-family replay (marketplace token with same secret) --------
const buyerPayload = Buffer.from(JSON.stringify({
  id: 'buyer-1', role: 'buyer', aud: 'buyer', exp: now + 3600,
})).toString('base64url');
import crypto from 'crypto';
const buyerSig = crypto.createHmac('sha256', TEST_SECRET).update(buyerPayload).digest('base64url');
check('buyer cookie rejected as admin', readAdminSession(cookieFor(`${buyerPayload}.${buyerSig}`), now) === null);

// 5. Gate behaviour ---------------------------------------------------------
const denied = fakeRes();
check('unauthenticated GET is denied', requireAdminSession({ method: 'GET', headers: {} }, denied) === null);
check('denied GET responds 401', denied.statusCode === 401);

const allowed = fakeRes();
check('authenticated GET is allowed', Boolean(requireAdminSession({ method: 'GET', headers: cookieFor(token).headers }, allowed)));
check('allowed GET sends no error status', allowed.statusCode === null);

const badOrigin = fakeRes();
requireAdminSession({ method: 'POST', headers: { ...cookieFor(token).headers, origin: 'https://evil.example' } }, badOrigin);
check('cross-origin POST is blocked', badOrigin.statusCode === 403);

const goodOrigin = fakeRes();
requireAdminSession({ method: 'POST', headers: { ...cookieFor(token).headers, origin: 'https://www.coconoto.africa' } }, goodOrigin);
check('allowlisted origin POST passes', goodOrigin.statusCode === null);

// 6. Fail closed with no secret --------------------------------------------
delete process.env.ADMIN_SESSION_SECRET;
delete process.env.API_MUTATIONS_KEY;
delete process.env.MARKETPLACE_SESSION_SECRET;
check('no secret => not configured', isAdminSessionConfigured() === false);
const unconfigured = fakeRes();
check('no secret denies access', requireAdminSession({ method: 'GET', headers: cookieFor(token).headers }, unconfigured) === null);
check('no secret responds 503 (fail closed)', unconfigured.statusCode === 503);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
