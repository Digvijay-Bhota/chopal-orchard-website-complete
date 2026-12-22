const Block = ({ className }: { className: string }) => <div className={`skeleton ${className}`} />;

/** Placeholders in the shape of the dashboard, so little moves when it arrives. */
export default function DashboardSkeleton() {
  return (
    <div role="status" className="mt-4 space-y-4">
      <span className="sr-only">Loading dashboard…</span>
      <Block className="h-48" />
      <div>
        <Block className="h-6 w-32" />
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 1, 2, 3].map((tile) => (
            <Block key={tile} className="h-24" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:w-80">
        {[0, 1, 2].map((button) => (
          <Block key={button} className="h-12" />
        ))}
      </div>
      <Block className="h-80" />
      <Block className="h-64" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Block className="h-40" />
        <Block className="h-40" />
      </div>
    </div>
  );
}
