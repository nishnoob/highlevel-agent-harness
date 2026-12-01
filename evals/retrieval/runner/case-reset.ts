import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { agentRuns, conversations, messages } from "@/lib/db/schema";

import { EVAL_CONTACT, EVAL_CONTACT_NAME } from "./setup";

const MINUTE_MS = 60_000;
const HISTORY_GAP_BEFORE_NOW_MS = 2 * MINUTE_MS;

export type HistoryTurn = { role: "user" | "agent"; text: string };

export function archiveConversationId(runId: string, provider: string, caseId: string): string {
  return `eval-archive:${runId}:${provider}:${caseId}`;
}

/**
 * Isolates local DB state for one case:
 *  - re-points the eval conversation's previous `messages` and `agent_runs` to an archive conversation (never
 *    deleted: `agent_runs.trigger_message_id` has an FK to `messages`),
 *  - resets handover state, sets `backfilled_at = now` so `ensureBackfilled` never pulls eval chatter from HighLevel,
 *    and fills contact details so `ensureContact` skips its HighLevel call,
 *  - seeds `history` as local messages ending >= 2 minutes before now, one minute apart.
 * Repeats of the same case merge into the same archive row (archive id follows the agreed format).
 */
export async function resetConversationForCase(input: {
  conversationId: string;
  contactId: string;
  locationId: string;
  caseId: string;
  provider: string;
  runId: string;
  history: HistoryTurn[];
  repeat?: number;
}): Promise<void> {
  const { conversationId, contactId, locationId, caseId, provider, runId, history } = input;
  const repeat = input.repeat ?? 0;
  const archiveId = archiveConversationId(runId, provider, caseId);
  const now = new Date();

  await getDb().transaction(async (tx) => {
    await tx
      .insert(conversations)
      .values({
        id: archiveId,
        locationId,
        contactId,
        contactName: EVAL_CONTACT_NAME,
        contactEmail: EVAL_CONTACT.email,
        contactPhone: EVAL_CONTACT.phone,
        backfilledAt: now,
        lastMessageAt: now,
      })
      .onConflictDoNothing();

    await tx.update(messages).set({ conversationId: archiveId }).where(eq(messages.conversationId, conversationId));
    await tx.update(agentRuns).set({ conversationId: archiveId }).where(eq(agentRuns.conversationId, conversationId));

    const cleared = {
      locationId,
      contactId,
      contactName: EVAL_CONTACT_NAME,
      contactEmail: EVAL_CONTACT.email,
      contactPhone: EVAL_CONTACT.phone,
      backfilledAt: now,
      handedOverAt: null,
      handoverReason: null,
      handoverSummary: null,
      handoverOwnerId: null,
      handoverOwnerName: null,
      lastMessageAt: now,
      updatedAt: now,
    };
    await tx
      .insert(conversations)
      .values({ id: conversationId, ...cleared })
      .onConflictDoUpdate({ target: conversations.id, set: cleared });

    if (history.length === 0) return;
    const lastAt = now.getTime() - HISTORY_GAP_BEFORE_NOW_MS;
    await tx.insert(messages).values(
      history.map((turn, n) => ({
        // Unique per run/provider/case/repeat: earlier seeded rows are archived, not deleted, so ids must not recur.
        id: `eval-hist-${runId}-${provider}-${caseId}-r${repeat}-${n}`,
        conversationId,
        sender: turn.role === "user" ? "customer" : "agent",
        channel: "Live_Chat",
        body: turn.text,
        parts: null,
        dateAdded: new Date(lastAt - (history.length - 1 - n) * MINUTE_MS),
      })),
    );
  });
}
