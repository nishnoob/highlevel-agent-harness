import { findSessionUrlField, updateContact } from "@/lib/crm/contacts";
import { isSessionUrlSynced, markSessionUrlSynced } from "@/lib/db/conversations";
import { log } from "@/lib/logger";
import { sessionUrl } from "@/lib/observability/links";
import { withSpan } from "@/lib/observability/with-span";

type SyncSessionUrlResult =
  | { synced: true }
  | { skipped: true; reason: string };

export async function syncSessionUrlToContact(params: {
  locationId: string;
  contactId: string;
  conversationId: string;
}): Promise<void> {
  const { locationId, contactId, conversationId } = params;

  try {
    await withSpan(
      "crm.sync_session_url",
      { conversation_id: conversationId },
      async (): Promise<SyncSessionUrlResult> => {
        const url = sessionUrl(conversationId);
        if (url === null) {
          return { skipped: true, reason: "no_session_url" };
        }

        if (await isSessionUrlSynced(conversationId)) {
          return { skipped: true, reason: "already_synced" };
        }

        const field = await findSessionUrlField(locationId);
        if ("error" in field) {
          log.warn("crm", "Langfuse session URL field lookup failed", {
            locationId,
            error: field.error,
          });
          return { skipped: true, reason: "field_lookup_error" };
        }
        if ("notFound" in field) {
          log.warn("crm", "Langfuse session URL custom field missing", { locationId });
          return { skipped: true, reason: "field_not_found" };
        }

        const updateResult = await updateContact(locationId, contactId, {
          customFields: [{ id: field.id, fieldValue: url }],
        });
        if ("error" in updateResult) {
          log.warn("crm", "failed to write Langfuse session URL to contact", {
            contactId,
            conversationId,
            error: updateResult.error,
          });
          return { skipped: true, reason: "update_failed" };
        }

        await markSessionUrlSynced(conversationId);
        return { synced: true };
      },
      (result) =>
        "synced" in result
          ? { synced: true }
          : { skipped: true, skip_reason: result.reason },
    );
  } catch (err) {
    log.warn("crm", "syncSessionUrlToContact unexpected error", { conversationId, err });
  }
}