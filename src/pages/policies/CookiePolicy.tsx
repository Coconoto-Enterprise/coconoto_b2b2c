import LegalDocument from '@/components/legal/LegalDocument';
import { LEGAL_PAGES } from '../../../lib/legal-content.js';
import type { LegalPage } from '@/types/legal';
import { hasAnalyticsConsent, setAnalyticsConsent } from '@/lib/analyticsConsent';

/**
 * Copy lives in `lib/legal-content.js` — the same module `api/seo.js` uses to
 * server-render this page into the HTML shell. Edit the text there, not here.
 */
export default function CookiePolicy() {
  const optedIn = hasAnalyticsConsent();

  return (
    <>
      <LegalDocument page={LEGAL_PAGES['/cookie-policy'] as unknown as LegalPage} />
      <div className="mx-auto -mt-8 mb-12 max-w-4xl px-6">
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-6">
          <h2 className="text-lg font-semibold text-gray-800">Your analytics choice</h2>
          <p className="mt-2 text-sm text-gray-700">
            Analytics is currently <strong>{optedIn ? 'on' : 'off'}</strong>. You can change this at any time.
          </p>
          <button
            type="button"
            onClick={() => setAnalyticsConsent(optedIn ? 'rejected' : 'accepted')}
            className="mt-4 rounded-md bg-[#17AD10] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#15950e] focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
          >
            {optedIn ? 'Opt out of analytics' : 'Opt in to analytics'}
          </button>
        </div>
      </div>
    </>
  );
}
