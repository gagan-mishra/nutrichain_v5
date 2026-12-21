// Calendar values are date-only strings. Only "today" depends on local time.
export function localToday(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

export function clampDate(value, min, max) {
  if (min && value < min) return min;
  if (max && value > max) return max;
  return value;
}

export function shiftDate(value, days, months = 0) {
  const date = new Date(value + "T00:00:00Z");
  if (months) {
    const day = date.getUTCDate();
    // Move to the last day of the target month before restoring the day.
    date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    date.setUTCDate(Math.min(day, date.getUTCDate()));
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function calendarDays(value) {
  const first = value.slice(0, 7) + "-01";
  const weekday = new Date(first + "T00:00:00Z").getUTCDay();
  return Array.from({ length: 42 }, (_, i) => shiftDate(first, i - weekday));
}
