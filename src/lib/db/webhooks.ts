import { eq } from "drizzle-orm";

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

/** Release a claim so HighLevel can retry after a failed ingest. */
export async function releaseWebhookEvent(dedupeKey: string): Promise<void> {
  await getDb().delete(webhookEvents).where(eq(webhookEvents.dedupeKey, dedupeKey));
}
