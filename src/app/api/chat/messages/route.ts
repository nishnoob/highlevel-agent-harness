import {
  addInboundMessage,
  findConversationId,
  getConfiguredLocationId,
  getConversationMessages,
} from "@/lib/highlevel";
import { sendMessageSchema } from "@/lib/chat-schemas";

export async function POST(req: Request) {
  const locationId = getConfiguredLocationId();
  if (!locationId) {
    return Response.json({ error: "HIGHLEVEL_LOCATION_ID is not configured" }, { status: 500 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = sendMessageSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const { contactId, text } = parsed.data;
  const result = await addInboundMessage(locationId, contactId, "Live_Chat", text);
  if ("skipped" in result) {
    return Response.json({ error: result.skipped }, { status: 502 });
  }
  if (result.status < 200 || result.status >= 300) {
    return Response.json({ error: "HighLevel rejected inbound message", detail: result.body }, { status: 502 });
  }

  const body = result.body as Record<string, unknown> | string;
  const messageId =
    typeof body === "object" && body && "messageId" in body ? String(body.messageId) : undefined;

  return Response.json({ messageId: messageId ?? null });
}

export async function GET(req: Request) {
  const locationId = getConfiguredLocationId();
  if (!locationId) {
    return Response.json({ error: "HIGHLEVEL_LOCATION_ID is not configured" }, { status: 500 });
  }

  const contactId = new URL(req.url).searchParams.get("contactId")?.trim();
  if (!contactId) {
    return Response.json({ error: "contactId is required" }, { status: 400 });
  }

  const conv = await findConversationId(locationId, contactId);
  if ("error" in conv) {
    return Response.json({ error: conv.error }, { status: 502 });
  }
  if (!conv.conversationId) {
    return Response.json({ messages: [] });
  }

  const history = await getConversationMessages(locationId, conv.conversationId, 100);
  if ("error" in history) {
    return Response.json({ error: history.error }, { status: 502 });
  }

  return Response.json({ messages: history.messages });
}