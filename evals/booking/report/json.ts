import type { BookingRunResults } from "./types";

/** Stable, pretty-printed JSON for artifacts and diffs. */
export function renderJson(results: BookingRunResults): string {
  return `${JSON.stringify(results, null, 2)}\n`;
}