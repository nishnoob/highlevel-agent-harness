import { copyFileSync, existsSync, lstatSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

function refreshLatestSymlink(baseDir: string, targetDir: string): void {
  const latest = join(baseDir, "latest");
  try {
    if (existsSync(latest)) {
      const st = lstatSync(latest);
      if (st.isSymbolicLink() || st.isFile()) {
        rmSync(latest, { force: true });
      } else if (st.isDirectory()) {
        rmSync(latest, { recursive: true, force: true });
      }
    }
    symlinkSync(targetDir, latest);
  } catch {
    try {
      const mdSrc = join(targetDir, "report.md");
      const jsonSrc = join(targetDir, "results.json");
      const htmlSrc = join(targetDir, "report.html");
      mkdirSync(latest, { recursive: true });
      copyFileSync(mdSrc, join(latest, "report.md"));
      copyFileSync(jsonSrc, join(latest, "results.json"));
      copyFileSync(htmlSrc, join(latest, "report.html"));
    } catch {
      // best-effort
    }
  }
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

  refreshLatestSymlink(baseDir, dir);

  return { dir, jsonPath, mdPath, htmlPath };
}