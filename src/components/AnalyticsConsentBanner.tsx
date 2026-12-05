import { useEffect, useState } from 'react';
import {
  CONSENT_EVENT,
  getAnalyticsConsent,
  setAnalyticsConsent,
  type ConsentChoice,
} from '../lib/analyticsConsent';

/**
 * Analytics consent banner (NDPA 2023).
 *
 * Shows whenever analytics is not accepted, including after a rejection.
 * Opting out on the Privacy Policy page dispatches `analyticsconsent`, so the
 * banner reappears immediately without a reload.
 */
export default function AnalyticsConsentBanner() {
  const [choice, setChoice] = useState<ConsentChoice>(() => getAnalyticsConsent());

  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<{ choice: ConsentChoice }>).detail;
      setChoice(detail?.choice ?? null);
    };
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, []);

  // Only acceptance removes the banner. Rejection keeps it visible so the
  // visitor always has the choice in front of them until they opt in.
  if (choice === 'accepted') return null;

  const decide = (value: 'accepted' | 'rejected') => {
    setAnalyticsConsent(value);
    setChoice(value);
  };

  return (
    <div
      role="region"
      aria-label="Analytics consent"
      className="fixed inset-x-0 bottom-0 z-[9999] border-t border-[#d8c7ae] bg-[#1f1611] px-4 py-4 text-white shadow-2xl"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold text-[#8CC63F]">Privacy policy</p>
          <p className="mt-1 text-xs leading-relaxed text-[#d9c9bb]">
            We use first-party analytics to understand how the site is used and improve it.
            This collects page views, clicks and scroll depth. No personal details and no
            third-party trackers. You can opt out at any time.
          </p>
        </div>
        <div className="flex shrink-0 gap-3">
          <button
            type="button"
            onClick={() => decide('rejected')}
            className="rounded-md border border-[#8a7460] px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => decide('accepted')}
            className="rounded-md bg-[#17AD10] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#15950e] focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
