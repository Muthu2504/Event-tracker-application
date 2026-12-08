'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="empty panel-box" role="alert">
      <p>Something went wrong loading your events.</p>
      <button type="button" className="btn secondary" onClick={reset}>Try again</button>
    </div>
  );
}
