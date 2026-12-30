import React from 'react';
import { formatCurrency } from '../lib/format';

export default function ChartTooltip({ active, payload, label, currency = 'INR' }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="rounded-lg border border-[#E5E5E2] bg-white px-3 py-2 text-xs shadow-elevated dark:border-[#323237] dark:bg-[#1E1E22]">
      {label && (
        <p className="mb-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const dotColor = entry.color || entry.payload?.fill || '#6366F1';
          const title = entry.name || entry.payload?.category || entry.payload?.group_name || 'Amount';
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <span
                  className="h-2 w-2 shrink-0 rounded-sm"
                  style={{ backgroundColor: dotColor }}
                />
                <span>{title}</span>
              </span>
              <span className="tabular-nums font-semibold text-[#111111] dark:text-[#F4F4F5]">
                {formatCurrency(entry.value, currency)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
