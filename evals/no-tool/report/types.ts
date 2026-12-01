import type { getGitInfo } from "../../retrieval/report/git-info";
import type { NoToolCategory } from "../dataset/schema";
import type { NoToolCaseResult } from "../types";

export type GitInfoSnapshot = ReturnType<typeof getGitInfo>;

export type NoToolRunMetadata = {
  runId: string;
  timestamp: string;
  git: GitInfoSnapshot;
  dataset: {
    path: string;
    sha256: string;
    caseCount: number;
    categoryCounts: Record<NoToolCategory, number>;
  };
  evaluatorVersion: string;
  providers: { provider: string; model: string }[];
  repeats: number;
  server: { mode: string; note: string };
  cli: { argv: string[] };
  systemPromptSha256: string | null;
  temperature: number;
};

export type NoToolProviderMetrics = {
  provider: string;
  model: string;
  totals: { cases: number; scored: number; passed: number; infraErrors: number };
  noTools: { passRate: number | null; n: number };
  reply: { passRate: number | null; n: number };
  latency: {
    n: number;
    p50: number | null;
    p95: number | null;
    mean: number | null;
    max: number | null;
  };
  byCategory: Record<NoToolCategory, { total: number; passed: number; infraErrors: number }>;
};

export type NoToolFailure = {
  caseId: string;
  provider: string;
  model: string;
  category: NoToolCategory;
  score: string;
  reason: string;
};

export type NoToolRunResults = {
  schemaVersion: 1;
  metadata: NoToolRunMetadata;
  providers: NoToolProviderMetrics[];
  cases: NoToolCaseResult[];
  failures: NoToolFailure[];
};