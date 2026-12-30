import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Pencil, Trash2, X } from 'lucide-react';
import { formatCurrency, formatDate } from '../lib/format';

export default function ExpenseDetailDrawer({
  expense,
  loading = false,
  onClose,
  onEdit,
  onDelete,
  timezone = 'UTC',
}) {
  useEffect(() => {
    if (!expense && !loading) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expense, loading, onClose]);

  if (!expense && !loading) return null;

  const totalMinor = expense?.amount_minor || 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Expense details"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E5E5E2] bg-white shadow-elevated dark:border-[#26262A] dark:bg-[#161618]"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-[#EFEFEB] px-5 py-4 dark:border-[#242428]">
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Expense detail
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-[#F5F5F3] hover:text-[#111111] dark:hover:bg-[#222226] dark:hover:text-white"
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex-1 space-y-4 p-5">
            <div className="h-8 w-2/3 animate-pulse rounded-lg bg-[#F0F0EC] dark:bg-[#222226]" />
            <div className="h-10 w-1/2 animate-pulse rounded-lg bg-[#F0F0EC] dark:bg-[#222226]" />
            <div className="h-32 animate-pulse rounded-lg bg-[#F0F0EC] dark:bg-[#222226]" />
          </div>
        ) : (
          expense && (
            <>
              <div className="flex-1 overflow-y-auto px-5 py-5">
                <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="rounded-md border border-[#E5E5E2] bg-[#F7F7F5] px-2 py-0.5 font-medium text-[#111111] dark:border-[#2A2A2F] dark:bg-[#1E1E22] dark:text-neutral-200">
                    {expense.category}
                  </span>
                  <span>·</span>
                  <span className="capitalize">{expense.split_method} split</span>
                  {expense.recurrence_frequency && (
                    <>
                      <span>·</span>
                      <span className="rounded-md border border-[#E5E5E2] bg-[#F7F7F5] px-2 py-0.5 font-medium capitalize text-[#111111] dark:border-[#2A2A2F] dark:bg-[#1E1E22] dark:text-neutral-200">
                        Repeats {expense.recurrence_frequency}
                      </span>
                    </>
                  )}
                </div>

                <h2 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-[#111111] dark:text-white">
                  {expense.title}
                </h2>
                <p className="tabular-nums mt-1.5 text-3xl font-semibold tracking-[-0.03em] text-[#111111] dark:text-white">
                  {formatCurrency(expense.amount, expense.currency)}
                </p>

                {expense.converted_amount &&
                  expense.group_currency &&
                  expense.group_currency !== expense.currency && (
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      Snapshot: {formatCurrency(expense.converted_amount, expense.group_currency)} (1{' '}
                      {expense.currency} = {expense.exchange_rate_used} {expense.group_currency} ·{' '}
                      {expense.exchange_rate_source})
                    </p>
                  )}

                {/* Meta grid */}
                <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-[#EFEFEB] py-4 text-sm dark:border-[#242428]">
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                      Paid by
                    </dt>
                    <dd className="mt-1 font-medium text-[#111111] dark:text-neutral-100">
                      {expense.paid_by?.full_name || expense.paid_by_name || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                      Date
                    </dt>
                    <dd className="mt-1 font-medium text-[#111111] dark:text-neutral-100">
                      {formatDate(expense.expense_date, timezone)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                      Group
                    </dt>
                    <dd className="mt-1">
                      <Link
                        to={`/groups/${expense.group_id}`}
                        onClick={onClose}
                        className="inline-flex items-center gap-1 font-medium text-[#111111] underline decoration-[#D4D4CE] underline-offset-4 hover:decoration-[#111111] dark:text-white dark:decoration-neutral-600 dark:hover:decoration-white"
                      >
                        {expense.group_name}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </dd>
                  </div>
                </dl>

                {/* Split breakdown */}
                {expense.allocations?.length > 0 && (
                  <div className="mt-6">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                      Split breakdown ({expense.allocations.length})
                    </p>
                    <div className="mt-3 space-y-3">
                      {expense.allocations.map((alloc) => {
                        const pct =
                          totalMinor > 0
                            ? Math.min(100, Math.round((alloc.share_minor / totalMinor) * 100))
                            : 0;
                        const isPayer = alloc.user_id === expense.paid_by_id;
                        return (
                          <div key={alloc.user_id}>
                            <div className="flex items-center justify-between text-sm">
                              <span className="flex items-center gap-2 font-medium text-[#111111] dark:text-neutral-100">
                                {alloc.user?.full_name || alloc.full_name || `User ${alloc.user_id}`}
                                {isPayer && (
                                  <span className="text-[11px] font-normal text-neutral-400">
                                    paid
                                  </span>
                                )}
                              </span>
                              <span className="tabular-nums font-medium text-[#111111] dark:text-white">
                                {formatCurrency(alloc.share_amount, expense.currency)}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFEFEB] dark:bg-[#242428]">
                                <div
                                  className="h-full rounded-full bg-[#111111] dark:bg-[#E4E4E7]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="tabular-nums w-8 text-right text-[11px] text-neutral-400">
                                {pct}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(expense.description || expense.notes) && (
                  <div className="mt-6 space-y-3 border-t border-[#EFEFEB] pt-4 dark:border-[#242428]">
                    {expense.description && (
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                          Description
                        </p>
                        <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
                          {expense.description}
                        </p>
                      </div>
                    )}
                    {expense.notes && (
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                          Notes
                        </p>
                        <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
                          {expense.notes}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {(onEdit || onDelete) && (
                <div className="flex items-center gap-2.5 border-t border-[#EFEFEB] px-5 py-4 dark:border-[#242428]">
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(expense)}
                      className="btn-secondary flex-1"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(expense)}
                      className="btn-secondary text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  )}
                </div>
              )}
            </>
          )
        )}
      </aside>
    </div>
  );
}
