import { Skeleton } from "@/components/ui/skeleton";

export function SkillsSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 overflow-hidden rounded-lg border">
      <div className="w-[20%] shrink-0 space-y-0 border-r">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex gap-2 border-b px-3 py-3">
            <Skeleton className="size-4 shrink-0 rounded" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-hidden p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="min-h-64 w-full rounded-md" />
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
        <div className="shrink-0 border-t p-4">
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
    </div>
  );
}