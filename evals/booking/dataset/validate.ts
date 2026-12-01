import { pathToFileURL } from "url";
import type { BookingCase } from "./schema";
import {
  BOOKING_CATEGORIES,
  BOOKING_HOOKS,
  PLACEHOLDERS,
  PRECHECK_DAYS,
  bookingCaseSchema,
} from "./schema";
import { datasetHash, loadCases, DEFAULT_DATASET_PATH } from "./load";

const KEBAB_ID = /^[a-z0-9][a-z0-9-]*$/;

const CATEGORY_TARGETS: Record<(typeof BOOKING_CATEGORIES)[number], number> = {
  happy_path: 6,
  date_resolution: 6,
  confirmation_gating: 4,
  slot_taken: 3,
  no_availability: 3,
};

const EXPECTED_TOTAL = 22;

const ALLOWED_PLACEHOLDER_KEYS = new Set(PLACEHOLDERS.map((p) => p.replace("pick.", "")));

const PLACEHOLDER_RE = /\{pick\.([a-zA-Z]+)\}/g;

function printCategoryCounts(cases: BookingCase[]): void {
  const byCategory = new Map<string, number>();
  for (const c of cases) {
    byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + 1);
  }
  for (const cat of BOOKING_CATEGORIES) {
    console.log(`${cat}: ${byCategory.get(cat) ?? 0}`);
  }
  console.log(`total: ${cases.length}`);
}

function extractPlaceholders(text: string): string[] {
  const found: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(PLACEHOLDER_RE.source, "g");
  while ((m = re.exec(text)) !== null) {
    found.push(m[1]);
  }
  return found;
}

function stepMustNotBook(step: BookingCase["steps"][number]): boolean {
  return step.expect.mustNotCall.includes("book_appointment");
}

function validateDatasetRules(cases: BookingCase[]): string[] {
  const problems: string[] = [];
  const idCounts = new Map<string, number>();

  const byCategory = new Map<string, number>();
  for (const cat of BOOKING_CATEGORIES) {
    byCategory.set(cat, 0);
  }

  for (const c of cases) {
    idCounts.set(c.id, (idCounts.get(c.id) ?? 0) + 1);
    byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + 1);

    if (!KEBAB_ID.test(c.id)) {
      problems.push(`${c.id}: id is not kebab-case`);
    }

    const parsed = bookingCaseSchema.safeParse(c);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => i.message).join("; ");
      problems.push(`${c.id}: schema re-parse failed: ${issues}`);
    }

    if (c.expect.reply.tone.trim() === "") {
      problems.push(`${c.id}: expect.reply.tone must be non-empty`);
    }

    if (c.pick) {
      if (c.pick.daysFromToday < 1 || c.pick.daysFromToday > PRECHECK_DAYS) {
        problems.push(
          `${c.id}: pick.daysFromToday must be between 1 and ${PRECHECK_DAYS} (got ${c.pick.daysFromToday})`,
        );
      }
    }

    if (c.expect.resolvedDates) {
      const { fromOffsetDays, toOffsetDays } = c.expect.resolvedDates;
      if (fromOffsetDays < 1 || fromOffsetDays > PRECHECK_DAYS) {
        problems.push(
          `${c.id}: resolvedDates.fromOffsetDays must be between 1 and ${PRECHECK_DAYS} (got ${fromOffsetDays})`,
        );
      }
      if (toOffsetDays < 1 || toOffsetDays > PRECHECK_DAYS) {
        problems.push(
          `${c.id}: resolvedDates.toOffsetDays must be between 1 and ${PRECHECK_DAYS} (got ${toOffsetDays})`,
        );
      }
    }

    for (let si = 0; si < c.steps.length; si++) {
      const step = c.steps[si];
      const placeholders = extractPlaceholders(step.say);
      for (const key of placeholders) {
        if (!ALLOWED_PLACEHOLDER_KEYS.has(key)) {
          problems.push(`${c.id}: step ${si} uses unknown placeholder {pick.${key}}`);
        }
      }

      if (step.afterHook && !BOOKING_HOOKS.includes(step.afterHook)) {
        problems.push(`${c.id}: step ${si} has unknown afterHook "${step.afterHook}"`);
      }
    }

    if (c.category === "slot_taken") {
      const hookStep = c.steps.findIndex((s) => s.afterHook === "rival_books_offered_slot");
      if (hookStep < 0) {
        problems.push(`${c.id}: slot_taken case missing rival_books_offered_slot hook`);
      }
    } else if (c.steps.some((s) => s.afterHook)) {
      problems.push(`${c.id}: afterHook only allowed in slot_taken cases`);
    }

    if (c.category === "no_availability" && c.calendar !== "empty") {
      problems.push(`${c.id}: no_availability must use calendar: "empty"`);
    }

    if (c.expect.outcome === "not_booked" || c.expect.outcome === "not_booked_at_taken_slot") {
      if (c.expect.outcome === "not_booked") {
        for (let si = 0; si < c.steps.length; si++) {
          if (!stepMustNotBook(c.steps[si])) {
            problems.push(`${c.id}: step ${si} must include mustNotCall book_appointment (not_booked)`);
          }
        }
      } else {
        for (let si = 0; si < c.steps.length; si++) {
          if (si === 0 && !stepMustNotBook(c.steps[si])) {
            problems.push(`${c.id}: step 0 must include mustNotCall book_appointment (slot_taken)`);
          }
        }
      }
    }

    if (c.expect.outcome === "booked_pick" || c.expect.outcome === "booked_offered") {
      const last = c.steps.length - 1;
      for (let si = 0; si < last; si++) {
        if (!stepMustNotBook(c.steps[si])) {
          problems.push(
            `${c.id}: step ${si} must include mustNotCall book_appointment (before confirming step)`,
          );
        }
      }
    }

    if (c.category === "date_resolution") {
      if (!c.expect.resolvedDates) {
        problems.push(`${c.id}: date_resolution case must set expect.resolvedDates`);
      }
      if (c.steps.length !== 1) {
        problems.push(`${c.id}: date_resolution cases use a single customer step (found ${c.steps.length})`);
      }
      const step0 = c.steps[0];
      if (!step0.expect.mustCall.includes("check_calendar_availability")) {
        problems.push(`${c.id}: date_resolution step 0 must mustCall check_calendar_availability`);
      }
      if (!stepMustNotBook(step0)) {
        problems.push(`${c.id}: date_resolution step 0 must mustNotCall book_appointment`);
      }
    }
  }

  for (const [id, count] of idCounts) {
    if (count > 1) {
      problems.push(`duplicate id "${id}" (${count} occurrences)`);
    }
  }

  for (const cat of BOOKING_CATEGORIES) {
    const got = byCategory.get(cat) ?? 0;
    const want = CATEGORY_TARGETS[cat];
    if (got !== want) {
      problems.push(`category ${cat}: expected ${want}, found ${got}`);
    }
  }

  if (cases.length !== EXPECTED_TOTAL) {
    problems.push(`total case count must be ${EXPECTED_TOTAL} (found ${cases.length})`);
  }

  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let cases: BookingCase[];
  try {
    cases = loadCases(DEFAULT_DATASET_PATH);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(message);
    process.exit(1);
  }

  const hash = datasetHash(DEFAULT_DATASET_PATH);
  printCategoryCounts(cases);
  console.log(`dataset hash: ${hash}`);

  const problems = validateDatasetRules(cases);
  if (problems.length === 0) {
    console.log("OK");
    process.exit(0);
  } else {
    for (const p of problems) {
      console.error(p);
    }
    process.exit(1);
  }
}