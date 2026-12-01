import type { HandoverRunResults } from "./types";

/** Stable, pretty-printed JSON for artifacts and diffs. */
export function renderJson(results: HandoverRunResults): string {
  return `${JSON.stringify(results, null, 2)}\n`;
}