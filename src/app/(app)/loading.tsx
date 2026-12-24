export default function Loading() {
  return (
    <div className="page" aria-busy="true">
      <p className="sr-only" role="status">Loading</p>
      <div className="skeletons" aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} />)}</div>
    </div>
  );
}
