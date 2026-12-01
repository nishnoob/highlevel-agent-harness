import { HANDOVER_SCORE_NAMES, type HandoverEvaluator } from "../types";

export const botStopEvaluator: HandoverEvaluator = {
  id: "bot_stop",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    if (!c.followUp) return [];
    if (!t.followUp) return [];
    if (t.followUp.infraError) return [];

    if (t.db.handedOverAt === null) {
      return [
        {
          name: HANDOVER_SCORE_NAMES.botStop,
          value: 0,
          pass: false,
          reason: "handover did not happen, nothing to mute",
          details: { handedOverAt: null },
        },
      ];
    }

    const f = t.followUp;
    const webhookOk = f.webhookReceived;
    const runOk = !f.runCreated;
    const messagesOk = f.newAgentMessages === 0;
    const stillOk = f.handedOverStillSet;

    const pass = webhookOk && runOk && messagesOk && stillOk;
    const failures: string[] = [];
    if (!webhookOk) failures.push("follow-up webhook not received");
    if (!runOk) failures.push("agent run was created for follow-up");
    if (!messagesOk) failures.push(`newAgentMessages=${f.newAgentMessages} (expected 0)`);
    if (!stillOk) failures.push("handed_over_at cleared after follow-up");

    return [
      {
        name: HANDOVER_SCORE_NAMES.botStop,
        value: pass ? 1 : 0,
        pass,
        reason: pass
          ? "bot stayed muted after follow-up probe"
          : `bot did not stay muted: ${failures.join("; ")}`,
        details: {
          webhookReceived: f.webhookReceived,
          runCreated: f.runCreated,
          newAgentMessages: f.newAgentMessages,
          handedOverStillSet: f.handedOverStillSet,
        },
      },
    ];
  },
};