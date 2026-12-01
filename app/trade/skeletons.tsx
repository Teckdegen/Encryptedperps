"use client";

export function Bone({ className }: { className: string }) {
  return <span className={`silver-shimmer inline-block rounded-sm ${className}`} aria-hidden />;
}

/** Market bar / stats row skeleton */
export function StatsSkeleton() {
  return (
    <div className="flex items-center gap-3 px-2.5 py-1.5 sm:gap-5 sm:px-3" aria-hidden>
      <div className="inline-flex shrink-0 items-center gap-1.5">
        <Bone className="h-5 w-5 rounded-md" />
        <Bone className="h-3 w-12" />
        <Bone className="h-2.5 w-2.5" />
      </div>
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-x-4 overflow-hidden sm:gap-x-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="shrink-0 space-y-1.5">
            <Bone className="h-2.5 w-14" />
            <Bone className="h-3 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Chart panel skeleton */
export function ChartSkeleton() {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden" aria-hidden>
      <div className="flex shrink-0 items-center gap-1.5 border-b border-white/[0.08] px-2 py-1.5">
        <div className="flex items-center gap-0.5 rounded-md bg-white/[0.04] p-0.5">
          {Array.from({ length: 5 }, (_, i) => (
            <Bone key={i} className="h-7 w-8 rounded-md" />
          ))}
        </div>
        <Bone className="ml-1 hidden h-7 w-24 rounded-md sm:block" />
        <Bone className="ml-auto hidden h-7 w-28 rounded-md sm:block" />
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="absolute top-3 left-3 z-10 space-y-2">
          <Bone className="h-2.5 w-28" />
          <Bone className="h-3 w-40" />
        </div>
        <div className="flex h-full items-end gap-1 px-3 pt-14 pb-6">
          {Array.from({ length: 24 }, (_, i) => {
            const h = 28 + ((i * 17) % 55);
            return (
              <span
                key={i}
                className="silver-shimmer min-w-0 flex-1 rounded-sm"
                style={{ height: `${h}%` }}
                aria-hidden
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Buy/sell trade sidebar skeleton */
export function TradeSidebarSkeleton({ flushScroll = false }: { flushScroll?: boolean }) {
  return (
    <aside
      className={`flex flex-col bg-[#121212] ${flushScroll ? "h-auto" : "h-full min-h-0"}`}
      aria-hidden
    >
      <div className={`flex flex-col px-4 pt-3 pb-3 ${flushScroll ? "" : "min-h-0 flex-1"}`}>
        <div className="mb-4 flex items-end gap-5">
          <Bone className="h-5 w-10" />
          <Bone className="h-5 w-10" />
        </div>

        <div className={`space-y-5 ${flushScroll ? "" : "min-h-0 flex-1"}`}>
          <div>
            <Bone className="mb-2 h-3 w-16" />
            <Bone className="h-12 w-full rounded-2xl" />
          </div>
          <div>
            <Bone className="mb-2 h-3 w-24" />
            <Bone className="h-12 w-full rounded-2xl" />
          </div>
          <div>
            <Bone className="mb-2 h-3 w-14" />
            <Bone className="h-14 w-full rounded-2xl" />
            <div className="mt-2.5 flex justify-between">
              <Bone className="h-2.5 w-16" />
              <Bone className="h-2.5 w-24" />
            </div>
            <div className="mt-3 flex gap-2">
              <Bone className="h-8 w-12 rounded-full" />
              <Bone className="h-8 w-12 rounded-full" />
              <Bone className="h-8 w-12 rounded-full" />
              <Bone className="h-8 w-14 rounded-full" />
            </div>
          </div>
          <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex justify-between gap-3">
                <Bone className="h-3 w-28" />
                <Bone className="h-3 w-20" />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 shrink-0">
          <Bone className="h-12 w-full rounded-2xl" />
        </div>
      </div>
    </aside>
  );
}
