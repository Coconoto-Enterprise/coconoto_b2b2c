/**
 * Clerk configuration for the CoCo-Connect marketplace.
 *
 * Clerk owns the *credential*; our own `buyers` table still owns the profile
 * and every downstream endpoint keeps reading the same signed cookie. The
 * bridge is `exchangeClerkSession` below: the browser hands the Clerk session
 * JWT to `/api/auth`, the server verifies it and mints the marketplace cookie.
 *
 * The integration is opt-in. With no `VITE_CLERK_PUBLISHABLE_KEY` the auth
 * screens fall back to the original email+password flow, so the site keeps
 * working until the keys exist.
 */
export const CLERK_PUBLISHABLE_KEY = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? '').trim();

export const clerkEnabled = CLERK_PUBLISHABLE_KEY.startsWith('pk_');

/**
 * Clerk's password policy for this instance, mirrored so the form can reject a
 * short password before it reaches the API.
 *
 * The live instance is configured with `min_length: 15` (verified against
 * `GET https://clerk.coconoto.africa/v1/environment`). Clerk answers a short
 * password with HTTP 422 / `form_password_length_too_short`; without this
 * constant the UI said "8 characters" and the user had no way to know why a
 * 9-character password was refused.
 *
 * If the policy is changed in the Clerk Dashboard (User & Authentication →
 * Password), update this number to match. Keep the legacy email+password
 * signup at the same minimum so both paths behave identically.
 */
export const MIN_PASSWORD_LENGTH = 15;

export type ClerkExchangeResult = {
  success: boolean;
  error?: string;
  needsSignup?: boolean;
  buyer?: {
    id: string;
    email: string;
    first_name: string;
    last_name: string;
  };
};

/**
 * Trades a Clerk session JWT for the marketplace session cookie. `first_name` /
 * `last_name` are only sent on sign-up — that is what tells the server to create
 * the `buyers` row rather than just look one up.
 */
export async function exchangeClerkSession(input: {
  token: string;
  first_name?: string;
  last_name?: string;
}): Promise<ClerkExchangeResult> {
  try {
    const response = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action: 'clerk-session', ...input }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || 'Could not start your session. Please try again.',
        needsSignup: !!data?.needsSignup,
      };
    }

    return { success: true, buyer: data.buyer };
  } catch {
    return { success: false, error: 'Could not reach the server. Please try again.' };
  }
}

type TokenSource = { getToken: () => Promise<string | null> } | null | undefined;

/**
 * `setActive()` updates Clerk's client state asynchronously, so reading the
 * session straight after awaiting it can return null. Poll briefly instead of
 * guessing a delay.
 */
export async function clerkSessionToken(clerk: {
  session?: TokenSource;
  client?: { sessions?: TokenSource[] } | null;
}): Promise<string | null> {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const session = clerk.session ?? clerk.client?.sessions?.[0] ?? null;
    const token = await session?.getToken();
    if (token) return token;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return null;
}

/**
 * Clerk keeps its own session in the browser, entirely separately from our
 * signed marketplace cookie. When the two drift apart — the exchange failed, or
 * our cookie expired while Clerk's refresh token survived — the buyer *looks*
 * signed out while `signIn.create()` / `signUp.create()` refuse to run with
 * `session_exists`. Detecting that state is the difference between a dead-end
 * form and one that can heal itself.
 */
export function hasLiveClerkSession(
  clerk: { session?: unknown; client?: { sessions?: unknown[] } | null } | null | undefined,
): boolean {
  if (!clerk) return false;
  if (clerk.session) return true;
  const sessions = clerk.client?.sessions;
  return Array.isArray(sessions) && sessions.length > 0;
}

type ClerkErrorLike = { errors?: Array<{ code?: string; message?: string }>; message?: string };

/** The Clerk error code, when there is one — used for control flow, not display. */
export function clerkErrorCode(error: unknown): string | undefined {
  return (error as ClerkErrorLike)?.errors?.[0]?.code;
}

/** Clerk error → something a buyer can act on. */
export function describeClerkError(error: unknown): string {
  const err = error as ClerkErrorLike;
  const first = err?.errors?.[0];

  switch (first?.code) {
    case 'form_identifier_not_found':
    case 'form_password_incorrect':
      return 'Invalid email or password. Please try again.';
    case 'form_identifier_exists':
      return 'An account with this email already exists. Try logging in instead.';
    case 'form_password_length_too_short':
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    case 'form_password_pwned':
      return 'That password has appeared in a data breach. Please choose another.';
    case 'form_code_incorrect':
      return 'That code did not work. Check your email and try again.';
    case 'verification_expired':
      return 'That code has expired. Send a new one.';
    case 'verification_already_verified':
      return 'This account is already verified. Sign in to continue.';
    case 'session_exists':
      return 'You are already signed in, but this browser lost its Coconoto session. Sign out and sign in again.';
    default:
      return first?.message || err?.message || 'Something went wrong. Please try again.';
  }
}

/* ── Logout bookkeeping ──────────────────────────────────────────────────────
 *
 * Clerk keeps a session of its own, entirely independent of our signed
 * marketplace cookie. Clearing only the cookie leaves Clerk's session alive,
 * and /login then bridges the previous buyer straight back in — so "Log out"
 * looks like it did nothing, and "Continue with Google" reuses the account the
 * browser already had instead of showing the chooser.
 *
 * Logout is triggered from the dashboards, which render *outside*
 * <ClerkProvider>, so `useClerk()` is not available there. Two mechanisms
 * cover it:
 *   1. `signOutOfClerk()` goes through the global instance clerk-js installs,
 *      when it happens to be loaded on the page the user logs out from.
 *   2. `markSignedOut()` records the intent, so /login can still honour it when
 *      clerk-js was never present there.
 */

const SIGNED_OUT_KEY = 'coconoto.signedOut';

type GlobalClerk = { signOut?: () => Promise<void> };

/** Record that the buyer asked to leave, so /login does not bridge them back. */
export function markSignedOut(): void {
  try {
    localStorage.setItem(SIGNED_OUT_KEY, '1');
  } catch {
    /* private mode — the in-memory logout still applies */
  }
}

/** Clear the marker once a sign-in has actually succeeded. */
export function clearSignedOut(): void {
  try {
    localStorage.removeItem(SIGNED_OUT_KEY);
  } catch {
    /* nothing to clear */
  }
}

export function isMarkedSignedOut(): boolean {
  try {
    return localStorage.getItem(SIGNED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Best-effort Clerk sign-out from outside <ClerkProvider>.
 *
 * Bounded on purpose: `signOut()` returns a promise that never settles while
 * clerk-js is still loading or when its FAPI cannot be reached. Callers must
 * never be able to hang on that, so the wait is capped.
 */
export async function signOutOfClerk(): Promise<void> {
  if (typeof window === 'undefined') return;
  const globalClerk = (window as unknown as { Clerk?: GlobalClerk }).Clerk;
  if (!globalClerk?.signOut) return;
  try {
    await Promise.race([
      globalClerk.signOut(),
      new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch {
    /* no live session to clear */
  }
}
