export default function Loading() {
  return (
    <div className="page" role="status" aria-label="Loading">
      <div className="skeleton mb-5 h-12 w-72 rounded-xl" />
      <div className="grid gap-5 md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-80 rounded-2xl" />
        ))}
      </div>
      <span className="sr-only">Loading VoltNest</span>
    </div>
  );
}
