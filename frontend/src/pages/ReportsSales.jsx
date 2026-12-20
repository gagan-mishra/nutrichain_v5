// src/pages/ReportsSales.jsx
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../components/layout";
import { useCtx } from "../state/context";
import { api } from "../api";
import DataTable from "../components/table";
import SalesFyTrend from "../components/sales-fy-trend";
import Picker from "../components/picker";
import { firmScopeOptions, groupingOptions } from "../components/report-options";
import { glass, Card, Field } from "../components/primitives";
import ComboBox from "../components/combobox";
import {
  ArrowDownRight, ArrowUpRight,
  ChartColumnBig, ChartNoAxesCombined, ChevronLeft, ChevronRight, Minus,
} from "lucide-react";
import { useMediaQuery } from "../hooks/use-media-query";
import { compareQuantities, comparisonWindow, salesToday } from "../utils/sales-comparison";
import {
  ResponsiveContainer,
  ComposedChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Bar,
  Line,
} from "recharts";

function fmtQty(n) {
  return Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
}
function fmtNum(n) { return n == null ? "-" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }); }
function fmtINR(n) {
  return n == null
    ? "-"
    : `INR ${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtPeriod(period, group) {
  if (!period) return "";

  if (group === "month") {
    const m = String(period).match(/^(\d{4})-(\d{2})$/);
    if (!m) return String(period);
    const yy = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isFinite(yy) || !Number.isFinite(mm) || mm < 1 || mm > 12) return String(period);
    return new Date(Date.UTC(yy, mm - 1, 1)).toLocaleString("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  const d = String(period).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!d) return String(period);
  const yy = Number(d[1]);
  const mm = Number(d[2]);
  const dd = Number(d[3]);
  return new Date(Date.UTC(yy, mm - 1, dd)).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function fmtPeriodShort(period, group) {
  if (!period) return "";
  if (group === "month") {
    const m = String(period).match(/^(\d{4})-(\d{2})$/);
    if (!m) return String(period);
    const yy = Number(m[1]);
    const mm = Number(m[2]);
    return new Date(Date.UTC(yy, mm - 1, 1)).toLocaleString("en-IN", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  }
  const d = String(period).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!d) return String(period);
  const yy = Number(d[1]);
  const mm = Number(d[2]);
  const dd = Number(d[3]);
  return new Date(Date.UTC(yy, mm - 1, dd)).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function parseUtcDate(value) {
  const match = String(value || "").slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function monthKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function withMonthlyComparisons(sourceRows, group, fy, today) {
  const sorted = [...(sourceRows || [])].sort((a, b) => String(a.period).localeCompare(String(b.period)));
  if (group !== "month") return sorted;

  const byMonth = new Map(sorted.map((row) => [String(row.period), row]));
  const fyStart = parseUtcDate(fy?.startDate);
  const fyEnd = parseUtcDate(fy?.endDate);
  let completed = sorted;

  if (fyStart && fyEnd) {
    const start = new Date(Date.UTC(fyStart.getUTCFullYear(), fyStart.getUTCMonth(), 1));
    let end = new Date(Date.UTC(fyEnd.getUTCFullYear(), fyEnd.getUTCMonth(), 1));
    const now = parseUtcDate(today);
    const currentMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    // Do not create zero rows for future months in the active FY, or for an FY
    // that has not started yet.
    if (currentMonth >= start && currentMonth < end) end = currentMonth;

    if (currentMonth >= start && end >= start) {
      completed = [];
      for (let cursor = new Date(start); cursor <= end; cursor.setUTCMonth(cursor.getUTCMonth() + 1)) {
        const period = monthKey(cursor);
        completed.push(byMonth.get(period) || {
          period,
          trades: 0,
          firms: 0,
          total_qty: 0,
          avg_price: null,
        });
      }
    }
  }

  return completed.map((row, index) => {
    const qty = Number(row.total_qty || 0);
    const previousQty = index > 0 ? Number(completed[index - 1].total_qty || 0) : null;
    const qtyChange = previousQty == null ? null : qty - previousQty;
    const qtyChangePct = previousQty > 0 ? (qtyChange / previousQty) * 100 : null;
    return { ...row, qty_change: qtyChange, qty_change_pct: qtyChangePct };
  });
}

function QtyChange({ change, percent, compact = false }) {
  if (change == null) return <span className="text-white/45">No comparison</span>;
  const positive = change > 0;
  const negative = change < 0;
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;
  const tone = positive ? "text-emerald-300" : negative ? "text-rose-300" : "text-white/60";
  const sign = positive ? "+" : "";

  return (
    <span className={`inline-flex flex-wrap items-center gap-1 font-medium ${tone}`}>
      <Icon size={compact ? 14 : 16} />
      {sign}{fmtQty(change)}
      {percent != null ? <span className="text-[11px] opacity-80">({sign}{percent.toFixed(1)}%)</span> : null}
    </span>
  );
}

function monthName(period, style = "long") {
  return parseUtcDate(period + "-01").toLocaleString("en-IN", { month: style, timeZone: "UTC" });
}

function ComparisonTooltip({ active, payload, current, previous }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-white/15 bg-[#0b1220]/95 px-3 py-2 text-xs tabular-nums shadow-xl">
      <strong>{monthName(row.period)}</strong>
      <div className="mt-1 text-violet-300">FY {previous}: {fmtQty(row.priorQty)}</div>
      <div className="mb-1 text-cyan-300">FY {current}: {fmtQty(row.qty)}</div>
      <QtyChange change={row.change} percent={row.percent} compact />
    </div>
  );
}

function QuantityComparison({ comparison, range, current, phone }) {
  const { rows, total, priorTotal, change, percent, peak, gain } = comparison;
  const { previous, through, priorThrough } = range;
  const scale = Math.max(1, ...rows.flatMap(row => [row.qty, row.priorQty]));
  const series = [
    { key: "priorQty", label: previous.label, color: "#a78bfa", total: priorTotal, end: priorThrough },
    { key: "qty", label: current, color: "#22d3ee", total, end: through },
  ];
  const columns = [
    { key: "period", label: "Month", render: value => monthName(value) },
    { key: "priorQty", label: "Qty " + previous.label, render: fmtQty },
    { key: "qty", label: "Qty " + current, render: fmtQty },
    { key: "change", label: "Vs Previous FY", render: (value, row) =>
      <QtyChange change={value} percent={row.percent} compact /> },
  ];

  return (
    <section aria-label="Year-over-year quantity" className="mb-4 border-t border-white/10 pt-4 tabular-nums">
      <div className="grid grid-cols-2 gap-y-3 sm:grid-cols-3">
        {series.map(s => (
          <div key={s.key} className="pr-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/80">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
              FY {s.label}
            </div>
            <div className="my-0.5 text-lg font-semibold [overflow-wrap:anywhere] md:text-2xl">{fmtQty(s.total)}</div>
            <div className="text-xs text-white/55">Qty to {fmtPeriod(s.end, "day")}</div>
          </div>
        ))}
        <div className="col-span-2 flex flex-wrap items-center gap-x-3 sm:col-span-1 sm:block">
          <div className="text-xs text-white/70">Year-over-year change</div>
          <div className="text-base sm:mt-1 sm:text-lg"><QtyChange change={change} percent={percent} /></div>
        </div>
      </div>
      {peak && (
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 border-t border-white/10 pt-3 text-xs text-white/65">
          <span>Highest quantity: <strong className="text-white">{monthName(peak.period)} ({fmtQty(peak.qty)})</strong></span>
          {gain && <span>Biggest increase: <strong className="text-emerald-300">{monthName(gain.period)} (+{fmtQty(gain.change)})</strong></span>}
        </div>
      )}
      {phone ? (
        <ol aria-label="Monthly quantities" className="mt-3 divide-y divide-white/10">
          {rows.map(row => (
            <li key={row.period} className="py-2.5 text-xs">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
                <strong>{monthName(row.period)}</strong>
                <QtyChange change={row.change} percent={row.percent} compact />
              </div>
              {series.map(s => (
                <div key={s.key} className="flex items-center gap-2">
                  <span className="text-[11px] text-white/60">{s.label}</span>
                  <div aria-hidden="true" className="h-1.5 flex-1 rounded-full bg-white/5">
                    <div className="h-full rounded-full" style={{ width: (row[s.key] / scale * 100) + "%", background: s.color }} />
                  </div>
                  <span className="min-w-16 text-right" style={{ color: s.color }}>{fmtQty(row[s.key])}</span>
                </div>
              ))}
            </li>
          ))}
        </ol>
      ) : (
        <div className="my-4 h-[265px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 12, right: 10, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.10)" strokeDasharray="3 4" />
              <XAxis dataKey="period" tickFormatter={period => monthName(period, "short")}
                tick={{ fill: "#cbd5e1", fontSize: 12 }} tickLine={false} axisLine={false} interval={0} tickMargin={9} />
              <YAxis tickFormatter={fmtQty} tick={{ fill: "#94a3b8", fontSize: 11 }}
                width={74} axisLine={false} tickLine={false} tickMargin={8} />
              <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                content={<ComparisonTooltip current={current} previous={previous.label} />} />
              {series.map(s => (
                <Bar key={s.key} dataKey={s.key} name={"FY " + s.label} fill={s.color}
                  maxBarSize={32} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {!phone && <DataTable columns={columns} rows={rows} allowedActions={[]} />}
    </section>
  );
}

function SalesTooltip({ active, payload, productSelected }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-lg border border-white/15 bg-[#0b1220]/95 px-3 py-2 text-xs text-white shadow-xl">
      <div className="mb-1 font-semibold text-white">{row.fullLabel}</div>
      <div className="text-white/80">Qty: <span className="text-white font-medium">{fmtQty(row.qty)}</span></div>
      <div className="text-white/80">Trades: <span className="text-white font-medium">{row.trades}</span></div>
      {row.firms != null ? <div className="text-white/80">Firms: <span className="text-white font-medium">{row.firms}</span></div> : null}
      {row.qtyChange != null ? (
        <div className="mt-1 border-t border-white/10 pt-1">
          Vs previous month: <QtyChange change={row.qtyChange} percent={row.qtyChangePct} compact />
        </div>
      ) : null}
      {productSelected ? (
        <div className="text-white/80">Avg Price: <span className="text-white font-medium">{fmtINR(row.avgPrice)}</span></div>
      ) : null}
    </div>
  );
}

const salesMetrics = [
  { key: "qty", label: "Quantity", color: "bg-cyan-400", format: fmtQty },
  { key: "trades", label: "Trades", color: "bg-amber-400", format: fmtNum },
  { key: "avgPrice", label: "Avg price", color: "bg-violet-400", format: fmtINR },
];

function PhoneSalesChart({ rows, group, productSelected }) {
  const [metricKey, setMetricKey] = useState("qty");
  const [page, setPage] = useState(0);
  const metrics = productSelected ? salesMetrics : salesMetrics.slice(0, 2);
  const metric = metrics.find((m) => m.key === metricKey) || metrics[0];
  const size = 6;
  const end = rows.length - Math.min(page, Math.ceil(rows.length / size) - 1) * size;
  const start = Math.max(0, end - size);
  // Keep the scale consistent when moving between older and newer periods.
  const max = rows.reduce((largest, row) => Math.max(largest, row[metric.key] ?? 0), 0);
  const stepClass = "grid size-11 shrink-0 place-items-center rounded-lg text-white/80 hover:bg-white/5 disabled:opacity-25";

  return (
    <section aria-label="Sales trend" className="mb-4 min-w-0 border-y border-white/10 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h4 className="text-sm font-semibold">{group === "day" ? "Daily" : "Monthly"} sales</h4>
        <div role="group" aria-label="Sales metric" className="flex items-center gap-0.5">
          {metrics.map((m) => (
            <button key={m.key} type="button" aria-pressed={m.key === metric.key}
              onClick={() => setMetricKey(m.key)} className="min-h-11 text-xs font-medium">
              <span className={`rounded-full px-2.5 py-1.5 ${m.key === metric.key ? "bg-white/10 text-white" : "text-white/55"}`}>{m.label}</span>
            </button>
          ))}
        </div>
      </div>
      <ol aria-label={metric.label + " by period"} className="space-y-3 py-2">
        {rows.slice(start, end).map((row) => {
          const value = row[metric.key];
          return (
            <li key={row.fullLabel}>
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
                <span className="text-white/70">{row.fullLabel}</span>
                <span className="font-semibold tabular-nums">{value == null ? "No price" : metric.format(value)}</span>
              </div>
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                {value > 0 && <div className={`h-full min-w-px rounded-full ${metric.color}`} style={{ width: `${value / max * 100}%` }} />}
              </div>
            </li>
          );
        })}
      </ol>
      {rows.length > size && (
        <div className="flex items-center justify-between border-t border-white/10">
          <button type="button" aria-label="Earlier periods" disabled={!start} className={stepClass} onClick={() => setPage(page + 1)}><ChevronLeft size={18} /></button>
          <span aria-live="polite" className="text-xs text-white/55">{start + 1} to {end} of {rows.length} {group === "day" ? "days" : "months"}</span>
          <button type="button" aria-label="Later periods" disabled={end === rows.length} className={stepClass} onClick={() => setPage(page - 1)}><ChevronRight size={18} /></button>
        </div>
      )}
    </section>
  );
}

export default function ReportsSales() {
  const phone = useMediaQuery("(max-width: 767px)");
  const { firm, fy, setFirm, setFy } = useCtx();
  const [firms, setFirms] = useState([]);
  const [fys, setFys] = useState([]);
  const [rows, setRows] = useState([]);
  const [firmTotals, setFirmTotals] = useState([]);
  const [products, setProducts] = useState([]);
  const [productId, setProductId] = useState(null);
  const [group, setGroup] = useState("month");
  const [scope, setScope] = useState("current_firm");
  const [compare, setCompare] = useState(null);
  const [trendMonth, setTrendMonth] = useState("");
  const [priorRows, setPriorRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const today = salesToday();
  const comparing = group === "month" && compare != null;
  const allYears = comparing && compare === "all";
  const range = comparing && !allYears ? comparisonWindow(fy, fys, today) : null;
  const previousId = range?.previous?.id;
  const through = allYears ? today : range?.through;
  const priorThrough = range?.priorThrough;

  useEffect(() => {
    (async () => {
      const [{ data: firmList }, { data: fyList }, { data: productList }] = await Promise.all([
        api.get("/firms"), api.get("/firms/fiscal-years"), api.get("/products"),
      ]);
      setFirms(firmList || []);
      setFys(fyList || []);
      setProducts((productList || []).map((p) => ({ value: p.id, label: p.name })));
      if (!useCtx.getState().firm && firmList?.[0]) setFirm(firmList[0]);
      if (!useCtx.getState().fy && fyList?.[0]) setFy(fyList[0]);
    })();
  }, [setFirm, setFy]);

  useEffect(() => {
    if (!firm?.id || !fy?.id) return undefined;
    let active = true;
    setLoading(true);
    setError("");

    const filters = productId ? { product_id: productId } : {};
    const params = { group, scope, ...filters, years: allYears ? "all" : undefined };
    const headers = { "X-Fy-Id": fy.id };

    Promise.all([
      api.get("/reports/sales", { headers, params: { ...params, as_of: through } }),
      scope === "all_firms" && !allYears
        ? api.get("/reports/sales/firm-totals", { headers, params: { ...filters, as_of: through } })
        : Promise.resolve({ data: [] }),
      previousId
        ? api.get("/reports/sales", {
            headers: { "X-Fy-Id": previousId },
            params: { ...params, as_of: priorThrough },
          }).catch(() => ({ data: null }))
        : Promise.resolve({ data: [] }),
    ])
      .then(([salesResponse, firmResponse, priorResponse]) => {
        if (!active) return;
        if (allYears && salesResponse.data.some(row => row.fy_id == null)) {
          throw new Error("The server does not support fiscal year trends.");
        }
        setRows(salesResponse.data || []);
        setFirmTotals((firmResponse.data || []).map((row) => ({ ...row, id: row.firm_id })));
        setPriorRows(priorResponse.data);
      })
      .catch((requestError) => {
        if (!active) return;
        setRows([]);
        setFirmTotals([]);
        setPriorRows([]);
        setError(requestError?.response?.data?.error || "Failed to load sales report");
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [firm?.id, fy?.id, group, productId, scope, previousId, through, priorThrough, allYears]);

  const displayRows = useMemo(() => allYears ? [] : withMonthlyComparisons(rows, group, fy, today),
    [allYears, rows, group, fy, today]);
  const comparison = useMemo(() => previousId && priorRows?.length
    ? compareQuantities(displayRows, priorRows) : null, [previousId, displayRows, priorRows]);
  const comparisonMessage = range?.message || (priorRows == null
    ? "Could not load the previous fiscal year."
    : "No sales recorded in the same period last year for these filters.");

  const columns = useMemo(() => [
    { key: "period", label: group === "day" ? "Date" : "Month", render: (v) => fmtPeriod(v, group) },
    ...(scope === "all_firms" ? [{ key: "firms", label: "Firms" }] : []),
    { key: "trades", label: "Trades" },
    { key: "total_qty", label: "Total Qty", render: (v) => fmtQty(v) },
    ...(group === "month" ? [{
      key: "qty_change",
      label: "Vs Previous Month",
      render: (value, row) => <QtyChange change={value} percent={row.qty_change_pct} compact />,
      sortValue: (row) => row.qty_change,
    }] : []),
    { key: "avg_price", label: "Avg Price", render: (v) => productId ? fmtNum(v) : "-" },
  ], [group, productId, scope]);

  const chartRows = useMemo(
    () =>
      displayRows.map((r) => ({
        shortLabel: fmtPeriodShort(r.period, group),
        fullLabel: fmtPeriod(r.period, group),
        qty: Number(r.total_qty || 0),
        trades: Number(r.trades || 0),
        firms: scope === "all_firms" ? Number(r.firms || 0) : null,
        avgPrice: r.avg_price == null ? null : Number(r.avg_price),
        qtyChange: r.qty_change,
        qtyChangePct: r.qty_change_pct,
      })),
    [displayRows, group, scope]
  );

  const totals = useMemo(() => {
    let t = 0;
    let q = 0;
    for (const r of displayRows) {
      t += r.trades || 0;
      q += r.total_qty || 0;
    }
    return { trades: t, qty: q };
  }, [displayRows]);

  const latestComparison = useMemo(() => {
    if (group !== "month" || displayRows.length < 2) return null;
    return displayRows[displayRows.length - 1];
  }, [displayRows, group]);

  const allFirmsQty = useMemo(
    () => firmTotals.reduce((sum, row) => sum + Number(row.total_qty || 0), 0),
    [firmTotals],
  );

  const firmTotalColumns = useMemo(() => [
    { key: "firm_name", label: "Firm", wrap: true },
    { key: "trades", label: "Trades" },
    { key: "total_qty", label: "Total Qty", render: (value) => fmtQty(value) },
    {
      key: "share",
      label: "Share of Total",
      render: (_value, row) => allFirmsQty > 0
        ? `${((Number(row.total_qty || 0) / allFirmsQty) * 100).toFixed(1)}%`
        : "0.0%",
      sortValue: (row) => Number(row.total_qty || 0),
    },
  ], [allFirmsQty]);

  return (
    <AppShell firm={firm} fy={fy} firms={firms} fys={fys} setFirm={setFirm} setFy={setFy} activeKey="sales-report" setActiveKey={() => {}}>
      <div className="text-white">
        <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          <Field label="Firm scope">
            <Picker label="Firm scope" value={scope} onChange={setScope} options={firmScopeOptions} />
          </Field>
          <Field label="Group by">
            <Picker label="Group by" value={group} onChange={setGroup} options={groupingOptions} />
          </Field>
          <Field label="Product (optional)">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><ComboBox value={productId} onChange={setProductId} options={products} placeholder="All products" /></div>
              <button onClick={() => setProductId(null)} className={`rounded-lg px-3 py-2 text-xs text-white/80 hover:text-white hover:bg-white/10 border border-white/10 ${glass}`}>Clear</button>
            </div>
          </Field>
        </div>
        <Card
          title={(allYears ? "Quantity by FY" : comparing ? "Monthly Quantity" : "Sales Summary") + (scope === "all_firms" ? " - All Firms" : "")}
          actions={group === "month" && (
            <button type="button" onClick={() => setCompare(comparing ? null : "all")}
              className="ml-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-cyan-300/20 bg-cyan-400/10 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20 md:min-h-9">
              {comparing ? <ChartNoAxesCombined size={16} /> : <ChartColumnBig size={16} />}
              {comparing ? "Sales trend" : "Compare FY"}
            </button>
          )}
        >
          {comparing && (
            <div role="group" aria-label="Fiscal year comparison" className="mb-4 flex gap-1 border-b border-white/10">
              {[["all", "All FYs"], ["previous", "Previous FY"]].map(([key, label]) => (
                <button key={key} type="button" onClick={() => setCompare(key)} aria-pressed={compare === key}
                  className="min-h-11 border-b-2 border-transparent px-3 text-sm text-white/60 hover:text-white aria-pressed:border-cyan-400 aria-pressed:text-cyan-200 md:min-h-9">
                  {label}
                </button>
              ))}
            </div>
          )}
          {range && !loading && !error && !comparison && (
            <p role="status" className="mb-3 text-sm text-white/70">{comparisonMessage} Showing the selected FY only.</p>
          )}
          {error ? (
            <div className="mb-4 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
          ) : loading ? (
            <div className="mb-4 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white/70">Loading sales data...</div>
          ) : allYears ? (
            <SalesFyTrend years={fys} sales={rows} today={today} month={trendMonth} setMonth={setTrendMonth} phone={phone} />
          ) : comparison ? (
            <QuantityComparison comparison={comparison} range={range} current={fy.label} phone={phone} />
          ) : chartRows.length > 0 && phone ? (
            <PhoneSalesChart rows={chartRows} group={group} productSelected={!!productId} />
          ) : chartRows.length > 0 ? (
            <div className="mb-4 h-[320px] rounded-xl border border-white/10 bg-black/20 p-2 sm:p-3">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartRows} margin={{ top: 10, right: 18, left: 8, bottom: 6 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.10)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="shortLabel"
                    stroke="rgba(255,255,255,0.65)"
                    tick={{ fill: "rgba(255,255,255,0.75)", fontSize: 11 }}
                    minTickGap={16}
                  />
                  <YAxis
                    yAxisId="qty"
                    stroke="rgba(34,211,238,0.95)"
                    tick={{ fill: "rgba(34,211,238,0.95)", fontSize: 11 }}
                    tickFormatter={(v) => fmtQty(v)}
                  />
                  <YAxis
                    yAxisId="trades"
                    orientation="right"
                    stroke="rgba(245,158,11,0.95)"
                    tick={{ fill: "rgba(245,158,11,0.95)", fontSize: 11 }}
                    allowDecimals={false}
                  />
                  {productId ? <YAxis yAxisId="price" hide /> : null}
                  <Tooltip content={<SalesTooltip productSelected={!!productId} />} />
                  <Legend wrapperStyle={{ color: "rgba(255,255,255,0.85)", fontSize: 12 }} />
                  <Bar yAxisId="qty" dataKey="qty" name="Qty" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={30} />
                  <Line yAxisId="trades" dataKey="trades" name="Trades" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                  {productId ? (
                    <Line
                      yAxisId="price"
                      dataKey="avgPrice"
                      name="Avg Price"
                      stroke="#a78bfa"
                      strokeDasharray="4 3"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                    />
                  ) : null}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mb-4 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white/70">
              No sales data for selected filters.
            </div>
          )}
          {!loading && !error && !allYears && !comparison && (
            <>
              <DataTable columns={columns} rows={displayRows} allowedActions={[]} />
              <div className={`mt-3 grid grid-cols-1 gap-3 text-sm ${group === "month" ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                <div className="rounded-lg p-3 bg-black/20 border border-white/10">
                  <div className="text-white/60 text-xs">Total Trades</div>
                  <div className="text-lg font-semibold">{totals.trades}</div>
                </div>
                <div className="rounded-lg p-3 bg-black/20 border border-white/10">
                  <div className="text-white/60 text-xs">Total Qty {scope === "all_firms" ? "(All Firms)" : ""}</div>
                  <div className="text-lg font-semibold">{fmtQty(totals.qty)}</div>
                </div>
                {group === "month" ? (
                  <div className="rounded-lg p-3 bg-black/20 border border-white/10">
                    <div className="text-white/60 text-xs">Latest Month vs Previous</div>
                    <div className="mt-1 text-base"><QtyChange change={latestComparison?.qty_change} percent={latestComparison?.qty_change_pct} /></div>
                    {latestComparison ? <div className="mt-1 text-[11px] text-white/45">{fmtPeriod(latestComparison.period, "month")}</div> : null}
                  </div>
                ) : null}
              </div>
            </>
          )}
        </Card>

        {scope === "all_firms" && !allYears && !loading && !error ? (
          <div className="mt-4">
            <Card title="Total Quantity by Firm">
              <div className="mb-3 text-sm text-white/65">
                Firm-wise totals for FY {fy?.label || "-"}{productId ? " and the selected product" : " across all products"}.
              </div>
              <DataTable columns={firmTotalColumns} rows={firmTotals} allowedActions={[]} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/20 p-3 text-sm">
                <span className="text-white/70">All firms combined</span>
                <strong className="text-lg">{fmtQty(allFirmsQty)}</strong>
              </div>
            </Card>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
