import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ChatButtonProps = ComponentProps<typeof Button> & {
  widgetConfigured: boolean;
  ready: boolean;
  onOpenChat: () => void;
  /** Reserved for a future widget prefill API; currently opens chat only. */
  context?: string;
};

export function ChatButton({
  widgetConfigured,
  ready,
  onOpenChat,
  context: _context,
  children,
  className,
  disabled,
  onClick,
  ...props
}: ChatButtonProps) {
  if (!widgetConfigured) return null;

  return (
    <Button
      type="button"
      className={cn(className)}
      disabled={disabled ?? !ready}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) onOpenChat();
      }}
      {...props}
    >
      {children}
    </Button>
  );
}