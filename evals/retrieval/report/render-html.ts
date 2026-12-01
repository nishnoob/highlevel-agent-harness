import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { renderHtml } from "./html";
import type { EvalRunResults } from "./types";

/** Usage: npm run eval:retrieval:html [-- path/to/results.json]  (default: evals/results/latest/results.json) */
const moduleDir = dirname(fileURLToPath(import.meta.url));
const input = resolve(process.argv[2] ?? join(moduleDir, "../../results/latest/results.json"));
const results = JSON.parse(readFileSync(input, "utf8")) as EvalRunResults;
const out = join(dirname(input), "report.html");
writeFileSync(out, renderHtml(results), "utf8");
console.log(`html report: ${out}`);
