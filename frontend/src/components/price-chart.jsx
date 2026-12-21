import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Area,
  Bar,
  ReferenceDot,
  ReferenceLine,
  usePlotArea,
  Legend,
} from 'recharts'
import { formatINR } from '../utils/format'
import { nearestPosition, plotIndex, trendIndices } from '../utils/trend-selection'

const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
const monthTick = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' })
const dayTick = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' })
const phoneWidth = window.matchMedia('(max-width: 767px)')
function subscribeWidth(listener) {
  phoneWidth.addEventListener('change', listener)
  return () => phoneWidth.removeEventListener('change', listener)
}
const isPhone = () => phoneWidth.matches
const CHART_ANIMATION = {
  isAnimationActive: true,
  animationDuration: 260,
  animationEasing: 'ease-out',
}

function toNum(v) {
  if (v == null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function formatQty(v) {
  const n = toNum(v)
  return n == null ? '0' : qtyFmt.format(n)
}

function shortPeriodLabel(value) {
  const s = String(value || '')
  if (/^\d{4}-\d{2}$/.test(s)) {
    const [yy, mm] = s.split('-').map(Number)
    const d = new Date(Date.UTC(yy, mm - 1, 1))
    return monthTick.format(d)
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [yy, mm, dd] = s.split('-').map(Number)
    const d = new Date(Date.UTC(yy, mm - 1, dd))
    return dayTick.format(d)
  }
  return s
}

function longPeriodLabel(value) {
  const s = String(value || '')
  if (/^\d{4}-\d{2}$/.test(s)) {
    const [yy, mm] = s.split('-').map(Number)
    const d = new Date(Date.UTC(yy, mm - 1, 1))
    return d.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [yy, mm, dd] = s.split('-').map(Number)
    const d = new Date(Date.UTC(yy, mm - 1, dd))
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })
  }
  return s
}

function calcDomain(values) {
  const valid = values.filter((v) => Number.isFinite(v))
  if (!valid.length) return [0, 1]

  const min = Math.min(...valid)
  const max = Math.max(...valid)
  if (min === max) {
    const pad = Math.max(1, Math.abs(min) * 0.06)
    return [Math.max(0, min - pad), max + pad]
  }

  const pad = (max - min) * 0.12
  return [Math.max(0, min - pad), max + pad]
}

function mean(values) {
  const valid = values.filter((v) => Number.isFinite(v))
  if (!valid.length) return null
  return valid.reduce((s, v) => s + v, 0) / valid.length
}

