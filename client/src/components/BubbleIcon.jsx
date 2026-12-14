const TONES = {
  indigo: "from-indigo-500 to-violet-500 text-white shadow-indigo-500/25",
  sky: "from-sky-500 to-cyan-500 text-white shadow-sky-500/25",
  emerald: "from-emerald-500 to-teal-500 text-white shadow-emerald-500/25",
  amber: "from-amber-500 to-orange-500 text-white shadow-amber-500/25",
  rose: "from-rose-500 to-pink-500 text-white shadow-rose-500/25",
  slate: "from-slate-600 to-slate-800 text-white shadow-slate-500/20",
};

const SIZES = {
  sm: "h-9 w-9 rounded-xl",
  md: "h-11 w-11 rounded-2xl",
  lg: "h-14 w-14 rounded-2xl",
};

export function BubbleIcon({ icon: Icon, tone = "indigo", size = "md", className = "" }) {
  return (
    <span
      className={`bubble-icon bg-gradient-to-br shadow-lg ${TONES[tone] || TONES.indigo} ${SIZES[size] || SIZES.md} ${className}`}
    >
      {Icon ? <Icon className={size === "sm" ? "h-4 w-4" : size === "lg" ? "h-7 w-7" : "h-5 w-5"} strokeWidth={2.1} /> : null}
    </span>
  );
}
