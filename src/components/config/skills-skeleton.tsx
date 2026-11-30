import { Skeleton } from "@/components/ui/skeleton";

export function SkillsSkeleton() {
  return (
    <div className="flex h-[calc(100vh-8rem)] overflow-hidden rounded-lg border">
      <div className="w-[20%] shrink-0 space-y-0 border-r">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex gap-2 border-b px-3 py-3">
            <Skeleton className="size-4 shrink-0 rounded" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      </div>
      <div className="flex-1 space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-6 w-20" />
        </div>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-full max-w-lg" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="min-h-64 w-full rounded-md" />
        <Skeleton className="h-24 w-full rounded-md" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-32 w-full rounded-lg" />
      </div>
    </div>
  );
}