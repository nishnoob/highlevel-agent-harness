export const WINDOW_LIMIT = 50;

export type WindowMessage = {
  id: string;
  role: "user" | "agent";
  body: string;
  dateAdded: string;
};

export type TurnTrigger = {
  id: string;
  body: string;
  dateAdded: string;
};

export type TurnReply = {
  id: string;
  body: string;
};

export type NormalizedTokenUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

export type TraceTimings = {
  contextMs: number;
  promptMs: number;
  llmMs: number;
  ragMs: number;
  skillsMs: number;
  crmSendMs: number;
  totalMs: number;
};

export type AssembledPromptTrace = {
  systemPrompt: string;
  messages: Array<{ role: string; content: string }>;
};

export type RagTrace = {
  triggered: boolean;
  query?: string;
  chunks?: Array<{ title: string; score: number; slug?: string }>;
};

export type SkillInvocationTrace = {
  name: string;
  input: unknown;
  output?: unknown;
  error?: string;
  durationMs: number;
};

export type CrmCallTrace = {
  method: string;
  path: string;
  status: number;
  durationMs: number;
  payload?: unknown;
};