/**
 * One shape for what the app does: a bell on top (it reminds you) ending in a
 * bookmark's notch (you saved it). The same drawing is app/icon.svg.
 */
export function Logo() {
  return (
    <span className="brandmark">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--accent)" />
        <path fill="var(--on-accent)" d="M14.4 7.9a1.7 1.7 0 1 1 3.2 0C20.9 8.7 23 11.6 23 15.2v4.5l1.9 5.2c.3.9-.6 1.7-1.4 1.2L16 21.9l-7.5 4.2c-.8.5-1.7-.3-1.4-1.2L9 19.7v-4.5c0-3.6 2.1-6.5 5.4-7.3z" />
      </svg>
      <span className="wordmark">Pinned</span>
    </span>
  );
}