export default function PriceChart({ data = [], height = 320, yLabel = 'Price', variant = 'auto' }) {
  const phone = useSyncExternalStore(subscribeWidth, isPhone)
  const hasBand = Array.isArray(data) && data.some((d) => typeof d.min === 'number' || typeof d.max === 'number' || typeof d.avg === 'number')
  const mode = variant === 'auto' ? (hasBand ? 'band' : 'single') : variant

  const chartRows = useMemo(() => {
    if (!Array.isArray(data)) return []
    if (mode !== 'band') return data
    return data.map((r) => {
      const min = toNum(r.min)
      const max = toNum(r.max)
      const gap = min != null && max != null ? Math.max(0, max - min) : null
      return { ...r, min, max, gap, range: gap == null ? null : [min, max] }
    })
  }, [data, mode])

  if (!chartRows.length) {
    return <div className="rounded-2xl border border-white/10 bg-black/10 p-4 text-white/60">No data</div>
  }

  const priceValues = mode === 'band'
    ? chartRows.flatMap((r) => [toNum(r.min), toNum(r.max), toNum(r.avg)]).filter((v) => v != null)
    : chartRows.map((r) => toNum(r.value)).filter((v) => v != null)

  const [yMin, yMax] = calcDomain(priceValues)
  const avgRef = mean(mode === 'band' ? chartRows.map((r) => toNum(r.avg)).filter((v) => v != null) : priceValues)

  const latestSeriesValue = (() => {
    for (let i = chartRows.length - 1; i >= 0; i -= 1) {
      const v = mode === 'band' ? toNum(chartRows[i]?.avg) : toNum(chartRows[i]?.value)
      if (v != null) return v
    }
    return null
  })()

  const hasQtyBars = chartRows.some((r) => Number(r?.qty || 0) > 0)

  if (phone) {
    return <PhoneTrend rows={chartRows} band={mode === 'band'} yLabel={yLabel} domain={[yMin, yMax]} hasQty={hasQtyBars} />
  }

  return (
    <div className="rounded-2xl border border-slate-400/20 bg-slate-950/55 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={chartRows} margin={{ top: 8, right: 18, bottom: 6, left: 8 }}>
          <defs>
            <linearGradient id="priceLineFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="bandRangeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.34} />
              <stop offset="100%" stopColor="#34d399" stopOpacity={0.04} />
            </linearGradient>
          </defs>

          <CartesianGrid stroke="rgba(148,163,184,0.16)" strokeDasharray="4 4" vertical={false} />

          <XAxis
            dataKey="label"
            stroke="rgba(203,213,225,0.8)"
            axisLine={{ stroke: 'rgba(148,163,184,0.35)' }}
            tickLine={false}
            minTickGap={28}
            tick={{ fill: 'rgba(226,232,240,0.82)', fontSize: 11 }}
            tickFormatter={shortPeriodLabel}
          />

          <YAxis
            yAxisId="price"
            type="number"
            domain={[yMin, yMax]}
            width={94}
            stroke="rgba(203,213,225,0.8)"
            axisLine={{ stroke: 'rgba(148,163,184,0.35)' }}
            tickLine={false}
            tick={{ fill: 'rgba(226,232,240,0.82)', fontSize: 11 }}
            tickFormatter={(v) => formatINR(v)}
          />

          {hasQtyBars && (
            <YAxis
              yAxisId="qtyBars"
              orientation="right"
              allowDecimals
              width={64}
              stroke="rgba(16,185,129,0.85)"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'rgba(167,243,208,0.95)', fontSize: 10 }}
              tickFormatter={(v) => formatQty(v)}
            />
          )}

          <Tooltip
            cursor={{ stroke: 'rgba(148,163,184,0.45)', strokeDasharray: '4 4' }}
            content={<TrendTooltip mode={mode} yLabel={yLabel} />}
          />

          <Legend
            verticalAlign="top"
            align="right"
            wrapperStyle={{ color: 'rgba(226,232,240,0.8)', fontSize: 11 }}
          />

          {hasQtyBars && (
            <Bar
              yAxisId="qtyBars"
              dataKey="qty"
              name="Qty"
              barSize={12}
              fill="rgba(16,185,129,0.24)"
              stroke="rgba(16,185,129,0.42)"
              radius={[3, 3, 0, 0]}
              {...CHART_ANIMATION}
            />
          )}

          {mode === 'single' ? (
            <>
              <Area
                yAxisId="price"
                type="monotone"
                dataKey="value"
                name={yLabel}
                stroke="#38bdf8"
                strokeWidth={1.8}
                fill="url(#priceLineFill)"
                connectNulls
                {...CHART_ANIMATION}
              />
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="value"
                stroke="#7dd3fc"
                strokeWidth={2.2}
                dot={false}
                activeDot={{ r: 4, fill: '#e0f2fe', stroke: '#0c4a6e', strokeWidth: 1 }}
                connectNulls
                legendType="none"
                {...CHART_ANIMATION}
              />
            </>
          ) : (
            <>
              <Area yAxisId="price" type="monotone" dataKey="min" stackId="band" stroke="transparent" fill="transparent" legendType="none" connectNulls isAnimationActive={false} />
              <Area yAxisId="price" type="monotone" dataKey="gap" stackId="band" name="Range" stroke="none" fill="url(#bandRangeFill)" connectNulls {...CHART_ANIMATION} />
              <Line yAxisId="price" type="monotone" dataKey="min" name="Low" stroke="#86efac" strokeWidth={1.6} dot={false} connectNulls {...CHART_ANIMATION} />
              <Line yAxisId="price" type="monotone" dataKey="max" name="High" stroke="#22d3ee" strokeWidth={1.6} dot={false} connectNulls {...CHART_ANIMATION} />
              <Line yAxisId="price" type="monotone" dataKey="avg" name="Weighted Avg" stroke="#facc15" strokeWidth={2.2} dot={false} activeDot={{ r: 4 }} connectNulls {...CHART_ANIMATION} />
            </>
          )}

          {avgRef != null && (
            <ReferenceLine
              yAxisId="price"
              y={avgRef}
              stroke="rgba(250,204,21,0.45)"
              strokeDasharray="4 4"
              label={{ value: 'Avg', fill: 'rgba(250,204,21,0.9)', fontSize: 10, position: 'insideTopLeft' }}
            />
          )}

          {latestSeriesValue != null && (
            <ReferenceLine
              yAxisId="price"
              y={latestSeriesValue}
              stroke="rgba(125,211,252,0.42)"
              strokeDasharray="2 4"
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

function TrendTouchLayer({ onPick }) {
  const plot = usePlotArea()
  const drag = useRef(null)
  if (!plot?.width || !plot.height) return null

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left, width }
  }

  function track(event) {
    const gesture = drag.current
    if (gesture?.id !== event.pointerId) return
    const end = event.type === 'pointerup'
    if (!gesture.horizontal) {
      // Wait for intent so scrolling past the chart doesn't change the selection.
      const dx = Math.abs(event.clientX - gesture.x)
      const dy = Math.abs(event.clientY - gesture.y)
      if (dy > dx && dy > 5) {
        drag.current = null
        return
      }
      if (dx < 5 && !end) return
      gesture.horizontal = true
    }
    onPick((event.clientX - gesture.left) / gesture.width)
    if (end) drag.current = null
  }

  return (
    <rect {...plot} fill="transparent" aria-hidden="true" className="cursor-crosshair"
      onPointerDown={start} onPointerMove={track} onPointerUp={track}
      onLostPointerCapture={() => { drag.current = null }} />
  )
}

