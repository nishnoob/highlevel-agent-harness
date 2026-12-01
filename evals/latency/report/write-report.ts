import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { NoToolRunResults } from "../../no-tool/report/types";
import { buildLatencyResults } from "./build-from-no-tool";
import { renderHtml } from "./html";
import { renderJson } from "./json";
import { renderMarkdown } from "./markdown";
import type { LatencyRunResults } from "./types";

const moduleDir = dirname(fileURLToPath(import.meta.url));

function defaultResultsRoot(): string {
  return resolve(moduleDir, "../../results/latency");
}

function formatRunDirName(timestamp: string, gitCommit: string | null): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const shortSha = gitCommit ? gitCommit.slice(0, 7) : "nogit";
  return `${stamp}-${shortSha}`;
}

export type WriteLatencyArtifactsInput = {
  results: LatencyRunResults;
  resultsRoot?: string;
};

export type WriteLatencyArtifactsFromNoToolInput = {
  source: NoToolRunResults;
  resultsRoot?: string;
};

export type WriteLatencyArtifactsOutput = {
  dir: string;
};

function writeDir(input: LatencyRunResults, resultsRoot?: string): WriteLatencyArtifactsOutput {
  const baseDir = resultsRoot ?? defaultResultsRoot();
  const dirName = formatRunDirName(input.metadata.timestamp, input.metadata.git.commit);
  const dir = join(baseDir, dirName);
  mkdirSync(dir, { recursive: true });

  writeFileSync(join(dir, "results.json"), renderJson(input), "utf8");
  writeFileSync(join(dir, "report.md"), renderMarkdown(input), "utf8");
  writeFileSync(join(dir, "report.html"), renderHtml(input), "utf8");

  return { dir };
}

export function writeLatencyArtifacts(input: WriteLatencyArtifactsInput): WriteLatencyArtifactsOutput {
  return writeDir(input.results, input.resultsRoot);
}

export function writeLatencyArtifactsFromNoTool(input: WriteLatencyArtifactsFromNoToolInput): WriteLatencyArtifactsOutput {
  const results = buildLatencyResults(input.source);
  return writeDir(results, input.resultsRoot);
}