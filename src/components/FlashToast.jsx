import { useEffect } from "react";

function FlashToast({ toast, onClose }) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      className="animate-toast-enter fixed right-4 top-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] items-start gap-3 rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-[0_20px_60px_-20px_rgba(15,23,42,0.35)] sm:right-6 sm:top-6"
      role="status"
      aria-live="polite"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
        <svg
          aria-hidden="true"
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
        >
          <path
            d="m5 12 4.5 4.5L19 7"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-bold text-slate-900">{toast.title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          {toast.description}
        </p>
      </div>
      <button
        aria-label="Dismiss notification"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        onClick={onClose}
        type="button"
      >
        ×
      </button>
    </div>
  );
}

export default FlashToast;
