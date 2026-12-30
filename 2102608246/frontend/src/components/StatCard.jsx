import React from 'react';

export default function StatCard({ label, value, subtitle, icon: Icon, tone = 'default' }) {
  const toneStyles = {
    default: 'bg-[#F2F2EE] text-neutral-700 dark:bg-[#222226] dark:text-neutral-300',
    emerald: 'bg-[#F0F9F3] text-[#15803D] dark:bg-green-500/10 dark:text-[#4ADE80]',
    rose: 'bg-red-50 text-[#DC2626] dark:bg-red-500/10 dark:text-[#F87171]',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    navy: 'bg-[#F2F2EE] text-[#111111] dark:bg-[#222226] dark:text-neutral-200',
  }[tone];

  const valueColor = {
    default: 'text-[#111111] dark:text-white',
    emerald: 'text-[#15803D] dark:text-[#4ADE80]',
    rose: 'text-[#DC2626] dark:text-[#F87171]',
    amber: 'text-amber-700 dark:text-amber-400',
    navy: 'text-[#111111] dark:text-white',
  }[tone];

  return (
    <div className="slate-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {label}
          </p>
          <p className={`tabular-nums mt-2 truncate text-2xl font-semibold tracking-[-0.02em] ${valueColor}`}>
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${toneStyles}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
    </div>
  );
}
