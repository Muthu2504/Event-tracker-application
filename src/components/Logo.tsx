import { useId } from 'react';

/**
 * A tilted ticket (events you are going to) with a tick on it (you have it
 * covered), in ticket-stub gold to red. The same drawing is app/icon.svg.
 */
export function Logo({ wordmark = true }: { wordmark?: boolean } = {}) {
  const id = useId();
  return (
    <span className="brandmark">
      <svg width="28" height="22" viewBox="3.5 6 25 20" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFB020" />
            <stop offset="0.55" stopColor="#F2683C" />
            <stop offset="1" stopColor="#D1344B" />
          </linearGradient>
        </defs>
        <g transform="rotate(-14 16 16)">
          <path fill={`url(#${id})`} d="M8 8.5h16a3 3 0 0 1 3 3v1.9a2.6 2.6 0 0 0 0 5.2v1.9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-1.9a2.6 2.6 0 0 0 0-5.2v-1.9a3 3 0 0 1 3-3z" />
          <path fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" d="M12.4 16.2l2.6 2.6 4.8-5.2" />
        </g>
      </svg>
      {wordmark && <span className="wordmark">Pinned</span>}
    </span>
  );
}
