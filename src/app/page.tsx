import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">HighLevel Convo Agent</h1>
        <p className="text-muted-foreground">
          Custom chat UI that sends Live Chat inbound messages through the Conversations API and streams the static agent
          reply over SSE when the InboundMessage webhook echoes.
        </p>
      </div>
      <Button asChild>
        <Link href="/chat">Open chat</Link>
      </Button>
    </main>
  );
}