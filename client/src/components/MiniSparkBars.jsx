const PALETTE = {
  indigo: { bar: "#6366f1", dot: "rgba(99, 102, 241, 0.28)" },
  emerald: { bar: "#10b981", dot: "rgba(16, 185, 129, 0.28)" },
  amber: { bar: "#f59e0b", dot: "rgba(245, 158, 11, 0.28)" },
  rose: { bar: "#f43f5e", dot: "rgba(244, 63, 94, 0.28)" },
  sky: { bar: "#0ea5e9", dot: "rgba(14, 165, 233, 0.28)" },
};

const DOTS = [6, 16, 26, 36, 46];
const BARS = [
  { x: 56, h: 24, delay: "0ms" },
  { x: 66, h: 17, delay: "140ms" },
  { x: 76, h: 12, delay: "280ms" },
  { x: 86, h: 7, delay: "420ms" },
];

export function MiniSparkBars({ tone = "indigo" }) {
  const colors = PALETTE[tone] || PALETTE.indigo;

  return (
    <svg
      viewBox="0 0 96 32"
      className="h-8 w-24 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      {DOTS.map((cx) => (
        <circle key={cx} cx={cx} cy={27} r={2.2} fill={colors.dot} />
      ))}
      {BARS.map((bar) => (
        <rect
          key={bar.x}
          x={bar.x}
          y={29 - bar.h}
          width={5.5}
          height={bar.h}
          rx={2.75}
          fill={colors.bar}
          className="origin-bottom transition-transform duration-300 group-hover:scale-y-110"
          style={{ transitionDelay: bar.delay }}
        />
      ))}
    </svg>
  );
}
