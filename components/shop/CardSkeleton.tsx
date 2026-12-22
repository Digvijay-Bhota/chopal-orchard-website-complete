/** The shape of a ProductCard, so that little moves when the apples arrive. */
export default function CardSkeleton({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden data-skeleton className={`card overflow-hidden !p-0 ${className}`}>
      <div className="skeleton aspect-[4/3] !rounded-none" />
      <div className="p-5">
        <div className="skeleton h-12 w-28" />
        <div className="skeleton mt-3 h-8 w-3/4" />
        <div className="skeleton mt-3 h-5 w-1/2" />
        <div className="skeleton mt-2 h-10" />
        <div className="skeleton mt-2 h-5 w-2/3" />
        <div className="skeleton my-3 h-5 w-24" />
        <div className="skeleton mt-6 h-8 w-32" />
        <div className="skeleton mt-4 h-14" />
      </div>
    </div>
  );
}
