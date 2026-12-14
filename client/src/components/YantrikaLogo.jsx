import { useId } from "react";

export function YantrikaLogo({ className = "h-10 w-10" }) {
  const gradId = useId();

  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E1B4B" />
          <stop offset="100%" stopColor="#4338CA" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${gradId})`} />
      <rect
        x="20"
        y="5.5"
        width="20.5"
        height="20.5"
        rx="2.5"
        transform="rotate(45 20 5.5)"
        stroke="#A5B4FC"
        strokeOpacity="0.4"
        strokeWidth="1.1"
      />
      <path
        d="M12.5 12L20 20.8L27.5 12M20 20.8V29"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="11.2" r="2.2" fill="#F59E0B" />
    </svg>
  );
}
