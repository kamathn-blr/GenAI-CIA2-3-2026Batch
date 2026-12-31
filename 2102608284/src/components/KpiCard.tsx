import type { ReactNode } from "react";
import { ArrowUpRight, BarChart3, type LucideIcon } from "lucide-react";

interface KpiCardProps {
  label: string;
  value: ReactNode;
  helper?: string;
  accent?: "default" | "indigo" | "emerald" | "amber" | "rose";
  icon?: LucideIcon;
  /** Tighter spacing for 5-column KPI rows (e.g. /profile) */
  compact?: boolean;
}

const ACCENT_MAP = {
  default: {
    bar: "from-cyan-400 via-sky-400 to-indigo-500",
    trend: "text-cyan-300",
    iconBg:
      "from-cyan-500 via-sky-500 to-indigo-600 shadow-[0_8px_22px_rgba(34,211,238,0.28)]",
  },
  indigo: {
    bar: "from-indigo-400 via-violet-400 to-cyan-400",
    trend: "text-emerald-400",
    iconBg:
      "from-indigo-500 via-violet-500 to-cyan-500 shadow-[0_8px_22px_rgba(129,140,248,0.32)]",
  },
  emerald: {
    bar: "from-emerald-400 to-teal-300",
    trend: "text-emerald-400",
    iconBg:
      "from-emerald-500 to-teal-400 shadow-[0_8px_22px_rgba(52,211,153,0.3)]",
  },
  amber: {
    bar: "from-amber-400 to-orange-400",
    trend: "text-amber-300",
    iconBg:
      "from-amber-500 to-orange-500 shadow-[0_8px_22px_rgba(251,191,36,0.28)]",
  },
  rose: {
    bar: "from-rose-400 to-pink-400",
    trend: "text-rose-300",
    iconBg:
      "from-rose-500 to-pink-500 shadow-[0_8px_22px_rgba(251,113,133,0.28)]",
  },
};

export function KpiCard({
  label,
  value,
  helper,
  accent = "default",
  icon: Icon = BarChart3,
  compact = false,
}: KpiCardProps) {
  const theme = ACCENT_MAP[accent];

  return (
    <div
      className={`glass-card print-card group rounded-2xl ${
        compact ? "p-4" : "p-5 sm:p-6"
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-full bg-gradient-to-r opacity-90 ${theme.bar}`}
      />
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p
            className={`font-medium text-white/60 truncate ${
              compact ? "text-xs" : "text-sm"
            }`}
          >
            {label}
          </p>
          <h2
            className={`tabular-nums mt-1.5 font-bold tracking-tight leading-none text-white ${
              compact ? "text-xl sm:text-2xl" : "text-2xl sm:text-[28px]"
            }`}
          >
            {value}
          </h2>
        </div>

        <div
          className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white transition-transform duration-300 group-hover:scale-105 ${
            compact ? "h-9 w-9" : "h-11 w-11"
          } ${theme.iconBg}`}
        >
          <Icon className={compact ? "h-4 w-4" : "h-5 w-5"} />
        </div>
      </div>
      {helper && (
        <p
          className={`mt-2.5 flex items-center gap-1 font-medium leading-snug ${
            compact ? "text-[11px]" : "text-xs sm:text-[13px]"
          } ${theme.trend}`}
        >
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          <span className="truncate" title={helper}>
            {helper}
          </span>
        </p>
      )}
    </div>
  );
}
