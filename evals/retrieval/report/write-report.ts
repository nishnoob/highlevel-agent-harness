import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { EvalRunResults } from "./types";
import { writeResultsJson } from "./json";
import { renderHtml } from "./html";
import { renderMarkdown } from "./markdown";

const moduleDir = dirname(fileURLToPath(import.meta.url));

function defaultResultsBase(): string {
  return resolve(moduleDir, "../../results");
}

function formatRunDirName(timestamp: string, gitCommit: string | null): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const shortSha = gitCommit ? gitCommit.slice(0, 7) : "nogit";
  return `${stamp}-${shortSha}`;
}

export type WriteRunArtifactsInput = {
  baseDir?: string;
  results: EvalRunResults;
};

export type WriteRunArtifactsOutput = {
  dir: string;
  jsonPath: string;
  mdPath: string;
  htmlPath: string;
};

export function writeRunArtifacts(input: WriteRunArtifactsInput): WriteRunArtifactsOutput {
  const baseDir = input.baseDir ?? defaultResultsBase();
  const dirName = formatRunDirName(
    input.results.metadata.timestamp,
    input.results.metadata.git.commit,
  );
  const dir = join(baseDir, dirName);
  mkdirSync(dir, { recursive: true });

  const jsonPath = writeResultsJson(dir, input.results);
  const mdPath = join(dir, "report.md");
  writeFileSync(mdPath, `${renderMarkdown(input.results)}\n`, "utf8");
  const htmlPath = join(dir, "report.html");
  writeFileSync(htmlPath, renderHtml(input.results), "utf8");

  return { dir, jsonPath, mdPath, htmlPath };
}
