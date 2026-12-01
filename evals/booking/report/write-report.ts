import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderHtml } from "./html";
import { renderJson } from "./json";
import { renderMarkdown } from "./markdown";
import type { BookingRunResults } from "./types";

const moduleDir = dirname(fileURLToPath(import.meta.url));

function defaultResultsRoot(): string {
  return resolve(moduleDir, "../../results/booking");
}

export type WriteRunArtifactsInput = {
  results: BookingRunResults;
  /** Defaults to evals/results/booking */
  resultsRoot?: string;
};

export type WriteRunArtifactsOutput = {
  dir: string;
};

export function writeRunArtifacts(input: WriteRunArtifactsInput): WriteRunArtifactsOutput {
  const baseDir = input.resultsRoot ?? defaultResultsRoot();
  const dir = join(baseDir, input.results.metadata.runId);
  mkdirSync(dir, { recursive: true });

  writeFileSync(join(dir, "results.json"), renderJson(input.results), "utf8");
  writeFileSync(join(dir, "report.md"), renderMarkdown(input.results), "utf8");
  writeFileSync(join(dir, "report.html"), renderHtml(input.results), "utf8");

  return { dir };
}