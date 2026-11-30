"use client";

import Link from "next/link";
import Script from "next/script";
import { Code2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AvailableVehicles } from "@/components/dealership/available-vehicles";
import { ShowroomSection } from "@/components/dealership/showroom-section";
import { SiteFooter } from "@/components/dealership/site-footer";
import { SiteHero } from "@/components/dealership/site-hero";
import { WhyOpenRoad } from "@/components/dealership/why-open-road";
import { useChatWidget } from "@/hooks/use-chat-widget";
import { inventory } from "@/data/inventory";

const widgetId = process.env.NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID;
const widgetConfigured = Boolean(widgetId);

export default function HomePage() {
  const { ready, openChat } = useChatWidget(widgetConfigured);

  return (
    <>
      {widgetId ? (
        <Script
          src="https://widgets.leadconnectorhq.com/loader.js"
          data-resources-url="https://widgets.leadconnectorhq.com/chat-widget/loader.js"
          data-widget-id={widgetId}
        />
      ) : null}

      <div className="min-h-screen bg-white text-slate-900">
        <header className="absolute inset-x-0 top-0 z-10 border-b border-white/10 bg-slate-950/40 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">{inventory.business}</p>
              <p className="text-xs text-slate-300">{inventory.location}</p>
            </div>
            <nav>
              <Button variant="outline" size="sm" className="gap-2 border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white" asChild>
                <Link href="/developers">
                  <Code2 className="size-4" aria-hidden />
                  Control panel
                </Link>
              </Button>
            </nav>
          </div>
        </header>

        <main>
          <SiteHero widgetConfigured={widgetConfigured} chatReady={ready} onOpenChat={openChat} />
          <AvailableVehicles widgetConfigured={widgetConfigured} chatReady={ready} onOpenChat={openChat} />
          <WhyOpenRoad />
          <ShowroomSection widgetConfigured={widgetConfigured} chatReady={ready} onOpenChat={openChat} />
        </main>
        <SiteFooter />
      </div>
    </>
  );
}