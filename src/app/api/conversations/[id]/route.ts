import { getConversationWithContext } from "@/lib/db/conversations";
import { listRuns } from "@/lib/db/agent-runs";
import { listMessages } from "@/lib/db/messages";
import { buildToolSkillIndex, extractToolCallsFromParts } from "@/lib/inbox/tool-calls-from-parts";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const conversation = await getConversationWithContext(id);
  if (!conversation) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const storedMessages = await listMessages(id);
  const runs = await listRuns(id);
  const toolSkillIndex = await buildToolSkillIndex();
  const runByReplyId = new Map(
    runs.flatMap((run) => (run.replyMessageId ? [[run.replyMessageId, run] as const] : [])),
  );
  // Also index runs without a reply message (pending / failed / aborted) by their
  // triggering customer message so their status and Langfuse trace stay accessible.
  const runWithoutReplyByTriggerId = new Map<string, (typeof runs)[number]>();
  for (const run of runs) {
    if (!run.replyMessageId && !runWithoutReplyByTriggerId.has(run.triggerMessageId)) {
      runWithoutReplyByTriggerId.set(run.triggerMessageId, run);
    }
  }

  const messages = storedMessages.map((m) => {
    const base = {
      id: m.id,
      sender: m.sender,
      channel: m.channel,
      body: m.body,
      dateAdded: m.dateAdded.toISOString(),
    };
    const run =
      m.sender === "agent" ? runByReplyId.get(m.id) : runWithoutReplyByTriggerId.get(m.id);
    const toolCalls =
      m.sender === "agent" ? extractToolCallsFromParts(m.parts, toolSkillIndex) : undefined;
    const withToolCalls =
      toolCalls && toolCalls.length > 0 ? { ...base, toolCalls } : base;
    if (!run) return withToolCalls;
    return {
      ...withToolCalls,
      run: {
        id: run.id,
        status: run.status,
        errorCode: run.errorCode,
        provider: run.provider,
        model: run.model,
        langfuseTraceId: run.langfuseTraceId,
        createdAt: run.createdAt,
        finishedAt: run.finishedAt,
      },
    };
  });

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
      handedOverAt: conversation.handedOverAt?.toISOString() ?? null,
      handoverReason: conversation.handoverReason ?? null,
      handoverSummary: conversation.handoverSummary ?? null,
      handoverOwnerId: conversation.handoverOwnerId ?? null,
      handoverOwnerName: conversation.handoverOwnerName ?? null,
    },
    messages,
    runs,
  });
}