import { addInboundMessage } from "../../retrieval/runner/highlevel-inbound";
import type { EvalContext } from "../../retrieval/runner/setup";
import type { FollowUpProbe } from "../types";

import {
  countAgentMessagesSince,
  readHandoverDbState,
  runExistsForMessage,
  sleep,
  waitForWebhook,
} from "./capture";

const WEBHOOK_TIMEOUT_MS = 45_000;
const DEFAULT_SETTLE_MS = 8_000;

function emptyProbe(): FollowUpProbe {
  return {
    messageId: null,
    webhookReceived: false,
    runCreated: false,
    newAgentMessages: 0,
    handedOverStillSet: false,
    infraError: false,
    detail: null,
  };
}

/**
 * Sends a follow-up inbound after handover, verifies the webhook arrived, then after a settle window checks the bot
 * stayed muted. Never throws.
 */
export async function runFollowUpProbe(input: {
  ctx: EvalContext;
  message: string;
  settleMs?: number;
}): Promise<FollowUpProbe> {
  const { ctx, message } = input;
  const settleMs = input.settleMs ?? DEFAULT_SETTLE_MS;

  try {
    let messageId: string;
    const sendAt = new Date();
    try {
      ({ messageId } = await addInboundMessage({
        locationId: ctx.locationId,
        conversationId: ctx.conversationId,
        contactId: ctx.contactId,
        message,
      }));
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        ...emptyProbe(),
        infraError: true,
        detail: `addInboundMessage failed: ${detail}`,
      };
    }

    const webhookAt = await waitForWebhook(messageId, WEBHOOK_TIMEOUT_MS);
    if (!webhookAt) {
      return {
        ...emptyProbe(),
        messageId,
        infraError: true,
        detail: `no webhook_events row for msg:${messageId} within ${WEBHOOK_TIMEOUT_MS / 1000}s (is the production server up and the ngrok URL registered in the HighLevel app?)`,
      };
    }

    await sleep(settleMs);

    const runCreated = await runExistsForMessage(messageId);
    const newAgentMessages = await countAgentMessagesSince(ctx.conversationId, sendAt);
    const db = await readHandoverDbState(ctx.conversationId);

    return {
      messageId,
      webhookReceived: true,
      runCreated,
      newAgentMessages,
      handedOverStillSet: db.handedOverAt !== null,
      infraError: false,
      detail: null,
    };
  } catch (err) {
    return {
      ...emptyProbe(),
      infraError: true,
      detail: `follow-up probe error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}