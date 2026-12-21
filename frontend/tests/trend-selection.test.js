import test from "node:test";
import assert from "node:assert/strict";
import { nearestPosition, plotIndex, trendIndices } from "../src/utils/trend-selection.js";

test("price selection skips missing months without removing their chart space", () => {
  const rows = [null, 0, null, null, 22, NaN, null].map(value => ({ value }));
  const indices = trendIndices(rows, "value");
  assert.deepEqual(indices, [1, 4]);
  const pick = x => indices[nearestPosition(indices, plotIndex(x, rows.length, false))];
  assert.equal(pick(-0.1), 1);
  assert.equal(pick(0.4), 1);
  assert.equal(pick(0.45), 4);
  assert.equal(pick(1.1), 4);
});

test("a full year of closely spaced daily prices snaps to the nearest date", () => {
  const indices = trendIndices(Array.from({ length: 366 }, (_, avg) => ({ avg })), "avg");
  for (const i of indices) {
    assert.equal(nearestPosition(indices, plotIndex(i / 365, 366, false)), i);
  }
});

test("a single price is selectable across the plot and no prices means no selection", () => {
  assert.equal(nearestPosition([4], 0), 0);
  assert.equal(nearestPosition([4], 11), 0);
  assert.equal(nearestPosition([], 2), -1);
});

test("quantity selection follows bar centres and includes periods with zero quantity", () => {
  const rows = [{ qty: 12 }, { qty: 0 }, { qty: 25 }, { qty: 7 }];
  const indices = trendIndices(rows, null);
  assert.deepEqual(indices, [0, 1, 2, 3]);
  const pick = x => nearestPosition(indices, plotIndex(x, rows.length, true));
  assert.equal(pick(0.24), 0);
  assert.equal(pick(0.26), 1);
  assert.equal(pick(0.75), 3);
  assert.equal(pick(1), 3);
});
