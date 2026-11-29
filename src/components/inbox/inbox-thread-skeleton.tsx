import { Skeleton } from "@/components/ui/skeleton";

export function InboxThreadSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Skeleton className="h-16 w-full shrink-0 rounded-none" />
      <div className="space-y-4 p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className={i % 2 === 0 ? "ml-auto h-14 w-[50%] rounded-lg" : "h-14 w-[50%] rounded-lg"} />
        ))}
      </div>
    </div>
  );
}