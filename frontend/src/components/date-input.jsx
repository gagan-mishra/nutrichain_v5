import { useId, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMediaQuery } from "../hooks/use-media-query";
import { calendarDays, clampDate, localToday, shiftDate } from "../utils/calendar";
import { Popover } from "./popover";

const months = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const button = "rounded-lg hover:enabled:not-aria-pressed:bg-white/10 focus-visible:outline-2 focus-visible:outline-cyan-300/70 disabled:opacity-25";

function Calendar({ value, min, max, required, choose, close }) {
  const today = localToday();
  const [cursor, setCursor] = useState(() => clampDate(value?.length === 10 ? value : today, min, max));
  const [browseMonths, setBrowseMonths] = useState(false);
  const active = useRef(null);
  const year = cursor.slice(0, 4);
  const month = Number(cursor.slice(5, 7)) - 1;
  const heading = browseMonths ? year : months[month] + " " + year;
  const page = cursor.slice(0, browseMonths ? 4 : 7);
  const cells = browseMonths
    ? months.map((_, i) => shiftDate(cursor, 0, i - month))
    : calendarDays(cursor);

  useLayoutEffect(() => {
    active.current?.focus({ preventScroll: true });
  }, [cursor, browseMonths]);

  function move(days, months) {
    setCursor(clampDate(shiftDate(cursor, days, months), min, max));
  }

  function navigate(event) {
    const width = browseMonths ? 3 : 7;
    const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -width, ArrowDown: width };
    const offset = arrows[event.key];
    if (offset != null) {
      move(browseMonths ? 0 : offset, browseMonths ? offset : 0);
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      move(0, (event.key === "PageUp" ? -1 : 1) * (browseMonths || event.shiftKey ? 12 : 1));
    } else if (event.key === "Home" || event.key === "End") {
      const index = cells.indexOf(cursor) % width;
      const step = (event.key === "Home" ? 0 : width - 1) - index;
      move(browseMonths ? 0 : step, browseMonths ? step : 0);
    } else return;
    event.preventDefault();
  }

  function leaveCalendar(event) {
    if (event.key !== "Tab") return;
    const stops = event.currentTarget.querySelectorAll('button:enabled:not([tabindex="-1"])');
    // The panel is portalled. Continue tabbing from the field, not the end of the page.
    if (event.target === stops[event.shiftKey ? 0 : stops.length - 1]) close();
  }

  return (
    <div role="dialog" aria-label="Choose date" onKeyDown={leaveCalendar} className="text-sm tabular-nums">
      <div className="mb-1 flex items-center justify-between">
        <button type="button" className={`${button} p-2`} aria-label={browseMonths ? "Previous year" : "Previous month"}
          disabled={min && page <= min.slice(0, page.length)} onClick={() => move(0, browseMonths ? -12 : -1)}>
          <ChevronLeft size={16} />
        </button>
        <button type="button" onClick={() => setBrowseMonths(!browseMonths)}
          className={`${button} flex items-center gap-2 px-3 py-1.5 font-semibold`} aria-live="polite">
          {heading}<ChevronDown size={14} className={browseMonths ? "rotate-180 text-cyan-300" : "text-white/60"} />
        </button>
        <button type="button" className={`${button} p-2`} aria-label={browseMonths ? "Next year" : "Next month"}
          disabled={max && page >= max.slice(0, page.length)} onClick={() => move(0, browseMonths ? 12 : 1)}>
          <ChevronRight size={16} />
        </button>
      </div>
      {!browseMonths && (
        <div aria-hidden="true" className="grid grid-cols-7 py-1.5 text-center text-xs font-medium text-white/50">
          {weekdays.map(day => <span key={day}>{day}</span>)}
        </div>
      )}
      <div role="group" aria-label={heading} onKeyDown={navigate}
        className={`grid ${browseMonths ? "grid-cols-3 gap-1 py-1" : "grid-cols-7 gap-y-0.5"}`}>
        {cells.map(date => {
          const key = date.slice(0, browseMonths ? 7 : 10);
          const focused = cursor.startsWith(key);
          const selected = value?.startsWith(key);
          const current = today.startsWith(key);
          const monthLabel = months[Number(date.slice(5, 7)) - 1];
          const day = Number(date.slice(-2));
          const available = clampDate(date, min, max).startsWith(key);
          return (
            <button key={key} type="button" ref={focused ? active : null} tabIndex={focused ? 0 : -1}
              aria-label={browseMonths ? monthLabel + " " + year : day + " " + monthLabel + " " + date.slice(0, 4)}
              aria-pressed={!!selected} aria-current={current ? "date" : undefined} disabled={!available}
              onClick={() => {
                if (!browseMonths) return choose(date);
                setCursor(clampDate(date, min, max));
                setBrowseMonths(false);
              }}
              className={`${button} ${browseMonths ? "h-12" : "mx-auto size-8"} font-medium
                ${selected ? "bg-cyan-300 text-slate-950 hover:enabled:bg-cyan-200" :
                  current ? "text-cyan-200 ring-1 ring-inset ring-cyan-300/50" :
                  date.startsWith(page) ? "text-white/90" : "text-white/40"}`}>
              {browseMonths ? monthLabel.slice(0, 3) : day}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 text-xs font-medium">
        <button type="button" className={`${button} px-3 py-2 text-white/70`}
          disabled={required || !value} onClick={() => choose("")}>Clear</button>
        <button type="button" className={`${button} px-3 py-2 text-cyan-200`}
          disabled={clampDate(today, min, max) !== today} onClick={() => choose(today)}>Today</button>
      </div>
    </div>
  );
}

export default function DateInput({ value, onChange, min, max, disabled, readOnly, required, ...props }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const id = useId();
  const desktop = useMediaQuery("(min-width: 768px) and (pointer: fine)");
  const custom = desktop && CSS.supports("selector(input::-webkit-calendar-picker-indicator)");
  const canOpen = custom && !disabled && !readOnly;

  if (open && !canOpen) setOpen(false);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div className="field-shell flex w-full items-center rounded-xl border border-white/15 bg-white/5">
      <input {...props} type="date" value={value ?? ""} min={min} max={max}
        disabled={disabled} readOnly={readOnly} required={required} onChange={e => onChange(e.target.value)}
        onKeyDown={event => {
          if (canOpen && event.altKey && event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`w-0 bg-transparent text-sm tabular-nums outline-none [color-scheme:dark] ${custom ? "custom-date-input pl-2.5" : "px-3"}`} />
      {custom && (
        <button ref={trigger} type="button" disabled={!canOpen} aria-label="Open calendar"
          aria-expanded={open} aria-controls={open ? id : undefined} aria-haspopup="dialog"
          onClick={() => setOpen(!open)}
          className="grid h-full w-9 place-items-center rounded-lg text-cyan-300 hover:bg-cyan-300/10 focus-visible:outline-2 focus-visible:outline-cyan-300/60 aria-expanded:bg-cyan-300/15">
          <CalendarDays size={17} />
        </button>
      )}
      {canOpen && open && (
        <Popover open id={id} anchorRef={trigger} onClose={() => setOpen(false)} widthPx={306} placement="bottom-end">
          <Calendar value={value} min={min} max={max} required={required} close={close}
            choose={date => { onChange(date); close(); }} />
        </Popover>
      )}
    </div>
  );
}
