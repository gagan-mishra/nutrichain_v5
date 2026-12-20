import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { Popover } from "./popover";

export default function Picker({
  label, value, options, onChange, id, disabled = false, placeholder = "Select",
  icon, monthGrid = false, compact = false, title,
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const list = useRef(null);
  const listId = useId();
  const current = options.find(option => option.value === value);
  const caption = current?.label ?? placeholder;
  const Icon = monthGrid ? CalendarDays : current?.icon ?? icon;
  const enabled = !disabled && options.length > 0;

  useEffect(() => {
    if (!open) return;
    if (!enabled) return setOpen(false);
    const panel = list.current;
    const item = panel.querySelector('[aria-selected="true"]') || panel.querySelector("button");
    item?.focus({ preventScroll: true });
    if (item && panel.scrollHeight > panel.clientHeight) {
      panel.scrollTop = item.offsetTop - (panel.clientHeight - item.offsetHeight) / 2;
    }
  }, [open, enabled]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function navigate(event) {
    if (event.key === "Tab") return close();
    const buttons = Array.from(list.current.querySelectorAll('[role="option"]'));
    const index = buttons.indexOf(event.target);
    const step = monthGrid ? 3 : 1;
    const next = {
      ArrowLeft: index - 1, ArrowRight: index + 1,
      ArrowUp: index - step, ArrowDown: index === 0 ? 1 : index + step,
      Home: 0, End: buttons.length - 1,
    }[event.key];
    if (next == null) return;
    event.preventDefault();
    buttons[Math.max(0, Math.min(next, buttons.length - 1))].focus();
  }

  return (
    <div className={monthGrid ? "w-40" : compact ? "w-24 shrink-0" : "w-full min-w-0"}>
      <button ref={trigger} id={id} type="button" disabled={!enabled} title={title ?? caption}
        aria-label={`${label}: ${caption}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`picker-trigger ${compact ? "min-h-11 gap-1 rounded-lg px-2 tabular-nums md:min-h-9" : "field-trigger"}`}>
        {Icon && <Icon size={16} aria-hidden="true" className="shrink-0 text-cyan-300" />}
        <span className="truncate">{caption}</span>
        <ChevronDown size={15} aria-hidden="true" className="picker-chevron" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={trigger}
        widthPx={monthGrid ? 252 : compact ? 116 : null} placement={compact ? "top-start" : "bottom-start"} compact={!monthGrid} scrollPanel={false}>
        <div ref={list} id={listId} role="listbox" aria-label={label} onKeyDown={navigate}
          className={`context-menu-scrollbar relative grid min-h-0 gap-1 overflow-y-auto overscroll-contain ${monthGrid ? "grid-cols-3" : "max-h-72 grid-cols-1"}`}>
          {options.map((option, index) => {
            const selected = option.value === value;
            const month = monthGrid && index > 0;
            const OptionIcon = option.icon ?? icon;
            return (
              <button key={option.value} role="option" type="button" tabIndex={-1}
                aria-selected={selected} aria-label={option.label}
                onClick={() => { onChange(option.value); close(); }}
                className={`picker-option ${month ? "justify-center px-1" : "col-span-full"} ${monthGrid && !month ? "mb-1" : ""} ${compact ? "gap-1 px-2" : ""}`}>
                {OptionIcon && <OptionIcon aria-hidden="true" size={16} className="shrink-0" />}
                <span className="min-w-0 [overflow-wrap:anywhere]">{month ? option.label.slice(0, 3) : option.label}</span>
                {selected && <Check aria-hidden="true" size={14} className={month ? "shrink-0" : "ml-auto shrink-0"} />}
              </button>
            );
          })}
        </div>
      </Popover>
    </div>
  );
}