function PhoneTrend({ rows, band, yLabel, domain, hasQty }) {
  const [metric, setMetric] = useState('price')
  const [period, setPeriod] = useState(null)
  const quantity = hasQty && metric === 'qty'
  const priceKey = band ? 'avg' : 'value'
  const prices = useMemo(() => trendIndices(rows, priceKey), [rows, priceKey])
  const indices = useMemo(() => quantity ? trendIndices(rows, null) : prices, [rows, quantity, prices])
  const picked = period == null ? -1 : rows.findIndex((r) => r.label === period)
  const position = nearestPosition(indices, picked < 0 ? prices.at(-1) ?? 0 : picked)
  const index = indices[position] ?? 0
  const row = rows[index]
  const price = toNum(row[priceKey])
  function select(next) {
    if (next >= 0 && next < indices.length && next !== position) setPeriod(rows[indices[next]].label)
  }
  const series = quantity ? 'Traded quantity' : band ? 'Weighted average' : yLabel
  const color = quantity ? '#34d399' : band ? '#facc15' : '#7dd3fc'
  const stepClass = 'inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-200 hover:bg-white/5 disabled:opacity-25'

  return (
    <section aria-label="Trend chart" className="-mx-2 min-w-0 rounded-xl border border-slate-400/20 bg-slate-950/55">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-3 pt-2">
        <h4 className="text-sm font-semibold text-white">{quantity ? 'Quantity trend' : 'Price trend'}</h4>
        {hasQty && (
          <div role="group" aria-label="Chart metric" className="flex items-center gap-1">
            {[['price', 'Price'], ['qty', 'Quantity']].map(([key, label]) => (
              <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}
                className="min-h-11 text-xs font-medium">
                <span className={`rounded-full px-3 py-1.5 ${metric === key ? 'bg-white/10 text-white' : 'text-slate-400'}`}>{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 pb-2 pt-1 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-3" style={{ background: color }} />{series}{!quantity && ' (INR)'}</span>
        {band && !quantity && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-3 rounded-sm bg-emerald-400/40" />Low to high</span>}
        {indices.length > 1 && <span className="ml-auto text-[11px] text-slate-400">Tap or slide</span>}
      </div>
      <ResponsiveContainer width="100%" height={212}>
        <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 2 }}
          className="[&_.recharts-surface]:outline-0 [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-cyan-300/60"
          style={{ touchAction: 'pan-y pinch-zoom', userSelect: 'none' }}>
          <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.16)" strokeDasharray="3 4" />
          <XAxis dataKey="label" tickFormatter={shortPeriodLabel} minTickGap={20} interval="preserveStartEnd"
            tick={{ fontSize: 11, fill: '#cbd5e1' }} tickMargin={7} axisLine={false} tickLine={false} />
          <YAxis width="auto" domain={quantity ? [0, 'auto'] : domain} tickCount={4} tickFormatter={formatQty}
            tick={{ fontSize: 11, fill: '#cbd5e1' }} axisLine={false} tickLine={false} />
          {quantity ? (
            <Bar dataKey="qty" maxBarSize={24} fill={color} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          ) : (
            <>
              {band && <Area type="linear" dataKey="range" stroke="none" fill="#34d399" fillOpacity={0.24} isAnimationActive={false} />}
              <Line type="linear" dataKey={priceKey} stroke={color} strokeWidth={2.5} dot={rows.length <= 15 ? { r: 2.5, fill: color } : false}
                activeDot={false} isAnimationActive={false} />
            </>
          )}
          <ReferenceLine x={row.label} stroke={color} strokeOpacity={0.7} strokeDasharray="3 4" />
          {!quantity && price != null && (
            <>
              <ReferenceLine y={price} stroke={color} strokeOpacity={0.4} strokeDasharray="3 4" />
              <ReferenceDot x={row.label} y={price} r={5} fill={color} stroke="#0f172a" strokeWidth={2} />
            </>
          )}
          <TrendTouchLayer onPick={fraction => select(nearestPosition(indices, plotIndex(fraction, rows.length, quantity)))} />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="flex items-center justify-between gap-1 border-t border-white/10 px-1 py-1.5">
        <button type="button" aria-label="Previous period" className={stepClass} disabled={position <= 0}
          onClick={() => select(position - 1)}><ChevronLeft size={18} /></button>
        <div aria-live="polite" aria-atomic="true" className="min-w-0 text-center">
          <div className="text-xs text-slate-400">{longPeriodLabel(row.label)}</div>
          <div className="mt-0.5 text-lg font-semibold tabular-nums" style={{ color }}>
            {quantity ? formatQty(row.qty) : price == null ? 'No trade price' : formatINR(price)}
          </div>
          {!quantity && band && row.range && <div className="text-xs text-slate-300">Low {formatINR(row.min)} / High {formatINR(row.max)}</div>}
        </div>
        <button type="button" aria-label="Next period" className={stepClass} disabled={position >= indices.length - 1}
          onClick={() => select(position + 1)}><ChevronRight size={18} /></button>
      </div>
    </section>
  )
}

function TrendTooltip({ active, label, payload, mode, yLabel }) {
  if (!active || !payload || payload.length === 0) return null

  const values = payload.reduce((acc, p) => {
    if (p && p.dataKey != null) acc[p.dataKey] = p.value
    return acc
  }, {})

  const count = Number(values.count || 0)
  const qty = toNum(values.qty)

  return (
    <div style={{ background: '#020617', border: '1px solid rgba(148,163,184,0.45)', borderRadius: 10, color: '#e2e8f0', padding: '9px 11px', minWidth: 190 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>{longPeriodLabel(label)}</div>

      {mode === 'band' ? (
        <>
          {toNum(values.min) != null && toNum(values.max) != null && (
            <div style={{ color: '#86efac' }}>Range: {formatINR(values.min)} to {formatINR(values.max)}</div>
          )}
          {toNum(values.avg) != null && (
            <div style={{ color: '#fde047' }}>Weighted Avg: {formatINR(values.avg)}</div>
          )}
        </>
      ) : (
        <>
          {toNum(values.value) != null && (
            <div style={{ color: '#7dd3fc' }}>{yLabel}: {formatINR(values.value)}</div>
          )}
        </>
      )}

      {count > 0 && (
        <div style={{ marginTop: 5, color: '#cbd5e1' }}>Trades: {count}</div>
      )}
      {qty != null && qty > 0 && (
        <div style={{ color: '#cbd5e1' }}>Qty: {formatQty(qty)}</div>
      )}
    </div>
  )
}
