import { hasAnalyticsConsent, setAnalyticsConsent } from '@/lib/analyticsConsent';

/**
 * Opt-in / opt-out control for first-party analytics. Lives on the Privacy
 * Policy page so visitors can change their choice at any time.
 */
export default function AnalyticsChoiceControl() {
  const optedIn = hasAnalyticsConsent();

  return (
    <aside className="rounded-xl border border-[#d8e8cf] bg-[#f4f8ef] p-6 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#6F4A32]">Your analytics choice</h2>
          <p className="mt-2 text-sm leading-6 text-[#4b4038]">
            Analytics is currently <strong className="text-[#17AD10]">{optedIn ? 'on' : 'off'}</strong>.
            You can change this at any time.
          </p>
        </div>
        <span
          className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${
            optedIn ? 'bg-[#17AD10]' : 'bg-[#9a8b7d]'
          }`}
          aria-hidden="true"
        >
          {optedIn ? '✓' : '×'}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setAnalyticsConsent(optedIn ? 'rejected' : 'accepted')}
        className="mt-5 rounded-lg bg-[#17AD10] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#15950e] focus:outline-none focus:ring-2 focus:ring-[#8CC63F] focus:ring-offset-2"
      >
        {optedIn ? 'Opt out of analytics' : 'Opt in to analytics'}
      </button>
    </aside>
  );
}
