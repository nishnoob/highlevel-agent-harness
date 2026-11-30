import { useEffect, useState } from "react";

import { getChatWidget, openLeadConnectorChat } from "@/lib/chat-widget";

export function useChatWidget(widgetConfigured: boolean) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!widgetConfigured) return;

    if (getChatWidget()) {
      setReady(true);
      return;
    }

    const onLoaded = () => {
      setReady(true);
    };

    window.addEventListener("LC_chatWidgetLoaded", onLoaded);

    const poll = window.setInterval(() => {
      if (getChatWidget()) {
        setReady(true);
        window.clearInterval(poll);
      }
    }, 250);

    return () => {
      window.removeEventListener("LC_chatWidgetLoaded", onLoaded);
      window.clearInterval(poll);
    };
  }, []);

  function openChat() {
    if (!widgetConfigured || !ready) return;
    openLeadConnectorChat();
  }

  return { ready: widgetConfigured && ready, openChat, widgetConfigured };
}