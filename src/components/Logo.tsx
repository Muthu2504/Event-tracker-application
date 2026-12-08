/**
 * A tilted ticket (events you are going to) with a tick cut out of it (you have
 * it covered). The same drawing is app/icon.svg.
 */
export function Logo() {
  return (
    <span className="brandmark">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--accent)" />
        <g transform="rotate(-14 16 16)">
          <path fill="var(--on-accent)" d="M8 8.5h16a3 3 0 0 1 3 3v1.9a2.6 2.6 0 0 0 0 5.2v1.9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-1.9a2.6 2.6 0 0 0 0-5.2v-1.9a3 3 0 0 1 3-3z" />
          <path fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" d="M12.4 16.2l2.6 2.6 4.8-5.2" />
        </g>
      </svg>
      <span className="wordmark">Pinned</span>
    </span>
  );
}
