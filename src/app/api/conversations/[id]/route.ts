import { getConversationWithContext } from "@/lib/db/conversations";
import { getRunByReplyMessageId, listRuns } from "@/lib/db/agent-runs";
import { listMessages } from "@/lib/db/messages";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const conversation = await getConversationWithContext(id);
  if (!conversation) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const storedMessages = await listMessages(id);
  const runs = await listRuns(id);

  const messages = await Promise.all(
    storedMessages.map(async (m) => {
      const base = {
        id: m.id,
        sender: m.sender,
        channel: m.channel,
        body: m.body,
        dateAdded: m.dateAdded.toISOString(),
      };
      if (m.sender !== "agent") return base;
      const run = await getRunByReplyMessageId(m.id);
      if (!run) return base;
      return {
        ...base,
        run: {
          id: run.id,
          status: run.status,
          errorCode: run.errorCode,
          provider: run.provider,
          model: run.model,
          createdAt: run.createdAt,
          finishedAt: run.finishedAt,
        },
      };
    }),
  );

  return Response.json({
    conversation: {
      id: conversation.id,
      locationId: conversation.locationId,
      contactId: conversation.contactId,
      contactName: conversation.contactName,
      contactEmail: conversation.contactEmail,
      contactPhone: conversation.contactPhone,
      lastMessageAt: conversation.lastMessageAt.toISOString(),
      backfilledAt: conversation.backfilledAt?.toISOString() ?? null,
    },
    messages,
    runs,
  });
}