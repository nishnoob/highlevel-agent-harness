import { Skeleton } from "@/components/ui/skeleton";

export function InboxSkeleton() {
  return (
    <div className="flex h-[calc(100vh-8rem)] overflow-hidden rounded-lg border">
      <div className="w-[30%] shrink-0 border-r p-0">
        {Array.from({ length: 8 }).map((_, i) => (
          <div className="flex gap-3 border-b px-3 py-3" key={i}>
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-1 flex-col">
        <Skeleton className="h-16 w-full shrink-0 rounded-none" />
        <div className="space-y-4 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className={i % 2 === 0 ? "ml-auto h-14 w-[50%] rounded-lg" : "h-14 w-[50%] rounded-lg"} />
          ))}
        </div>
      </div>
    </div>
  );
}