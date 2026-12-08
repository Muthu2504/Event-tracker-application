/**
 * A bookmark (events you save) with calendar rings (they have dates) and an
 * amber dot (the day you get reminded of). The same drawing is app/icon.svg.
 */
export function Logo() {
  return (
    <span className="brandmark">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--accent)" />
        <path fill="#fff" d="M8.5 10a2.5 2.5 0 0 1 2.5-2.5h10a2.5 2.5 0 0 1 2.5 2.5v15.2a.8.8 0 0 1-1.25.66L16 21.6l-6.25 4.26a.8.8 0 0 1-1.25-.66z" />
        <path stroke="#fff" strokeWidth="2.2" strokeLinecap="round" d="M12.5 5v3.5M19.5 5v3.5" />
        <circle cx="16" cy="15" r="3.6" fill="#FFB224" />
      </svg>
      <span className="wordmark">Event<em>ry</em></span>
    </span>
  );
}
