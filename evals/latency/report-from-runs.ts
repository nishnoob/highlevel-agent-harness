import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { buildCrossSuiteLatencyResults } from "./report/build";
import { extractSuiteLatency } from "./report/extract";
import { writeLatencyArtifacts } from "./report/write-report";
import { LATENCY_SUITE_IDS, type LatencySuiteId } from "./report/types";

const RESULTS = resolve("evals/results");

const SUITE_DIRS: Record<LatencySuiteId, string> = {
  retrieval: RESULTS,
  "no-tool": join(RESULTS, "no-tool"),
  handover: join(RESULTS, "handover"),
  booking: join(RESULTS, "booking"),
};

const USAGE = `Usage: npm run eval:latency:report -- [options]

Build a cross-suite latency report from existing suite results.json files.

  --retrieval <run-dir>   retrieval run directory name
  --no-tool <run-dir>     no-tool run directory name
  --handover <run-dir>    handover run directory name
  --booking <run-dir>     booking run directory name
  --latest                use the newest run dir for every suite that has results
  --help

At least one suite must be specified (explicit and/or --latest).`;

function newestRunDir(suite: LatencySuiteId): string | null {
  const base = SUITE_DIRS[suite];
  if (!existsSync(base)) return null;
  const dirs = readdirSync(base)
    .filter((name) => {
      if (name === "latest" || name.startsWith(".")) return false;
      const full = join(base, name);
      return statSync(full).isDirectory() && existsSync(join(full, "results.json"));
    })
    .sort();
  return dirs.length > 0 ? dirs[dirs.length - 1]! : null;
}

function loadSuite(suite: LatencySuiteId, runId: string) {
  const base = SUITE_DIRS[suite];
  const sourcePath = join(base, runId, "results.json");
  if (!existsSync(sourcePath)) {
    throw new Error(`Not found: ${sourcePath}`);
  }
  const raw = JSON.parse(readFileSync(sourcePath, "utf8")) as Parameters<typeof extractSuiteLatency>[0]["raw"];
  const section = extractSuiteLatency({ suite, runId, sourcePath, raw });
  return {
    section,
    source: { suite, runId, path: sourcePath },
  };
}

function main(): number {
  const { values } = parseArgs({
    options: {
      retrieval: { type: "string" },
      "no-tool": { type: "string" },
      handover: { type: "string" },
      booking: { type: "string" },
      latest: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    allowPositionals: true,
  });

  if (values.help) {
    console.log(USAGE);
    return 0;
  }

  const selected: Partial<Record<LatencySuiteId, string>> = {};
  for (const suite of LATENCY_SUITE_IDS) {
    const flag = suite === "no-tool" ? values["no-tool"] : values[suite];
    if (typeof flag === "string" && flag.trim()) {
      if (flag.includes("/")) throw new Error(`${suite} run dir must not contain /`);
      selected[suite] = flag.trim();
    } else if (values.latest) {
      const newest = newestRunDir(suite);
      if (newest) selected[suite] = newest;
    }
  }

  const suites = LATENCY_SUITE_IDS.filter((s) => selected[s]);
  if (suites.length === 0) {
    console.error(USAGE);
    return 1;
  }

  const sections = [];
  const sources = [];
  for (const suite of suites) {
    const runId = selected[suite]!;
    const loaded = loadSuite(suite, runId);
    sections.push(loaded.section);
    sources.push(loaded.source);
    console.log(`loaded ${suite}: ${runId}`);
  }

  const results = buildCrossSuiteLatencyResults({ suites: sections, sources });
  const { dir } = writeLatencyArtifacts({ results });
  console.log(`latency report: ${dir}/report.html`);
  console.log(`latency json:   ${dir}/results.json`);
  console.log(`promote with:   npm run eval:promote -- latency ${results.metadata.runId}`);
  return 0;
}

try {
  process.exit(main());
} catch (err) {
  console.error(err);
  process.exit(1);
}