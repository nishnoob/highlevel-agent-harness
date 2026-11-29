import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function TracesPlaceholderPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Turn traces</h1>
        <p className="text-muted-foreground">
          The trace inspector arrives in Phase 2. Until then, watch server logs for webhook and reply activity.
        </p>
      </div>
      <Button variant="outline" asChild>
        <Link href="/">Back to storefront</Link>
      </Button>
    </main>
  );
}