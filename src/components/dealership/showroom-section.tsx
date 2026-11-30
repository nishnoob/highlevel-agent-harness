import { ChatButton } from "@/components/dealership/chat-button";
import { inventory } from "@/data/inventory";

type ShowroomSectionProps = {
  widgetConfigured: boolean;
  chatReady: boolean;
  onOpenChat: () => void;
};

export function ShowroomSection({ widgetConfigured, chatReady, onOpenChat }: ShowroomSectionProps) {
  return (
    <section className="bg-slate-900 px-6 py-20 text-slate-50">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-12">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">Visit us</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight">Visit our showroom</h2>
          <p className="mt-4 text-lg text-slate-300">
            Our showroom is in <span className="font-medium text-white">{inventory.location}</span>. Arrange a visit
            to see your shortlisted cars in person, ask detailed questions, and book a test drive at a time that suits
            you.
          </p>
        </div>
        <ChatButton
          widgetConfigured={widgetConfigured}
          ready={chatReady}
          onOpenChat={onOpenChat}
          size="lg"
          variant="outline"
          className="shrink-0 border-amber-400/50 bg-transparent text-amber-300 hover:bg-amber-400/10 hover:text-amber-200"
        >
          Chat with us
        </ChatButton>
      </div>
    </section>
  );
}