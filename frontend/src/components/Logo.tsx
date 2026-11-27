export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Stormline">
      <rect width="32" height="32" rx="9" fill="#ff5a1f" />
      <path d="M8 22c4-1 5-6 8-6s4 5 8 4" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="9" cy="11" r="2.5" fill="#fff" />
    </svg>
  );
}
