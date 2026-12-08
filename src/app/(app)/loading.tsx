export default function Loading() {
  return (
    <div className="cards" aria-busy="true" aria-label="Loading events">
      {[0, 1, 2].map((i) => <div key={i} className="skeleton" />)}
    </div>
  );
}
