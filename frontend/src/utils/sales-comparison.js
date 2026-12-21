const isoDate = (date) => date.toISOString().slice(0, 10);

export function salesToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
}

// Match calendar dates, including the whole of February when the month is over.
function oneYearEarlier(day) {
  const [year, month, date] = day.split("-").map(Number);
  const end = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const priorEnd = new Date(Date.UTC(year - 1, month, 0)).getUTCDate();
  return isoDate(new Date(Date.UTC(year - 1, month - 1, date === end ? priorEnd : date)));
}

export function comparisonWindow(fy, years, today) {
  const start = fy?.startDate?.slice(0, 10);
  const end = fy?.endDate?.slice(0, 10);
  if (!start || !end) return { message: "Fiscal year dates are unavailable." };
  if (today < start) return { message: "This fiscal year has not started yet." };

  // FY IDs and the order of the picker need not be chronological.
  const priorStart = oneYearEarlier(start);
  const priorEnd = oneYearEarlier(end);
  const previous = years.find(y =>
    y.startDate?.slice(0, 10) === priorStart && y.endDate?.slice(0, 10) === priorEnd
  );
  if (!previous) return { message: "The previous fiscal year is not available." };
  const through = today < end ? today : end;
  return { previous, through, priorThrough: oneYearEarlier(through) };
}

function difference(qty, priorQty) {
  // Contract quantities have three decimal places.
  const change = Number((qty - priorQty).toFixed(3));
  return { change, percent: priorQty > 0 ? change / priorQty * 100 : null };
}

function benchmark(history, current, quantity) {
  if (!history.length) return { average: null, change: null, percent: null };
  const average = history.reduce((sum, row) => sum + quantity(row), 0) / history.length;
  const actual = current ? quantity(current) : null;
  const change = actual == null ? null : actual - average;
  return { average, change, percent: change != null && average > 0 ? change / average * 100 : null };
}

// Month 0 is the first month of the FY. A null quantity is a period that
// hasn't started; zero means the period elapsed without any matching sales.
export function fiscalTrend(years, sales, today, monthIndex = null) {
  const started = years.filter(y => y.startDate && y.endDate && y.startDate.slice(0, 10) <= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const active = started.find(y => y.endDate.slice(0, 10) >= today);
  const [year, month, day] = today.split("-").map(Number);
  const monthComplete = day === new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cutoff = active ? (year - Number(active.startDate.slice(0, 4))) * 12
    + month - Number(active.startDate.slice(5, 7)) : null;
  const partialMonth = monthComplete ? null : cutoff;
  const byPeriod = new Map(sales.map(row => [row.fy_id + ":" + row.period, row]));
  const rows = started.map(fy => {
    const [firstYear, firstMonth] = fy.startDate.split("-").map(Number);
    const months = Array.from({ length: 12 }, (_, index) => {
      const period = isoDate(new Date(Date.UTC(firstYear, firstMonth - 1 + index, 1))).slice(0, 7);
      if (period > today.slice(0, 7)) return { period, qty: null, matched: null };
      const sale = byPeriod.get(fy.id + ":" + period);
      const qty = Number(sale?.total_qty ?? 0);
      // Keep later months available for seasonal averages, but not the YTD sum.
      const matched = index === partialMonth ? Number(sale?.qty_through_day ?? 0) : qty;
      return { period, qty, matched };
    });
    const qty = monthIndex == null
      ? months.reduce((sum, entry) => sum + (entry.qty ?? 0), 0) : months[monthIndex].qty;
    const matched = monthIndex == null
      ? months.slice(0, (cutoff ?? 11) + 1).reduce((sum, entry) => sum + entry.matched, 0)
      : months[monthIndex].matched;
    return { id: fy.id, label: fy.label, start: fy.startDate.slice(0, 10), months, qty, matched };
  });
  const partial = cutoff != null && (monthIndex == null
    ? cutoff < 11 || !monthComplete : monthIndex === cutoff && !monthComplete);
  const current = rows.find(row => row.id === active?.id);
  const history = rows.filter(row => row !== current);
  return {
    partial,
    partialMonth,
    currentLabel: current?.label,
    historyCount: history.length,
    periodBenchmark: benchmark(history, current, row => row.matched),
    monthlyBenchmarks: Array.from({ length: 12 }, (_, i) =>
      benchmark(history, current, row => row.months[i].matched)),
    rows: rows.map((row, i) => {
      const prior = rows[i - 1];
      const adjacent = prior && prior.start === oneYearEarlier(row.start);
      const delta = adjacent && row.matched != null && prior.matched != null
        ? difference(row.matched, prior.matched) : { change: null, percent: null };
      return { ...row, ...delta };
    }),
  };
}

export function compareQuantities(months, priorMonths) {
  const priorByPeriod = new Map(priorMonths.map(row => [row.period, Number(row.total_qty)]));
  let total = 0;
  let priorTotal = 0;
  let peak = null;
  let gain = null;
  const rows = months.map(({ period, total_qty }) => {
    const priorPeriod = (Number(period.slice(0, 4)) - 1) + period.slice(4);
    const qty = Number(total_qty);
    const priorQty = priorByPeriod.get(priorPeriod) ?? 0;
    const row = { period, qty, priorQty, ...difference(qty, priorQty) };
    total += qty;
    priorTotal += priorQty;
    if (qty > (peak?.qty ?? 0)) peak = row;
    if (row.change > (gain?.change ?? 0)) gain = row;
    return row;
  });
  return { rows, total, priorTotal, peak, gain, ...difference(total, priorTotal) };
}
