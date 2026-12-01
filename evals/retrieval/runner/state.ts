import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type EvalState = {
  contactId: string;
  conversationId: string;
  locationId: string;
};

export const EVAL_STATE_PATH = path.resolve(process.cwd(), "evals/.eval-state.json");

function nonEmpty(value: string | undefined): string | null {
  const v = value?.trim();
  return v ? v : null;
}

async function readStateFile(): Promise<Partial<EvalState>> {
  try {
    const parsed: unknown = JSON.parse(await readFile(EVAL_STATE_PATH, "utf8"));
    if (typeof parsed !== "object" || parsed === null) return {};
    const o = parsed as Record<string, unknown>;
    return {
      ...(typeof o.contactId === "string" ? { contactId: o.contactId } : {}),
      ...(typeof o.conversationId === "string" ? { conversationId: o.conversationId } : {}),
      ...(typeof o.locationId === "string" ? { locationId: o.locationId } : {}),
    };
  } catch {
    return {};
  }
}

/**
 * Reads the persisted sandbox eval contact/conversation. Env overrides win:
 * `EVAL_HIGHLEVEL_CONTACT_ID`, `EVAL_HIGHLEVEL_CONVERSATION_ID`. Returns null when incomplete, or when the
 * file was written for a different `HIGHLEVEL_LOCATION_ID` (and no env override is set).
 */
export async function readEvalState(): Promise<EvalState | null> {
  const file = await readStateFile();
  const envLocation = nonEmpty(process.env.HIGHLEVEL_LOCATION_ID);
  const envContact = nonEmpty(process.env.EVAL_HIGHLEVEL_CONTACT_ID);
  const envConversation = nonEmpty(process.env.EVAL_HIGHLEVEL_CONVERSATION_ID);

  const fileUsable = !file.locationId || !envLocation || file.locationId === envLocation;
  const contactId = envContact ?? (fileUsable ? file.contactId : undefined);
  const conversationId = envConversation ?? (fileUsable ? file.conversationId : undefined);
  const locationId = envLocation ?? file.locationId;

  if (!contactId || !conversationId || !locationId) return null;
  return { contactId, conversationId, locationId };
}

export async function writeEvalState(state: EvalState): Promise<void> {
  await mkdir(path.dirname(EVAL_STATE_PATH), { recursive: true });
  await writeFile(EVAL_STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}
