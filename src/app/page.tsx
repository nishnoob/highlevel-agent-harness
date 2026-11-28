import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">HighLevel Convo Agent</h1>
        <p className="text-muted-foreground">
          Custom Live Chat UI backed by HighLevel Conversations API webhooks, OpenRouter LLM streaming, and an agent
          harness configuration dashboard.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link href="/chat">Open Chat</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/config">Agent Config</Link>
        </Button>
      </div>
    </main>
  );
}
