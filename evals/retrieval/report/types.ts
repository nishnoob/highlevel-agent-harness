import type { ProviderComparison, ProviderMetrics } from "../../core/aggregate";
import type { CaseResult } from "../../core/types";
import type { CaseCategory } from "../dataset/schema";

export type GitInfo = {
  commit: string | null;
  branch: string | null;
  dirty: boolean | null;
};

export type RunMetadata = {
  runId: string;
  timestamp: string;
  git: GitInfo;
  dataset: {
    path: string;
    sha256: string;
    caseCount: number;
    categoryCounts: Record<CaseCategory, number>;
  };
  evaluatorVersion: string;
  judge: {
    model: string | null;
    enabled: boolean;
  };
  retrieval: {
    topK: number;
    ragThreshold: number | null;
    similarity: string | null;
    embeddingModel: string | null;
    chunkerVersion: string | null;
    kbSha256: string | null;
    kbDocuments: number | null;
    kbChunks: number | null;
    skillsInstructionsSha256: string | null;
    systemPromptSha256: string | null;
    temperature: number | null;
  };
  providers: { provider: string; model: string }[];
  repeats: number;
  server: {
    mode: string | null;
    note: string | null;
  };
  cli: {
    argv: string[];
  };
};

export type FailureTaxonomy =
  | "missed_retrieval"
  | "spurious_retrieval"
  | "vector_store_called_on_negative"
  | "wrong_document"
  | "low_rank_relevant_doc"
  | "below_threshold_miss"
  | "ungrounded_claim"
  | "failed_abstention"
  | "missing_expected_tool"
  | "missing_required_fact"
  | "infra_error"
  | "other";

export type FailureRecord = {
  caseId: string;
  provider: string;
  category: CaseCategory;
  evaluator: string;
  reason: string;
  taxonomy: FailureTaxonomy;
  query?: string;
  expectedDocs?: string[];
  retrievedDocs?: string[];
  responseExcerpt?: string;
};

export type EvalRunResults = {
  schemaVersion: 1;
  metadata: RunMetadata;
  providers: ProviderMetrics[];
  comparison: ProviderComparison;
  cases: CaseResult[];
  failures: FailureRecord[];
};