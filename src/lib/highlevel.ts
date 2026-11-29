import { getLocationAccessToken, persistOAuthExchange } from "@/lib/crm/auth";
import { log } from "@/lib/logger";

const API_BASE = "https://services.leadconnectorhq.com";

export async function exchangeCodeForToken(code: string) {
  const res = await fetch(`${API_BASE}/oauth/token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.HIGHLEVEL_CLIENT_ID ?? "",
      client_secret: process.env.HIGHLEVEL_CLIENT_SECRET ?? "",
      grant_type: "authorization_code",
      code,
      user_type: "Location",
      redirect_uri: process.env.HIGHLEVEL_REDIRECT_URI ?? "",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token || (!data.locationId && !data.companyId)) {
    return {
      ok: false as const,
      status: res.status,
      error: data.error ?? data.message ?? "unexpected token response",
      keys: Object.keys(data),
    };
  }

  const kind = data.locationId ? ("Location" as const) : ("Company" as const);
  const id = (data.locationId ?? data.companyId) as string;

  await persistOAuthExchange({
    kind,
    id,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in as number,
  });

  return { ok: true as const, kind, id, expiresIn: data.expires_in as number };
}

async function readJsonOrText(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export type ConversationMessageType = "Live_Chat" | "SMS" | "Email" | "WhatsApp" | "FB" | "IG";

export async function sendConversationMessage(locationId: string, contactId: string, type: ConversationMessageType, message: string) {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { skipped: t.error };

  const res = await fetch(`${API_BASE}/conversations/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${t.token}`,
      Version: "v3",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ type, contactId, message, status: "pending" }),
  });
  return { status: res.status, body: await readJsonOrText(res) };
}

export async function findConversationId(locationId: string, contactId: string) {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error };

  const url = new URL(`${API_BASE}/conversations/search`);
  url.searchParams.set("locationId", locationId);
  url.searchParams.set("contactId", contactId);
  url.searchParams.set("limit", "1");

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${t.token}`,
      Version: "2021-04-15",
      Accept: "application/json",
    },
  });
  const body = (await readJsonOrText(res)) as Record<string, unknown>;
  if (!res.ok) {
    return { error: `conversation search failed (HTTP ${res.status})` };
  }
  const conversations = body.conversations as Array<{ id?: string }> | undefined;
  const id = conversations?.[0]?.id;
  return { conversationId: id ?? null };
}

export type ChatHistoryMessage = {
  id: string;
  sender: "customer" | "agent";
  channel: string;
  body: string;
  dateAdded: string;
};

export function mapMessageTypeToChannel(messageType: string | undefined): string {
  if (!messageType) return "Live_Chat";
  const key = messageType
    .toUpperCase()
    .replace(/^TYPE_/, "")
    .replace(/[_\-\s]/g, "");
  const map: Record<string, string> = {
    LIVECHAT: "Live_Chat",
    WEBCHAT: "Live_Chat",
    SMS: "SMS",
    EMAIL: "Email",
    WHATSAPP: "WhatsApp",
    FB: "FB",
    FACEBOOK: "FB",
    IG: "IG",
    INSTAGRAM: "IG",
  };
  return map[key] ?? "Live_Chat";
}

export type ParsedSendMessageResponse = {
  messageId: string | null;
  dateAdded: string | null;
};

export function parseSendMessageResponse(
  status: number,
  body: Record<string, unknown> | string | undefined,
): ParsedSendMessageResponse {
  if (!body || typeof body !== "object") {
    log.warn("highlevel", "send response non-object body", { httpStatus: status, body });
    return { messageId: null, dateAdded: null };
  }
  const messageId =
    typeof body.messageId === "string"
      ? body.messageId
      : typeof body.id === "string"
        ? body.id
        : null;
  const dateAdded =
    typeof body.dateAdded === "string"
      ? body.dateAdded
      : typeof body.createdAt === "string"
        ? body.createdAt
        : null;
  if (!messageId) {
    log.warn("highlevel", "send response missing messageId", {
      httpStatus: status,
      keys: Object.keys(body).join(","),
      body,
    });
  }
  return { messageId, dateAdded };
}

function parseMessageList(data: unknown): Array<{
  id: string;
  body?: string;
  direction?: string;
  dateAdded?: string;
  messageType?: string;
}> {
  if (!data || typeof data !== "object") return [];
  const root = data as Record<string, unknown>;
  if (Array.isArray(root)) {
    return root as Array<{
      id: string;
      body?: string;
      direction?: string;
      dateAdded?: string;
      messageType?: string;
    }>;
  }
  const nested = root.messages as Record<string, unknown> | undefined;
  if (nested && Array.isArray(nested.messages)) {
    return nested.messages as Array<{
      id: string;
      body?: string;
      direction?: string;
      dateAdded?: string;
      messageType?: string;
    }>;
  }
  if (Array.isArray(root.messages)) {
    return root.messages as Array<{
      id: string;
      body?: string;
      direction?: string;
      dateAdded?: string;
      messageType?: string;
    }>;
  }
  return [];
}

export async function getConversationMessages(locationId: string, conversationId: string, limit = 50) {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error };

  const url = new URL(`${API_BASE}/conversations/${conversationId}/messages`);
  url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 100)));

  log.info("highlevel", "GET conversation messages", { conversationId, limit });

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${t.token}`,
      Version: "2021-04-15",
      Accept: "application/json",
    },
  });
  const body = await readJsonOrText(res);
  if (!res.ok) {
    return { error: `get messages failed (HTTP ${res.status})` };
  }

  const raw = parseMessageList(body);
  const messages: ChatHistoryMessage[] = raw
    .filter((m) => m.id && typeof m.body === "string" && m.body.length > 0)
    .map((m) => {
      const sender: ChatHistoryMessage["sender"] = m.direction === "inbound" ? "customer" : "agent";
      return {
        id: m.id,
        sender,
        channel: mapMessageTypeToChannel(m.messageType),
        body: m.body as string,
        dateAdded: m.dateAdded ?? new Date().toISOString(),
      };
    })
    .reverse();

  return { messages };
}