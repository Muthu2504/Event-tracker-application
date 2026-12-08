export default function Loading() {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading events">
      {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" />)}
    </div>
  );
}
