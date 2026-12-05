/**
 * Analytics consent state (NDPA 2023 alignment).
 *
 * First-party analytics is opt-in: nothing is recorded until the visitor
 * explicitly accepts. The choice is stored in localStorage so it survives
 * navigation and reloads. Rejecting stops tracking immediately, and accepted
 * visitors can withdraw at any time from the footer link.
 *
 * A custom `analyticsconsent` event is dispatched on every change so the
 * tracker can start without a page reload when consent is granted.
 */

export const CONSENT_KEY = 'coconoto_analytics_consent';
export const CONSENT_EVENT = 'analyticsconsent';

export type ConsentChoice = 'accepted' | 'rejected' | null;

export function getAnalyticsConsent(): ConsentChoice {
  try {
    if (typeof window === 'undefined') return null;
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch {
    return null;
  }
}

export function hasAnalyticsConsent(): boolean {
  return getAnalyticsConsent() === 'accepted';
}

export function setAnalyticsConsent(choice: Exclude<ConsentChoice, null>): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // Storage may be unavailable (private browsing / hardened settings).
    // Treat the in-memory event as authoritative for this page view.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: { choice } }));
  }
}

export function clearAnalyticsConsent(): void {
  try {
    window.localStorage.removeItem(CONSENT_KEY);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: { choice: null } }));
  }
}
