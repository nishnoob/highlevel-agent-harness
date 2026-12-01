import type { NoToolRunResults } from "./types";

export function renderJson(results: NoToolRunResults): string {
  return JSON.stringify(results, null, 2);
}