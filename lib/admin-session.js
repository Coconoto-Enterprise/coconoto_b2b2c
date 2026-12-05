// Server-side admin session, shared by the Vintage and Tweetit dashboards.
//
// WHY: until 2026-12-05 the dashboards authenticated themselves by writing
// `localStorage.adminLoggedIn = 'true'`, and every admin API trusted either
// nothing at all or a caller-supplied `requesterId`. Anybody who knew a URL
// could read the customer PII in `/api/data?type=all-data`. A client-side flag
// is not authentication — it must be a secret the browser cannot forge.
//
// Design:
//   * HMAC-SHA256 signed payload with a server-only secret and an expiry.
//   * httpOnly + SameSite=Lax cookie, Secure in production. JS cannot read it,
//     and cross-site POSTs do not carry it (CSRF baseline).
//   * `aud: 'admin'` claim so a marketplace buyer/vendor cookie cannot be
//     replayed as an admin cookie even if both were signed with one secret.
//   * Fail closed: no configured secret => 503, never "let it through".

import crypto from 'crypto';
import { getAllowedOrigins } from './shared-auth.js';

export const ADMIN_COOKIE_NAME = 'coconoto_admin_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours
const AUDIENCE = 'admin';

const base64url = (value) => Buffer.from(value).toString('base64url');

/**
 * Dedicated secret is preferred. The fallbacks exist so a deployment that
 * already has marketplace auth keeps working before a new env var is added —
 * the `aud` claim keeps the two cookie families distinct. Set
 * ADMIN_SESSION_SECRET in Vercel to get full separation.
 */
const getSecret = () => {
  const secret = process.env.ADMIN_SESSION_SECRET
    || process.env.API_MUTATIONS_KEY
    || process.env.MARKETPLACE_SESSION_SECRET;
  return secret || null;
};

export const isAdminSessionConfigured = () => Boolean(getSecret());

const sign = (payload) => crypto
  .createHmac('sha256', getSecret())
  .update(payload)
  .digest('base64url');

const constantTimeEqual = (a, b) => {
  const aBuf = Buffer.from(String(a));
  const bBuf = Buffer.from(String(b));
  if (aBuf.length !== bBuf.length) return false;
  try {
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
};

export const createAdminSessionToken = (session, nowSeconds = Math.floor(Date.now() / 1000)) => {
  if (!getSecret()) throw new Error('ADMIN_SESSION_SECRET is not configured');
  const payload = base64url(JSON.stringify({
    id: session.id,
    email: session.email || null,
    name: session.name || null,
    role: session.role || 'admin',
    aud: AUDIENCE,
    iat: nowSeconds,
    exp: nowSeconds + SESSION_MAX_AGE_SECONDS,
  }));
  return `${payload}.${sign(payload)}`;
};

export const readAdminSession = (req, nowSeconds = Math.floor(Date.now() / 1000)) => {
  if (!getSecret()) return null;
  const cookieHeader = req?.headers?.cookie || '';
  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_COOKIE_NAME}=`));
  if (!cookie) return null;

  let token;
  try {
    token = decodeURIComponent(cookie.slice(ADMIN_COOKIE_NAME.length + 1));
  } catch {
    return null;
  }
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !constantTimeEqual(signature, sign(payload))) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (session.aud !== AUDIENCE || !session.id || !session.exp || session.exp <= nowSeconds) return null;
    return session;
  } catch {
    return null;
  }
};

export const setAdminSessionCookie = (res, session) => {
  const token = createAdminSessionToken(session);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; SameSite=Lax${secure}`,
  ]);
};

export const clearAdminSessionCookie = (res) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${ADMIN_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure}`,
  ]);
};

export const publicAdminSession = (session) => session ? {
  id: session.id,
  email: session.email,
  name: session.name,
  role: session.role,
} : null;

/**
 * Gate every privileged endpoint with this. Sends 503 (not 200, not a silent
 * pass) when the secret is missing, 401 when the cookie is absent/invalid/
 * expired. For state-changing methods an explicit Origin allowlist check is
 * added on top of SameSite=Lax; requests without an Origin (curl, server-side
 * jobs) are left to the cookie check alone.
 */
export const requireAdminSession = (req, res) => {
  if (!isAdminSessionConfigured()) {
    console.warn('[admin-session] no session secret configured — refusing request');
    res.status(503).json({ success: false, error: 'Admin endpoint unavailable' });
    return null;
  }

  const method = String(req?.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = req?.headers?.origin;
    if (origin && !getAllowedOrigins().includes(origin)) {
      res.status(403).json({ success: false, error: 'Forbidden origin' });
      return null;
    }
  }

  const session = readAdminSession(req);
  if (!session) {
    res.status(401).json({ success: false, error: 'Admin sign-in required' });
    return null;
  }
  return session;
};
