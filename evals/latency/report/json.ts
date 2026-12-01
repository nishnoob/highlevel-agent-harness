import type { LatencyRunResults } from "./types";

export function renderJson(results: LatencyRunResults): string {
  return JSON.stringify(results, null, 2);
}