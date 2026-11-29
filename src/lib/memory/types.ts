import type { ModelMessage } from "ai";

export const WINDOW_LIMIT = 50;

export type WindowMessage = {
  id: string;
  role: "user" | "agent";
  body: string;
  dateAdded: string;
  parts?: ModelMessage[] | null;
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