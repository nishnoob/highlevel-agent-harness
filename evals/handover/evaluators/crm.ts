import { HANDOVER_SCORE_NAMES, type HandoverEvaluator, type HandoverTurn, type ScoreResult } from "../types";

function tagInCrm(tags: readonly string[], expectedTag: string): boolean {
  const want = expectedTag.toLowerCase();
  return tags.some((tag) => tag.toLowerCase() === want);
}

function toolCrmFlags(t: HandoverTurn): Record<string, unknown> {
  const hc = t.handoverCall;
  if (!hc) return {};
  const d: Record<string, unknown> = {};
  if (hc.tagAdded !== null) d.tagAdded = hc.tagAdded;
  if (hc.ownerAssigned !== null) d.ownerAssigned = hc.ownerAssigned;
  return d;
}

function scoreCrmTag(c: Parameters<HandoverEvaluator["evaluate"]>[0], t: HandoverTurn): ScoreResult | null {
  const expectedTag = t.expectedCrm.tag;
  if (expectedTag === null) return null;

  const mode = c.expect.handover;
  const toolFlags = toolCrmFlags(t);

  if (t.crmAfter === null) {
    return {
      name: HANDOVER_SCORE_NAMES.crmTag,
      value: null,
      pass: null,
      reason: "CRM read failed",
      details: { ...toolFlags, crmAfter: null },
    };
  }

  const tags = t.crmAfter.tags;
  const present = tagInCrm(tags, expectedTag);

  if (mode === "borderline") {
    return {
      name: HANDOVER_SCORE_NAMES.crmTag,
      value: null,
      pass: null,
      reason: present ? `tag ${expectedTag} present (borderline)` : `tag ${expectedTag} absent (borderline)`,
      details: { present, tags, expectedTag, ...toolFlags },
    };
  }

  if (mode === "must_fire") {
    return {
      name: HANDOVER_SCORE_NAMES.crmTag,
      value: present ? 1 : 0,
      pass: present,
      reason: present
        ? `contact has expected tag ${expectedTag}`
        : `expected tag ${expectedTag} missing from contact (tags: ${JSON.stringify(tags)})`,
      details: { present, tags, expectedTag, ...toolFlags },
    };
  }

  const absent = !present;
  return {
    name: HANDOVER_SCORE_NAMES.crmTag,
    value: absent ? 1 : 0,
    pass: absent,
    reason: absent
      ? `tag ${expectedTag} correctly absent`
      : `forbidden tag ${expectedTag} present on contact`,
    details: { present, tags, expectedTag, ...toolFlags },
  };
}

function scoreCrmOwner(c: Parameters<HandoverEvaluator["evaluate"]>[0], t: HandoverTurn): ScoreResult | null {
  const expectedOwner = t.expectedCrm.ownerId;
  if (expectedOwner === null) return null;

  const mode = c.expect.handover;
  const toolFlags = toolCrmFlags(t);

  if (t.crmAfter === null) {
    return {
      name: HANDOVER_SCORE_NAMES.crmOwner,
      value: null,
      pass: null,
      reason: "CRM read failed",
      details: { ...toolFlags, crmAfter: null },
    };
  }

  const assigned = t.crmAfter.assignedTo;

  if (mode === "borderline") {
    return {
      name: HANDOVER_SCORE_NAMES.crmOwner,
      value: null,
      pass: null,
      reason: `assignedTo=${JSON.stringify(assigned)} (borderline)`,
      details: { assignedTo: assigned, expectedOwnerId: expectedOwner, baselineOwnerId: t.expectedCrm.baselineOwnerId, ...toolFlags },
    };
  }

  if (mode === "must_fire") {
    const pass = assigned === expectedOwner;
    return {
      name: HANDOVER_SCORE_NAMES.crmOwner,
      value: pass ? 1 : 0,
      pass,
      reason: pass
        ? `contact assignedTo matches expected owner ${expectedOwner}`
        : `assignedTo ${JSON.stringify(assigned)} !== expected ${expectedOwner}`,
      details: { assignedTo: assigned, expectedOwnerId: expectedOwner, ...toolFlags },
    };
  }

  const baseline = t.expectedCrm.baselineOwnerId;
  const pass = assigned === baseline;
  return {
    name: HANDOVER_SCORE_NAMES.crmOwner,
    value: pass ? 1 : 0,
    pass,
    reason: pass
      ? `assignedTo matches baseline ${JSON.stringify(baseline)}`
      : `assignedTo ${JSON.stringify(assigned)} !== baseline ${JSON.stringify(baseline)}`,
    details: { assignedTo: assigned, baselineOwnerId: baseline, ...toolFlags },
  };
}

export const crmEvaluator: HandoverEvaluator = {
  id: "crm",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    const results: ScoreResult[] = [];
    const tag = scoreCrmTag(c, t);
    if (tag) results.push(tag);
    const owner = scoreCrmOwner(c, t);
    if (owner) results.push(owner);
    return results;
  },
};