import { getContact } from "@/lib/crm/contacts";
import { findConversationId } from "@/lib/highlevel";

import {
  HighLevelHttpError,
  highLevelJson,
  resolveToken,
  snippet,
  type HighLevelJson,
} from "./http";
import { readEvalState, writeEvalState, type EvalState } from "./state";

export const EVAL_CONTACT = {
  firstName: "Retrieval",
  lastName: "Eval",
  email: "retrieval-eval@example.com",
  phone: "+15555550123",
  tag: "retrieval-eval",
} as const;

export const EVAL_CONTACT_NAME = `${EVAL_CONTACT.firstName} ${EVAL_CONTACT.lastName}`;

const CONTACTS_API_VERSION = "2021-07-28";
const CONVERSATIONS_API_VERSION = "2021-04-15";

export type EvalContext = EvalState;

export function requireLocationId(): string {
  const id = process.env.HIGHLEVEL_LOCATION_ID?.trim();
  if (!id) throw new Error("HIGHLEVEL_LOCATION_ID is not set in .env.local");
  return id;
}

function stringField(o: unknown, key: string): string | null {
  if (typeof o !== "object" || o === null) return null;
  const v = (o as Record<string, unknown>)[key];
  return typeof v === "string" && v ? v : null;
}

function idFromContactResponse(json: HighLevelJson): string | null {
  return stringField(json.contact, "id") ?? stringField(json, "id");
}

function idFromConversationResponse(json: HighLevelJson): string | null {
  return stringField(json.conversation, "id") ?? stringField(json, "conversationId") ?? stringField(json, "id");
}

/** `POST /contacts/upsert` is idempotent per email, so it doubles as find-or-create. */
async function upsertEvalContact(locationId: string): Promise<string> {
  const step = "contacts.upsert";
  const token = await resolveToken(locationId, step);
  const { json } = await highLevelJson({
    step,
    method: "POST",
    path: "/contacts/upsert",
    version: CONTACTS_API_VERSION,
    token,
    body: {
      locationId,
      firstName: EVAL_CONTACT.firstName,
      lastName: EVAL_CONTACT.lastName,
      email: EVAL_CONTACT.email,
      phone: EVAL_CONTACT.phone,
      tags: [EVAL_CONTACT.tag],
    },
    hint: (status) =>
      status === 401 || status === 403 ? "token likely lacks scope contacts.write; reinstall the app with it" : null,
  });
  const id = idFromContactResponse(json);
  if (!id) {
    throw new HighLevelHttpError({ step, status: 200, bodySnippet: `no contact id in response: ${snippet(JSON.stringify(json))}` });
  }
  return id;
}

async function createConversation(locationId: string, contactId: string): Promise<string> {
  const step = "conversations.create";
  const token = await resolveToken(locationId, step);
  try {
    const { json } = await highLevelJson({
      step,
      method: "POST",
      path: "/conversations/",
      version: CONVERSATIONS_API_VERSION,
      token,
      body: { locationId, contactId },
      hint: (status) =>
        status === 401 || status === 403
          ? "token likely lacks scope conversations.write; reinstall the app with it"
          : null,
    });
    const id = idFromConversationResponse(json);
    if (!id) {
      throw new HighLevelHttpError({ step, status: 200, bodySnippet: `no conversation id in response: ${snippet(JSON.stringify(json))}` });
    }
    return id;
  } catch (err) {
    // HighLevel answers 400 "Conversation already exists" and includes the existing id in the body.
    if (err instanceof HighLevelHttpError && err.status === 400) {
      const match = /"conversationId"\s*:\s*"([^"]+)"/.exec(err.bodySnippet);
      if (match?.[1]) return match[1];
    }
    throw err;
  }
}

async function findOrCreateConversation(locationId: string, contactId: string): Promise<string> {
  const found = await findConversationId(locationId, contactId);
  if ("error" in found) {
    const message = found.error ?? "unknown error";
    const status = Number(/HTTP (\d+)/.exec(message)?.[1] ?? 0);
    throw new HighLevelHttpError({ step: "conversations.search", status, bodySnippet: snippet(message) });
  }
  return found.conversationId ?? createConversation(locationId, contactId);
}

/**
 * Ensures the single persistent sandbox contact + Live_Chat conversation exist in HighLevel and are persisted in
 * `evals/.eval-state.json`. Env overrides (`EVAL_HIGHLEVEL_CONTACT_ID` + `EVAL_HIGHLEVEL_CONVERSATION_ID`) are trusted as-is.
 */
export async function ensureEvalContactAndConversation(): Promise<EvalContext> {
  const locationId = requireLocationId();
  const existing = await readEvalState();

  const overridden =
    Boolean(process.env.EVAL_HIGHLEVEL_CONTACT_ID?.trim()) && Boolean(process.env.EVAL_HIGHLEVEL_CONVERSATION_ID?.trim());
  if (existing && overridden) return existing;

  if (existing) {
    const contact = await getContact(locationId, existing.contactId);
    if (!("error" in contact)) return existing;
  }

  const contactId = await upsertEvalContact(locationId);
  const conversationId = await findOrCreateConversation(locationId, contactId);
  const state: EvalContext = { contactId, conversationId, locationId };
  await writeEvalState(state);
  return state;
}

/** `--setup` helper: ensures the sandbox contact/conversation and prints their ids. */
export async function printEvalSetup(): Promise<EvalContext> {
  const ctx = await ensureEvalContactAndConversation();
  console.log("Retrieval-eval sandbox ready:");
  console.log(`  locationId:     ${ctx.locationId}`);
  console.log(`  contactId:      ${ctx.contactId}`);
  console.log(`  conversationId: ${ctx.conversationId}`);
  console.log("  (persisted in evals/.eval-state.json)");
  return ctx;
}
