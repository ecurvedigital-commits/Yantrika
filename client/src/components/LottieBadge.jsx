import { lazy, Suspense, useEffect, useState } from "react";
import { lottieAnimations } from "../data/lottieAnimations.js";

const Lottie = lazy(() =>
  import("lottie-react").then((mod) => ({ default: mod.Lottie || mod.default })),
);

export function LottieBadge({ type = "spinner", className = "h-14 w-14", loop = true, fallback = null }) {
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  if (reducedMotion) {
    return <div className={`inline-flex items-center justify-center ${className}`}>{fallback}</div>;
  }

  const factory = lottieAnimations[type] || lottieAnimations.spinner;

  return (
    <div className={`inline-flex items-center justify-center ${className}`} aria-hidden="true">
      <Suspense fallback={fallback || <div className="h-6 w-6 rounded-full bg-indigo-500/20" />}>
        <Lottie animationData={factory()} loop={loop} className="h-full w-full" />
      </Suspense>
    </div>
  );
}
