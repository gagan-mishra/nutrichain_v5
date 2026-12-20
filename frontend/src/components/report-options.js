import { Building, Building2, CalendarDays, CalendarRange } from "lucide-react";

export const firmScopeOptions = [
  { value: "current_firm", label: "Current firm", icon: Building },
  { value: "all_firms", label: "All firms", icon: Building2 },
];

export const groupingOptions = [
  { value: "day", label: "Day", icon: CalendarDays },
  { value: "month", label: "Month", icon: CalendarRange },
];
