const API_BASE = "https://services.leadconnectorhq.com";

type Tokens = { accessToken: string; refreshToken: string; expiresAt: number };

// In-memory token stores. Lost on server restart.
// Kept on globalThis so they are shared across route modules and survive dev hot reloads.
const g = globalThis as unknown as { __ghlTokens?: Map<string, Tokens>; __ghlCompanyTokens?: Map<string, Tokens> };
// Sub-account (Location) tokens, keyed by locationId.
const tokens = (g.__ghlTokens ??= new Map<string, Tokens>());
// Agency (Company) tokens, keyed by companyId. Issued when the app is installed from an agency login.
const companyTokens = (g.__ghlCompanyTokens ??= new Map<string, Tokens>());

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
    // Log the HighLevel error fields only, never the token values.
    return {
      ok: false as const,
      status: res.status,
      error: data.error ?? data.message ?? "unexpected token response",
      // Field names only (no values), to see what HighLevel actually returned.
      keys: Object.keys(data),
    };
  }
  const t = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  if (data.locationId) {
    tokens.set(data.locationId, t);
    return { ok: true as const, kind: "Location", id: data.locationId as string, expiresIn: data.expires_in as number };
  }
  companyTokens.set(data.companyId, t);
  return { ok: true as const, kind: "Company", id: data.companyId as string, expiresIn: data.expires_in as number };
}

// Returns a Location token, exchanging a stored agency token via POST /oauth/locationToken when needed.
async function getLocationToken(locationId: string) {
  const existing = tokens.get(locationId);
  if (existing && Date.now() < existing.expiresAt) return { token: existing.accessToken };

  const company = [...companyTokens.entries()].find(([, t]) => Date.now() < t.expiresAt);
  if (!company) return { error: `no valid OAuth token for location ${locationId} - install the app first (refresh not implemented)` };
  const [companyId, companyToken] = company;

  const res = await fetch(`${API_BASE}/oauth/locationToken`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${companyToken.accessToken}`,
      // /oauth/locationToken was removed in "v3"; it needs a date-based API version.
      Version: "2021-07-28",
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ companyId, locationId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    return { error: `location token exchange failed (HTTP ${res.status}): ${data.message ?? data.error ?? "no access_token"}` };
  }
  tokens.set(locationId, {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  });
  console.log(`[oauth] obtained location token for ${locationId} from agency token (company ${companyId})`);
  return { token: data.access_token as string };
}

async function readJsonOrText(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

// Message types accepted by POST /conversations/messages that map to inbound customer channels.
export type ConversationMessageType = "Live_Chat" | "SMS" | "Email" | "WhatsApp" | "FB" | "IG";

// Conversations API: send an agent reply. The API has no conversationId request field; HighLevel places the
// message in the contact's existing conversation for that channel and returns the conversationId in the response.
export async function sendConversationMessage(locationId: string, contactId: string, type: ConversationMessageType, message: string) {
  const t = await getLocationToken(locationId);
  if (!t.token) return { skipped: t.error };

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

// Conversations API: add an INBOUND message as if the contact had sent it from our own UI.
// Experiment: checks whether HighLevel emits an InboundMessage webhook for API-added messages.
export async function addInboundMessage(locationId: string, contactId: string, type: ConversationMessageType, message: string) {
  const t = await getLocationToken(locationId);
  if (!t.token) return { skipped: t.error };

  const res = await fetch(`${API_BASE}/conversations/messages/inbound`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${t.token}`,
      Version: "v3",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ type, direction: "inbound", contactId, message }),
  });
  return { status: res.status, body: await readJsonOrText(res) };
}

export function getConfiguredLocationId() {
  return process.env.HIGHLEVEL_LOCATION_ID ?? "";
}

export async function upsertContact(locationId: string, name: string, email: string) {
  const t = await getLocationToken(locationId);
  if (!t.token) return { error: t.error };

  const parts = name.trim().split(/\s+/);
  const firstName = parts[0] ?? name;
  const lastName = parts.slice(1).join(" ") || undefined;

  const res = await fetch(`${API_BASE}/contacts/upsert`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${t.token}`,
      Version: "2021-07-28",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      locationId,
      firstName,
      ...(lastName ? { lastName } : {}),
      email,
      source: "Custom Chat UI",
    }),
  });
  const body = (await readJsonOrText(res)) as Record<string, unknown>;
  const contact = body.contact as Record<string, unknown> | undefined;
  const contactId = (contact?.id ?? body.id) as string | undefined;
  if (!res.ok || !contactId) {
    return { error: `contact upsert failed (HTTP ${res.status}): ${String(body.message ?? body.error ?? "no contact id")}` };
  }
  return { contactId };
}

export async function findConversationId(locationId: string, contactId: string) {
  const t = await getLocationToken(locationId);
  if (!t.token) return { error: t.error };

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
  role: "user" | "agent";
  body: string;
  dateAdded: string;
};

function parseMessageList(data: unknown): Array<{ id: string; body?: string; direction?: string; dateAdded?: string }> {
  if (!data || typeof data !== "object") return [];
  const root = data as Record<string, unknown>;
  if (Array.isArray(root)) return root as Array<{ id: string; body?: string; direction?: string; dateAdded?: string }>;
  const nested = root.messages as Record<string, unknown> | undefined;
  if (nested && Array.isArray(nested.messages)) {
    return nested.messages as Array<{ id: string; body?: string; direction?: string; dateAdded?: string }>;
  }
  if (Array.isArray(root.messages)) {
    return root.messages as Array<{ id: string; body?: string; direction?: string; dateAdded?: string }>;
  }
  return [];
}

export async function getConversationMessages(locationId: string, conversationId: string, limit = 50) {
  const t = await getLocationToken(locationId);
  if (!t.token) return { error: t.error };

  const url = new URL(`${API_BASE}/conversations/${conversationId}/messages`);
  url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 100)));

  console.log(`[highlevel] GET /conversations/${conversationId}/messages limit=${limit}`);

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
      const role: ChatHistoryMessage["role"] = m.direction === "inbound" ? "user" : "agent";
      return {
        id: m.id,
        role,
        body: m.body as string,
        dateAdded: m.dateAdded ?? new Date().toISOString(),
      };
    })
    .reverse();

  return { messages };
}
