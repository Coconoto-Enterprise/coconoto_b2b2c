import { hasAnalyticsConsent, setAnalyticsConsent } from '@/lib/analyticsConsent';

/**
 * Opt-in / opt-out control for first-party analytics. Lives on a legal page so
 * visitors can change their choice at any time without a footer link.
 */
export default function AnalyticsChoiceControl() {
  const optedIn = hasAnalyticsConsent();

  return (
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
  );
}
