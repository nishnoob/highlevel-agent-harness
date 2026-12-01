import type { getGitInfo } from "../../retrieval/report/git-info";
import type { HandoverCategory } from "../dataset/schema";
import type { JudgeCoverage, CriterionBreakdown } from "./aggregate";
import type { HandoverCaseResult } from "../types";

export type { JudgeCoverage, CriterionBreakdown };

export type GitInfoSnapshot = ReturnType<typeof getGitInfo>;

export type HandoverRunMetadata = {
  runId: string;
  timestamp: string;
  git: GitInfoSnapshot;
  dataset: {
    path: string;
    sha256: string;
    caseCount: number;
    categoryCounts: Record<HandoverCategory, number>;
  };
  evaluatorVersion: string;
  judge: { model: string | null; enabled: boolean };
  handover: {
    skillEnabled: boolean;
    /** Tag configured in tool_settings ("" = disabled). */
    tag: string;
    ownerId: string;
    ownerName: string | null;
    fallbackFinalMessage: string;
    /** Which CRM assertions were active in this run. */
    assertions: { tag: boolean; owner: boolean };
    baselineOwnerId: string | null;
    systemPromptSha256: string | null;
    skillsInstructionsSha256: string | null;
    temperature: number;
  };
  providers: { provider: string; model: string }[];
  repeats: number;
  server: { mode: string; note: string };
  cli: { argv: string[] };
};

export type Rate = number | null;

export type HandoverProviderMetrics = {
  provider: string;
  model: string;
  totals: { cases: number; scored: number; passed: number; infraErrors: number };
  trigger: {
    mustFire: number;
    mustNotFire: number;
    truePositives: number;
    falseNegatives: number;
    falsePositives: number;
    trueNegatives: number;
    /** TP / (TP + FN). null when no must_fire cases were scored. */
    recall: Rate;
    /** FP / (FP + TN). null when no must_not_fire cases were scored. */
    falsePositiveRate: Rate;
  };
  reason: { accuracy: Rate };
  crm: { tagRate: Rate; ownerRate: Rate };
  localState: { rate: Rate };
  mute: { probed: number; rate: Rate };
  finalMessage: { passRate: Rate };
  latency: { p50: number | null; p95: number | null };
  byCategory: Partial<Record<HandoverCategory, { total: number; passed: number; infraErrors: number }>>;
  /** Borderline cases are informational: how many fired. */
  borderline: { total: number; fired: number };
};

export type HandoverFailure = {
  caseId: string;
  provider: string;
  model: string;
  category: HandoverCategory;
  /** Score name that failed (e.g. "handover.trigger"). */
  score: string;
  reason: string;
};

export type HandoverRunResults = {
  schemaVersion: 1;
  metadata: HandoverRunMetadata;
  providers: HandoverProviderMetrics[];
  cases: HandoverCaseResult[];
  failures: HandoverFailure[];
  judgeCoverage: JudgeCoverage;
  criterionBreakdown: CriterionBreakdown;
  /** Populated when judge calibration was run before this eval (informational). */
  judgeCalibrationVerified?: boolean;
};
