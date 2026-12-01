import { createHash } from "crypto";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { bookingCaseSchema, type BookingCase } from "./schema";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_DATASET_PATH = path.join(__dirname, "cases.jsonl");

export function loadCases(datasetPath: string = DEFAULT_DATASET_PATH): BookingCase[] {
  const raw = readFileSync(datasetPath, "utf8");
  const lines = raw.split(/\r?\n/);
  const cases: BookingCase[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") continue;
    const lineNum = i + 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`Line ${lineNum}: invalid JSON`);
    }
    const result = bookingCaseSchema.safeParse(parsed);
    if (!result.success) {
      const idHint =
        parsed && typeof parsed === "object" && "id" in parsed && typeof (parsed as { id: unknown }).id === "string"
          ? ` (id "${(parsed as { id: string }).id}")`
          : "";
      const issues = result.error.issues
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("; ");
      throw new Error(`Line ${lineNum}${idHint}: schema validation failed: ${issues}`);
    }
    if (seen.has(result.data.id)) {
      throw new Error(`Line ${lineNum}: duplicate id "${result.data.id}"`);
    }
    seen.add(result.data.id);
    cases.push(result.data);
  }

  return cases;
}

export function datasetHash(datasetPath: string = DEFAULT_DATASET_PATH): string {
  const raw = readFileSync(datasetPath);
  return createHash("sha256").update(raw).digest("hex");
}