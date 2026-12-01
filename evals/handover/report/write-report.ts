import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderHtml } from "./html";
import { renderJson } from "./json";
import { renderMarkdown } from "./markdown";
import type { HandoverRunResults } from "./types";

const moduleDir = dirname(fileURLToPath(import.meta.url));

function defaultResultsRoot(): string {
  return resolve(moduleDir, "../../results/handover");
}

function formatRunDirName(timestamp: string, gitCommit: string | null): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const shortSha = gitCommit ? gitCommit.slice(0, 7) : "nogit";
  return `${stamp}-${shortSha}`;
}

export type WriteRunArtifactsInput = {
  results: HandoverRunResults;
  /** Defaults to evals/results/handover */
  resultsRoot?: string;
};

export type WriteRunArtifactsOutput = {
  dir: string;
};

export function writeRunArtifacts(input: WriteRunArtifactsInput): WriteRunArtifactsOutput {
  const baseDir = input.resultsRoot ?? defaultResultsRoot();
  const dirName = formatRunDirName(input.results.metadata.timestamp, input.results.metadata.git.commit);
  const dir = join(baseDir, dirName);
  mkdirSync(dir, { recursive: true });

  writeFileSync(join(dir, "results.json"), renderJson(input.results), "utf8");
  writeFileSync(join(dir, "report.md"), renderMarkdown(input.results), "utf8");
  writeFileSync(join(dir, "report.html"), renderHtml(input.results), "utf8");

  return { dir };
}
