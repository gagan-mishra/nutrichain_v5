// Keep the original X positions: months with no trades still take up chart space.
export function trendIndices(rows, priceKey) {
  return rows.flatMap((row, i) =>
    priceKey == null || Number.isFinite(row[priceKey]) ? [i] : [])
}

// Return a position in the sorted list of selectable periods, not a row index.
export function nearestPosition(indices, target) {
  if (!indices.length) return -1
  let lo = 0
  let hi = indices.length - 1
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (indices[mid] < target) lo = mid + 1
    else hi = mid
  }
  return lo > 0 && target - indices[lo - 1] < indices[lo] - target ? lo - 1 : lo
}

export function plotIndex(fraction, count, bars) {
  // Lines run edge to edge; bars are centred within equal-width bands.
  return bars ? fraction * count - 0.5 : fraction * (count - 1)
}
