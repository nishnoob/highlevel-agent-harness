import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { getAllToolSettings, getSkillByIdFromDb, upsertToolSettings } from "@/lib/db/skills";

import { EVAL_STATE_PATH } from "../../retrieval/runner/state";

export const CALENDAR_SETTINGS_KEY = "calendar";
export const BOOKING_SKILL_ID = "appointment_booking";
const CHECK_TOOL = "check_calendar_availability";
const BOOK_TOOL = "book_appointment";

const DEFAULT_SEARCH_HORIZON_DAYS = 14;

type EvalStateOnDisk = {
  contactId?: string;
  conversationId?: string;
  locationId?: string;
  bookingSavedMainCalendarId?: string;
};

let swappedFromMainId: string | null = null;

async function readStateOnDisk(): Promise<EvalStateOnDisk> {
  try {
    const parsed: unknown = JSON.parse(await readFile(EVAL_STATE_PATH, "utf8"));
    if (typeof parsed !== "object" || parsed === null) return {};
    return parsed as EvalStateOnDisk;
  } catch {
    return {};
  }
}

async function writeStateOnDisk(patch: Partial<EvalStateOnDisk>): Promise<void> {
  const current = await readStateOnDisk();
  const next = { ...current, ...patch };
  await writeFile(EVAL_STATE_PATH, `${JSON.stringify(next, null, 2)}\n`, "utf8");
}

function mergeCalendarSettings(raw: Record<string, unknown>): { calendarId: string; searchHorizonDays: number } {
  const calendarId = typeof raw.calendarId === "string" ? raw.calendarId : "";
  const searchHorizonDays =
    typeof raw.searchHorizonDays === "number" && Number.isInteger(raw.searchHorizonDays)
      ? raw.searchHorizonDays
      : DEFAULT_SEARCH_HORIZON_DAYS;
  return { calendarId, searchHorizonDays };
}

export async function readMainCalendarId(): Promise<string> {
  const all = await getAllToolSettings();
  const { calendarId } = mergeCalendarSettings(all[CALENDAR_SETTINGS_KEY] ?? {});
  return calendarId.trim();
}

async function upsertCalendarId(calendarId: string): Promise<void> {
  const all = await getAllToolSettings();
  const merged = mergeCalendarSettings(all[CALENDAR_SETTINGS_KEY] ?? {});
  await upsertToolSettings(CALENDAR_SETTINGS_KEY, {
    ...merged,
    calendarId,
  });
}

/** Restore main calendar if a prior run crashed after swapping (reads `evals/.eval-state.json`). */
export async function repairCalendarIfNeeded(): Promise<{ repaired: boolean; detail: string }> {
  const disk = await readStateOnDisk();
  const saved = disk.bookingSavedMainCalendarId?.trim();
  if (!saved) return { repaired: false, detail: "no stale calendar swap in eval state" };

  const current = await readMainCalendarId();
  if (current === saved) {
    await writeStateOnDisk({ bookingSavedMainCalendarId: undefined });
    return { repaired: false, detail: "main calendar already restored; cleared stale state flag" };
  }

  await upsertCalendarId(saved);
  await writeStateOnDisk({ bookingSavedMainCalendarId: undefined });
  swappedFromMainId = null;
  return { repaired: true, detail: `restored main calendarId from ${current || "(empty)"} to ${saved}` };
}

/**
 * Temporarily points tool_settings['calendar'] at another calendar (e.g. the empty sandbox calendar).
 * Persists the original id in `evals/.eval-state.json` for crash recovery.
 */
export async function swapCalendar(toCalendarId: string): Promise<string> {
  const mainId = await readMainCalendarId();
  if (!swappedFromMainId) {
    swappedFromMainId = mainId;
    if (mainId) {
      await writeStateOnDisk({ bookingSavedMainCalendarId: mainId });
    }
  }
  await upsertCalendarId(toCalendarId);
  return toCalendarId;
}

export async function restoreCalendar(): Promise<void> {
  const disk = await readStateOnDisk();
  const saved = swappedFromMainId ?? disk.bookingSavedMainCalendarId?.trim() ?? null;
  if (saved) {
    await upsertCalendarId(saved);
  }
  swappedFromMainId = null;
  await writeStateOnDisk({ bookingSavedMainCalendarId: undefined });
}

export async function readBookingSkillStatus(): Promise<{
  enabled: boolean;
  hasCheckTool: boolean;
  hasBookTool: boolean;
  instructionsSha256: string | null;
}> {
  const skill = await getSkillByIdFromDb(BOOKING_SKILL_ID);
  if (!skill) {
    return { enabled: false, hasCheckTool: false, hasBookTool: false, instructionsSha256: null };
  }
  const instructionsSha256 = createHash("sha256").update(skill.instructions, "utf8").digest("hex");
  return {
    enabled: skill.enabled,
    hasCheckTool: skill.tools.includes(CHECK_TOOL),
    hasBookTool: skill.tools.includes(BOOK_TOOL),
    instructionsSha256,
  };
}