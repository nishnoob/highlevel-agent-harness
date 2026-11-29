import { Skeleton } from "@/components/ui/skeleton";

export function ConfigSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 py-2">
      <div className="grid shrink-0 grid-cols-2 gap-4">
        <Skeleton className="h-9 w-full rounded-md" />
        <Skeleton className="h-9 w-full rounded-md" />
      </div>
      <Skeleton className="min-h-0 flex-1 w-full rounded-md" />
      <div className="flex shrink-0 items-center justify-between gap-4">
        <Skeleton className="h-9 w-36 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>
    </div>
  );
}