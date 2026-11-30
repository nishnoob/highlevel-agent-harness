import Image from "next/image";

import { ChatButton } from "@/components/dealership/chat-button";
import { inventory } from "@/data/inventory";

const HERO_IMAGE = "/images/cars/ORD-002.jpg";

type SiteHeroProps = {
  widgetConfigured: boolean;
  chatReady: boolean;
  onOpenChat: () => void;
};

export function SiteHero({ widgetConfigured, chatReady, onOpenChat }: SiteHeroProps) {
  return (
    <section className="relative min-h-[560px] overflow-hidden bg-slate-950 text-slate-50">
      <Image
        src={HERO_IMAGE}
        alt=""
        fill
        priority
        className="object-cover opacity-50"
        sizes="100vw"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/85 to-slate-950/40" />
      <div className="relative mx-auto flex min-h-[560px] max-w-6xl flex-col justify-center px-6 py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-400">
          {inventory.business}
        </p>
        <h1 className="mt-4 max-w-2xl text-5xl font-semibold leading-[1.1] tracking-tight">
          Find your next road.
          <span className="mt-2 block text-slate-300">We&apos;ll help you get there.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
          {inventory.location}&apos;s trusted destination for certified pre-owned vehicles. Transparent pricing,
          thorough inspections, and friendly guidance from first enquiry to test drive.
        </p>
        <div className="mt-10">
          <ChatButton
            widgetConfigured={widgetConfigured}
            ready={chatReady}
            onOpenChat={onOpenChat}
            size="lg"
            className="bg-amber-500 text-slate-950 hover:bg-amber-400"
          >
            Chat with us
          </ChatButton>
        </div>
      </div>
    </section>
  );
}