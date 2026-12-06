export function MarPilotLogo({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mp-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="55%" stopColor="#0d9488" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>
        <linearGradient id="mp-ring" x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#99f6e4" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#34d399" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="mp-arrow" x1="18" y1="44" x2="46" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ccfbf1" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#mp-bg)" />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke="white"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />
      <circle cx="32" cy="32" r="19" stroke="url(#mp-ring)" strokeWidth="1.75" strokeDasharray="4 3" />
      <circle cx="32" cy="32" r="11.5" stroke="white" strokeOpacity="0.22" strokeWidth="1.25" />
      <path
        d="M17.5 41.5L26.5 31L33 35.5L45.5 21.5"
        stroke="url(#mp-arrow)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M37.5 20.5H46.5V29.5"
        stroke="url(#mp-arrow)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="21" r="2.75" fill="#5eead4" />
    </svg>
  );
}
