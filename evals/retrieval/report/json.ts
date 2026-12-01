import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { EvalRunResults } from "./types";

export function writeResultsJson(dir: string, results: EvalRunResults): string {
  mkdirSync(dir, { recursive: true });
  const jsonPath = join(dir, "results.json");
  writeFileSync(jsonPath, `${JSON.stringify(results, null, 2)}\n`, "utf8");
  return jsonPath;
}