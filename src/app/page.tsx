import Link from "next/link";
import Script from "next/script";

import { Button } from "@/components/ui/button";

const widgetId = process.env.NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID;

export default function HomePage() {
  return (
    <>
      {widgetId ? (
        <Script
          src="https://widgets.leadconnectorhq.com/loader.js"
          data-resources-url="https://widgets.leadconnectorhq.com/chat-widget/loader.js"
          data-widget-id={widgetId}
        />
      ) : null}

      <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-50">
        <header className="border-b border-white/10">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-amber-400/90">Open Road Car Rentals</p>
              <h1 className="text-lg font-semibold tracking-tight">Drive farther. Worry less.</h1>
            </div>
            <nav className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="border-white/20 bg-white/5" asChild>
                <Link href="/config">Agent config</Link>
              </Button>
              <Button variant="outline" size="sm" className="border-white/20 bg-white/5" asChild>
                <Link href="/traces">Traces</Link>
              </Button>
            </nav>
          </div>
        </header>

        <div className="mx-auto grid max-w-5xl gap-10 px-6 py-16 md:grid-cols-2 md:items-center">
          <div className="space-y-6">
            <h2 className="text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
              Premium rentals for weekend getaways and business travel.
            </h2>
            <p className="text-lg text-slate-300">
              Ask about vehicle classes, daily rates, insurance, pickup locations, and availability. Our AI assistant is
              available 24/7 in the chat widget — look for the bubble in the corner of this page.
            </p>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>Compact, SUV, and luxury tiers</li>
              <li>Flexible pickup and drop-off</li>
              <li>Transparent deposits and mileage policy</li>
            </ul>
            {!widgetId ? (
              <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
                Set <code className="font-mono text-xs">NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID</code> in your env to load the
                HighLevel chat widget.
              </p>
            ) : null}
          </div>

          <aside className="rounded-2xl border border-white/10 bg-white/5 p-8 shadow-xl backdrop-blur">
            <p className="text-sm font-medium text-amber-300">Need a quote?</p>
            <p className="mt-2 text-2xl font-semibold">Start a live chat</p>
            <p className="mt-3 text-sm text-slate-400">
              Open the chat widget to talk with our rental assistant. Complete the contact form if prompted so we can follow
              up on your reservation.
            </p>
          </aside>
        </div>
      </main>
    </>
  );
}