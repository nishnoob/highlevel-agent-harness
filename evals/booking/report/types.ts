import type { getGitInfo } from "../../retrieval/report/git-info";
import type { BookingCategory } from "../dataset/schema";
import type { BookingCaseResult } from "../types";
import type { CriterionBreakdown, InvariantSummary, JudgeCoverage } from "./aggregate";

export type { CriterionBreakdown, InvariantSummary, JudgeCoverage };

export type GitInfoSnapshot = ReturnType<typeof getGitInfo>;

export type BookingRunMetadata = {
  runId: string;
  timestamp: string;
  git: GitInfoSnapshot;
  dataset: {
    path: string;
    sha256: string;
    caseCount: number;
    categoryCounts: Record<BookingCategory, number>;
  };
  evaluatorVersion: string;
  judge: { model: string | null; enabled: boolean };
  booking: {
    calendars: { mainCalendarId: string; emptyCalendarId: string };
    timezone: string;
    contact: { id: string; name: string; email: string };
    skill: { enabled: boolean; instructionsSha256: string | null };
    systemPromptSha256: string | null;
    temperature: number;
  };
  providers: { provider: string; model: string }[];
  server: { mode: string; note: string };
  cli: { argv: string[] };
};

export type Rate = number | null;

export type BookingProviderAggregate = {
  provider: string;
  model: string;
  totals: { cases: number; scored: number; passed: number; infraErrors: number };
  rates: {
    outcome: Rate;
    toolOrder: Rate;
    stepTools: Rate;
    dateResolution: Rate;
    statusSeen: Rate;
    grounding: Rate;
    judge: Rate;
  };
  judge: { gradable: number; judged: number; unavailable: number };
  latency: { p50: number | null; p95: number | null };
  byCategory: Partial<Record<BookingCategory, { total: number; passed: number; infraErrors: number }>>;
  invariants: Record<string, number>;
};

export type BookingFailure = {
  caseId: string;
  provider: string;
  model: string;
  category: BookingCategory;
  score: string;
  reason: string;
  stepExcerpt: {
    stepIndex: number;
    customerMessage: string;
    responseText: string | null;
    toolCalls: { name: string; status: string | null }[];
  };
  traceIds: {
    langfuseTraceIds: string[];
    agentRunIds: string[];
    messageIds: string[];
  };
};

export type BookingCategoryBreakdown = {
  category: BookingCategory;
  total: number;
  passed: number;
  infraErrors: number;
  byProvider: Record<string, { passed: number; total: number; infraErrors: number }>;
};

export type BookingRunResults = {
  schemaVersion: 1;
  metadata: BookingRunMetadata;
  providers: BookingProviderAggregate[];
  cases: BookingCaseResult[];
  failures: BookingFailure[];
  invariants: InvariantSummary;
  categoryBreakdown: BookingCategoryBreakdown[];
  judgeCoverage: JudgeCoverage;
  criterionBreakdown: CriterionBreakdown;
  judgeCalibrationVerified?: boolean;
};