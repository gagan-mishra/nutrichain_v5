import test from "node:test";
import assert from "node:assert/strict";
import { comparisonWindow, compareQuantities, fiscalTrend } from "../src/utils/sales-comparison.js";

const selected = { id: 3, startDate: "2024-04-01", endDate: "2025-03-31" };
const previous = { id: 18, startDate: "2023-04-01", endDate: "2024-03-31" };
const older = { id: 2, startDate: "2022-04-01", endDate: "2023-03-31" };
const years = [selected, older, previous];

const sales = [
  { fy_id: 3, period: "2025-01", total_qty: 75, qty_through_day: 75 },
  { fy_id: 3, period: "2024-04", total_qty: 14, qty_through_day: 1 },
  { fy_id: 18, period: "2023-04", total_qty: 30, qty_through_day: 5 },
  { fy_id: 18, period: "2024-01", total_qty: 100, qty_through_day: 50 },
  { fy_id: 18, period: "2024-03", total_qty: 25, qty_through_day: 10 },
  { fy_id: 2, period: "2022-04", total_qty: 40, qty_through_day: 0 },
];

test("trend uses chronological FY dates, excludes unstarted FYs and compares matched YTD", () => {
  const future = { id: 7, startDate: "2025-04-01", endDate: "2026-03-31" };
  const result = fiscalTrend([future, ...years], sales, "2025-01-12");
  assert.equal(result.partial, true);
  assert.deepEqual(result.rows.map(row => row.id), [2, 18, 3]);
  assert.deepEqual(result.rows.map(row => row.qty), [40, 155, 89]);
  assert.deepEqual(result.rows.map(row => row.matched), [40, 80, 89]);
  assert.deepEqual(result.rows.map(row => row.change), [null, 40, 9]);
  assert.equal(result.rows[2].percent, 11.25);
  assert.equal(result.rows[2].months[8].qty, 0);
  assert.equal(result.rows[2].months[10].qty, null);
});

test("selecting a month matches January across FYs without treating an upcoming March as zero", () => {
  const jan = fiscalTrend(years, sales, "2025-01-12", 9);
  assert.deepEqual(jan.rows.map(row => row.qty), [0, 100, 75]);
  assert.deepEqual(jan.rows.map(row => row.matched), [0, 50, 75]);
  assert.equal(jan.rows[2].percent, 50);
  const mar = fiscalTrend(years, sales, "2025-01-12", 11);
  assert.equal(mar.partial, false);
  assert.deepEqual(mar.rows.map(row => row.matched), [0, 25, null]);
  assert.equal(mar.rows[2].change, null);
});

test("historical averages use prior FYs only, including zeros and matching the current day", () => {
  const result = fiscalTrend(years, sales, "2025-01-12");
  assert.equal(result.historyCount, 2);
  assert.equal(result.partialMonth, 9);
  assert.deepEqual(result.periodBenchmark, { average: 60, change: 29, percent: 29 / 60 * 100 });
  assert.deepEqual(result.monthlyBenchmarks[0], { average: 35, change: -21, percent: -60 });
  // January in the prior FY had 100 total, but only 50 through the 12th.
  assert.deepEqual(result.monthlyBenchmarks[9], { average: 25, change: 50, percent: 200 });
  assert.deepEqual(result.monthlyBenchmarks[11], { average: 12.5, change: null, percent: null });
  for (const index of [0, 9, 11]) {
    const month = fiscalTrend(years, sales, "2025-01-12", index);
    assert.deepEqual(month.periodBenchmark, result.monthlyBenchmarks[index]);
    assert.deepEqual(month.monthlyBenchmarks, result.monthlyBenchmarks);
  }
});

test("a first FY, a zero average and no active FY do not invent percentage comparisons", () => {
  const first = fiscalTrend([selected], sales, "2025-01-12");
  assert.equal(first.historyCount, 0);
  assert.deepEqual(first.periodBenchmark, { average: null, change: null, percent: null });
  const zero = fiscalTrend([older, selected], sales, "2025-01-12", 9);
  assert.deepEqual(zero.periodBenchmark, { average: 0, change: 75, percent: null });
  const past = fiscalTrend([previous, older], sales, "2025-01-12");
  assert.deepEqual(past.periodBenchmark, { average: 97.5, change: null, percent: null });
});

test("a completed February includes the entire historical leap month in the benchmark", () => {
  const result = fiscalTrend(years, [
    { fy_id: 18, period: "2024-02", total_qty: 10, qty_through_day: 4 },
  ], "2025-02-28", 10);
  assert.equal(result.partialMonth, null);
  assert.deepEqual(result.periodBenchmark, { average: 5, change: -5, percent: -100 });
});

test("completed periods include leap days and missing FYs do not create false YoY comparisons", () => {
  const leap = fiscalTrend(years, [
    { fy_id: 18, period: "2024-02", total_qty: 10, qty_through_day: 4 },
  ], "2025-02-28", 10);
  assert.equal(leap.rows[1].matched, 10);
  assert.equal(leap.partial, false);
  const gap = fiscalTrend([selected, older], sales, "2026-09-30");
  assert.equal(gap.partial, false);
  assert.equal(gap.rows[1].change, null);
  assert.equal(gap.rows[1].matched, 89);
});

test("the ongoing FY compares through the same date, not the end of last year's month", () => {
  assert.deepEqual(comparisonWindow(selected, years, "2025-01-12"), {
    previous, through: "2025-01-12", priorThrough: "2024-01-12",
  });
});

test("completed years include March and completed Februaries include leap days", () => {
  assert.deepEqual(comparisonWindow(selected, years, "2026-05-04"), {
    previous, through: "2025-03-31", priorThrough: "2024-03-31",
  });
  assert.equal(comparisonWindow(selected, years, "2025-02-28").priorThrough, "2024-02-29");
  assert.equal(comparisonWindow(previous, years, "2024-02-29").priorThrough, "2023-02-28");
});

test("no comparison for a future year or a gap in fiscal years", () => {
  assert.ok(comparisonWindow(selected, years, "2024-03-31").message);
  assert.ok(comparisonWindow(selected, [selected, older], "2025-01-01").message);
});

test("matches by month across January, distinguishes peak from growth, and excludes future months", () => {
  const result = compareQuantities([
    { period: "2024-04", total_qty: 80 },
    { period: "2024-05", total_qty: 0 },
    { period: "2025-01", total_qty: 70 },
  ], [
    { period: "2023-05", total_qty: 40 },
    { period: "2023-04", total_qty: 85 },
    { period: "2024-02", total_qty: 90 },
  ]);
  assert.equal(result.total, 150);
  assert.equal(result.priorTotal, 125);
  assert.equal(result.change, 25);
  assert.equal(result.percent, 20);
  assert.equal(result.peak.period, "2024-04");
  assert.equal(result.gain.period, "2025-01");
  assert.equal(result.rows[1].percent, -100);
  assert.equal(result.rows[2].percent, null);
});

test("zero or declining volumes do not invent a gain or divide by zero", () => {
  const result = compareQuantities([{ period: "2025-01", total_qty: 0 }], []);
  assert.equal(result.percent, null);
  assert.equal(result.peak, null);
  assert.equal(result.gain, null);
});
