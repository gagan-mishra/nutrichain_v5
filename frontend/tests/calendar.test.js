import test from "node:test";
import assert from "node:assert/strict";
import { calendarDays, clampDate, localToday, shiftDate } from "../src/utils/calendar.js";

test("today uses the user's local date, including near midnight", () => {
  assert.equal(localToday(new Date(2026, 3, 1, 0, 5)), "2026-04-01");
  assert.equal(localToday(new Date(2026, 2, 31, 23, 55)), "2026-03-31");
});

test("month and year jumps keep the day when possible and handle February", () => {
  assert.equal(shiftDate("2024-01-31", 0, 1), "2024-02-29");
  assert.equal(shiftDate("2024-02-29", 0, 12), "2025-02-28");
  assert.equal(shiftDate("2026-03-31", 0, -1), "2026-02-28");
  assert.equal(shiftDate("2026-12-15", 0, 1), "2027-01-15");
  assert.equal(shiftDate("2026-01-01", -1), "2025-12-31");
});

test("the calendar starts on Sunday and includes adjacent months", () => {
  const days = calendarDays("2026-04-15");
  assert.equal(days.length, 42);
  assert.equal(days[0], "2026-03-29");
  assert.equal(days[3], "2026-04-01");
  assert.equal(days.at(-1), "2026-05-09");
  assert.equal(calendarDays("2026-02-28")[0], "2026-02-01");
});

test("FY boundaries are inclusive and optional for unrestricted filters", () => {
  const start = "2026-04-01";
  const end = "2027-03-31";
  assert.equal(clampDate("2026-03-31", start, end), start);
  assert.equal(clampDate("2027-04-01", start, end), end);
  for (const date of [start, "2026-12-01", end]) {
    assert.equal(clampDate(date, start, end), date);
  }
  assert.equal(clampDate("2020-01-01"), "2020-01-01");
});
