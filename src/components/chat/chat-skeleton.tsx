import { Skeleton } from "@/components/ui/skeleton";

export function ChatSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4">
      <Skeleton className="ml-auto h-10 w-3/5 rounded-2xl" />
      <Skeleton className="h-10 w-2/5 rounded-2xl" />
      <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
      <Skeleton className="h-10 w-4/5 rounded-2xl" />
    </div>
  );
}