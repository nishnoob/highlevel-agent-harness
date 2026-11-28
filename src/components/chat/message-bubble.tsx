import { cn } from "@/lib/utils";

export type ChatBubbleMessage = {
  id: string;
  role: "user" | "agent";
  body: string;
  pending?: boolean;
  streaming?: boolean;
};

type MessageBubbleProps = {
  message: ChatBubbleMessage;
};

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === "user";

  return (
    <div className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-2 text-sm leading-relaxed whitespace-pre-wrap shadow-sm",
          isUser ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted text-foreground rounded-bl-md",
          message.pending && "opacity-70",
        )}
      >
        {message.body}
        {message.streaming ? (
          <span aria-hidden="true" className="ml-1 inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-current align-middle" />
        ) : null}
      </div>
    </div>
  );
}
