import { execFileSync } from "node:child_process";
import type { GitInfo } from "./types";

export function getGitInfo(cwd?: string): GitInfo {
  const opts: { encoding: BufferEncoding; stdio: ["ignore", "pipe", "ignore"]; cwd?: string } = {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  };
  if (cwd) opts.cwd = cwd;

  let commit: string | null = null;
  let branch: string | null = null;
  let dirty: boolean | null = null;

  try {
    commit = execFileSync("git", ["rev-parse", "HEAD"], opts).trim();
  } catch {
    commit = null;
  }

  try {
    branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], opts).trim();
  } catch {
    branch = null;
  }

  try {
    const porcelain = execFileSync("git", ["status", "--porcelain"], opts);
    dirty = porcelain.trim().length > 0;
  } catch {
    dirty = null;
  }

  return { commit, branch, dirty };
}