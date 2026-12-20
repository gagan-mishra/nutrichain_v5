import { useMemo } from "react";
import { ChartColumnBig } from "lucide-react";
import { fiscalTrend } from "../utils/sales-comparison";
import Picker from "./picker";

const quantity = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const signed = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3, signDisplay: "exceptZero" });
const format = n => n == null ? "-" : quantity.format(n);
const monthLabel = period => new Date(period + "-01T00:00:00Z")
  .toLocaleString("en-IN", { month: "long", timeZone: "UTC" });
const sticky = "sticky left-0 z-10 bg-[#10141e] px-1 text-left text-xs font-medium text-white/70";

export default function SalesFyTrend({ years, sales, today, month, setMonth, phone }) {
  const { rows, partial } = useMemo(() => fiscalTrend(years, sales, today, month === "" ? null : Number(month)),
    [years, sales, today, month]);
  if (!rows.length || !sales.length) {
    return <p className="py-4 text-sm text-white/65">No sales recorded across fiscal years for these filters.</p>;
  }
  const labels = rows[0].months.map(entry => monthLabel(entry.period));
  const through = new Date(today + "T00:00:00Z")
    .toLocaleString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const peak = Math.max(...rows.map(row => row.qty ?? 0));
  const monthlyPeak = Math.max(...rows.flatMap(row => row.months.map(m => m.qty ?? 0)));
  // Keep the sticky month label and whole year columns in the phone viewport.
  const yearWidth = phone ? "max(5.5rem, (100cqw - 5rem) / var(--visible))" : "6.25rem";

  return (
    <section aria-label="Quantity across fiscal years" className="min-w-0 tabular-nums">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Picker label="Trend period" value={month} onChange={setMonth} monthGrid
          options={[
            { value: "", label: "FY totals", icon: ChartColumnBig },
            ...labels.map((label, index) => ({ value: String(index), label })),
          ]} />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-cyan-400" />
            {partial ? "Through " + through : "Total quantity"}
          </span>
          {partial && <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-slate-500" />Rest of {month === "" ? "FY" : labels[month]}
          </span>}
        </div>
      </div>
      <div className="table-scrollbar @container snap-x snap-mandatory scroll-pl-20 overflow-x-auto md:snap-none"
        tabIndex={0} role="region" aria-label="Fiscal year chart and monthly quantities">
        <table className="w-full table-fixed border-separate border-spacing-0 text-center text-xs [--visible:2] @min-[22rem]:[--visible:3] @min-[29rem]:[--visible:4] md:text-sm"
          style={{ minWidth: `calc(5rem + ${rows.length} * ${yearWidth})` }}>
          <caption className="sr-only">Quantity by fiscal year, oldest to newest</caption>
          <thead>
            <tr>
              <th scope="col" className={`${sticky} w-20 pb-2 align-bottom`}>
                {phone && rows.length > 2 && (
                  <span className={`mb-4 block text-[11px] text-white/50 ${rows.length === 3 ? "@min-[22rem]:hidden" : rows.length === 4 ? "@min-[29rem]:hidden" : ""}`}>
                    Swipe for more FYs
                  </span>
                )}
                FY
              </th>
              {rows.map(row => (
                <th scope="col" key={row.id} className="snap-start pb-2 font-medium">
                  <div aria-hidden="true" className="flex h-44 flex-col items-center justify-end border-b border-white/15 bg-[linear-gradient(to_bottom,transparent_calc(100%-1px),#ffffff0d_1px)] bg-size-[100%_25%] md:h-56">
                    <span className="mb-1 text-xs font-semibold">{format(row.qty)}</span>
                    <div className="flex w-1/2 max-w-16 items-end overflow-hidden rounded-t-md bg-slate-500"
                      style={{ height: peak > 0 ? (row.qty / peak * 83) + "%" : 0 }}>
                      <div className="w-full bg-cyan-400" style={{ height: row.qty ? (row.matched / row.qty * 100) + "%" : 0 }} />
                    </div>
                  </div>
                  <span className="mt-2 block">{row.label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="text-cyan-200">
              <th scope="row" className={sticky}>{partial ? "To " + through : "Quantity"}</th>
              {rows.map(row => <td className="py-1 font-medium" key={row.id}>{format(row.matched)}</td>)}
            </tr>
            <tr>
              <th scope="row" className={sticky}>Vs last FY</th>
              {rows.map(row => (
                <td key={row.id} className={`pb-3 pt-1 align-top text-xs ${row.change > 0 ? "text-emerald-300" : row.change < 0 ? "text-rose-300" : "text-white/50"}`}>
                  {row.change == null ? "-" : signed.format(row.change)}
                  {row.percent != null && <span className="block text-[11px]">{row.percent > 0 ? "+" : ""}{row.percent.toFixed(1)}%</span>}
                </td>
              ))}
            </tr>
            {labels.map((label, i) => (
              <tr key={label} className={month === String(i) ? "text-cyan-200" : "text-white/80"}>
                <th scope="row" className={`${sticky} border-t border-white/10`}>
                  <button type="button" aria-pressed={month === String(i)} onClick={() => setMonth(month === String(i) ? "" : String(i))}
                    className="min-h-11 w-full text-left hover:text-cyan-200 aria-pressed:text-cyan-200 md:min-h-9">
                    {label}
                  </button>
                </th>
                {rows.map(row => {
                  const qty = row.months[i].qty;
                  return (
                    <td key={row.id} className="border-t border-white/10"
                      style={{ backgroundColor: qty > 0 ? "rgb(34 211 238 / " + (0.04 + 0.26 * qty / monthlyPeak) + ")" : undefined }}>
                      {format(qty)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-white/55">
        Brighter cells show higher monthly quantities. {partial && "Changes compare the same period through " + through + " in each FY."}
      </p>
    </section>
  );
}
