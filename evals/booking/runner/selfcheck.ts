import assert from "node:assert/strict";

import {
  addCalendarDays,
  formatDayLabel,
  formatTimeLabel,
  pickEarliestSlot,
  resolvePlaceholders,
  slotInPartOfDay,
  todayLocal,
  BOOKING_TIMEZONE,
} from "./slots";

function assertPartOfDay(iso: string, part: "morning" | "afternoon" | "evening", expect: boolean): void {
  assert.equal(slotInPartOfDay(iso, part, BOOKING_TIMEZONE), expect, `${iso} ${part}`);
}

const tz = BOOKING_TIMEZONE;
const today = "2026-12-01";
assert.match(todayLocal(tz), /^\d{4}-\d{2}-\d{2}$/, "todayLocal is YYYY-MM-DD");

const plus2 = addCalendarDays(today, 2, tz);
assert.equal(plus2, "2026-12-03");

assert.equal(formatDayLabel("2026-12-02", tz), "Wednesday, December 2");
assert.match(formatTimeLabel("2026-12-02T09:30:00+05:30", tz), /^9:30 AM$/);

const pick = {
  startTime: "2026-12-03T14:30:00+05:30",
  date: "2026-12-03",
  weekday: "Thursday",
  dayLabel: "Thursday, December 3",
  time: "2:30 PM",
};
assert.equal(
  resolvePlaceholders("Book {pick.time} on {pick.dayLabel} ({pick.weekday}, {pick.date})", pick),
  "Book 2:30 PM on Thursday, December 3 (Thursday, 2026-12-03)",
);

assert.throws(() => resolvePlaceholders("{pick.unknown}", pick), /unknown booking placeholder/);
assert.throws(() => resolvePlaceholders("{pick.time}", null), /requires a resolved pick/);

assertPartOfDay("2026-12-01T10:00:00+05:30", "morning", true);
assertPartOfDay("2026-12-01T10:00:00+05:30", "afternoon", false);
assertPartOfDay("2026-12-01T14:00:00+05:30", "afternoon", true);
assertPartOfDay("2026-12-01T18:00:00+05:30", "evening", true);

const slots = {
  "2026-12-03": [
    "2026-12-03T09:00:00+05:30",
    "2026-12-03T14:30:00+05:30",
    "2026-12-03T18:00:00+05:30",
  ],
};
const picked = pickEarliestSlot(slots, { daysFromToday: 2, partOfDay: "afternoon" }, tz, today);
assert.ok(picked);
assert.equal(picked!.startTime, "2026-12-03T14:30:00+05:30");
assert.equal(picked!.time, "2:30 PM");

const noMorning = pickEarliestSlot(slots, { daysFromToday: 2, partOfDay: "morning" }, tz, today);
assert.ok(noMorning);
assert.equal(noMorning!.startTime, "2026-12-03T09:00:00+05:30");

console.log("booking runner selfcheck passed");