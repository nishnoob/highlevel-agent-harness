import { getDb } from "@/lib/db/client";
import { webhookEvents } from "@/lib/db/schema";

/** Returns true if this dedupe key was newly claimed (first delivery). */
export async function tryClaimWebhookEvent(dedupeKey: string): Promise<boolean> {
  const claimed = await getDb()
    .insert(webhookEvents)
    .values({ dedupeKey })
    .onConflictDoNothing()
    .returning({ dedupeKey: webhookEvents.dedupeKey });
  return claimed.length > 0;
}
