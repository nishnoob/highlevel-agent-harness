export type LeadConnectorChatWidget = {
  openWidget: () => void;
  closeWidget?: () => void;
  isActive?: () => boolean;
  localizeWidget?: (labels: Record<string, string>) => void;
};

declare global {
  interface Window {
    leadConnector?: {
      chatWidget?: LeadConnectorChatWidget;
    };
  }
}

export function getChatWidget(): LeadConnectorChatWidget | undefined {
  if (typeof window === "undefined") return undefined;
  return window.leadConnector?.chatWidget;
}

export function openLeadConnectorChat(): void {
  getChatWidget()?.openWidget();
}