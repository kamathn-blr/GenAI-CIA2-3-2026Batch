import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Plus,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Layout from '../components/Layout';
import EmptyState from '../components/EmptyState';
import GroupModal from '../components/GroupModal';
import ExpenseModal from '../components/ExpenseModal';
import ExpenseDetailDrawer from '../components/ExpenseDetailDrawer';
import ChartTooltip from '../components/ChartTooltip';
import PendingInvitationsCard from '../components/PendingInvitationsCard';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CHART_COLORS } from '../lib/constants';
import { formatCurrency, formatDate, formatRelativeTime, getCurrencyMinorUnits, getInitials } from '../lib/format';

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [selectedCurrency, setSelectedCurrency] = useState(null);
  const [summary, setSummary] = useState(null);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [drawerExpense, setDrawerExpense] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const openExpenseDrawer = async (expenseId) => {
    setDrawerLoading(true);
    setDrawerExpense(null);
    try {
      const full = await api.getExpense(expenseId);
      setDrawerExpense(full);
    } catch (err) {
      toast.error(err.message || 'Could not load expense details.');
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleDeleteExpense = async (expense) => {
    if (!window.confirm(`Delete expense "${expense.title}"?`)) return;
    try {
      await api.deleteExpense(expense.id);
      toast.success('Expense deleted.');
      setDrawerExpense(null);
      loadData(selectedCurrency);
    } catch (err) {
      toast.error(err.message || 'Could not delete expense.');
    }
  };

  const loadData = useCallback(async (cur = selectedCurrency) => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, grpRes] = await Promise.all([api.getDashboard(cur), api.listGroups()]);
      setSummary(sumRes);
      setGroups(grpRes.groups || []);
    } catch (err) {
      setError(err.message || 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [selectedCurrency]);

  useEffect(() => {
    loadData(selectedCurrency);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCurrency]);

  const kpis = summary?.kpis;
  const activeCur = summary?.active_currency || user?.preferred_currency || 'INR';
  const netMinor = kpis?.net_balance_minor || 0;
  const tz = user?.preferences?.timezone || 'UTC';

  return (
    <Layout
      title={`Welcome back, ${user?.full_name?.split(' ')[0] || 'there'}`}
      subtitle="Real-time overview of your shared expenses, balances, and settlements."
      actions={
        <>
          {summary?.available_currencies?.length > 1 && (
            <select
              value={activeCur}
              onChange={(e) => setSelectedCurrency(e.target.value)}
              className="slate-input w-28 py-2 text-xs font-semibold"
              aria-label="Filter dashboard currency"
            >
              {summary.available_currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <button onClick={() => setShowGroupModal(true)} className="btn-secondary">
            <Users className="h-4 w-4" /> New Group
          </button>
          <button
            onClick={() => setShowExpenseModal(true)}
            className="btn-primary"
            disabled={groups.length === 0}
            title={groups.length === 0 ? 'Create a group first' : 'Add a new expense'}
          >
            <Plus className="h-4 w-4" /> Add Expense
          </button>
        </>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="space-y-4">
          <div className="slate-card h-36 animate-pulse" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="slate-card h-64 animate-pulse" />
            <div className="slate-card h-64 animate-pulse" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <PendingInvitationsCard onChanged={() => loadData(selectedCurrency)} compact />

          {/* Editorial Net Balance Hero — calm, open, bank-statement clarity */}
          <section className="slate-card overflow-hidden">
            <div className="px-6 py-6 sm:flex sm:items-end sm:justify-between sm:gap-6">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
                  Net balance ({activeCur})
                </p>
                <p
                  className={`tabular-nums mt-2 text-4xl font-semibold tracking-[-0.03em] sm:text-[2.6rem] ${
                    netMinor > 0
                      ? 'text-[#15803D] dark:text-[#4ADE80]'
                      : netMinor < 0
                      ? 'text-[#DC2626] dark:text-[#F87171]'
                      : 'text-[#111111] dark:text-white'
                  }`}
                >
                  {formatCurrency(kpis?.net_balance || 0, activeCur)}
                </p>
                <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
                  {netMinor > 0
                    ? 'Overall, friends owe you money.'
                    : netMinor < 0
                    ? 'Overall, you owe money across open groups.'
                    : "You're all settled up across your groups."}
                </p>
              </div>
              <div className="mt-5 flex items-center gap-2.5 sm:mt-0">
                <Link to="/settlements" className="btn-secondary">
                  Settle up
                  {(summary?.pending_settlements_count || 0) > 0 && (
                    <span className="rounded bg-[#EFEFEB] px-1.5 py-0.5 text-[11px] font-semibold text-[#111111] dark:bg-[#26262A] dark:text-white">
                      {summary.pending_settlements_count}
                    </span>
                  )}
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-[#EFEFEB] border-t border-[#EFEFEB] sm:grid-cols-3 sm:divide-y-0 dark:divide-[#242428] dark:border-[#242428]">
              <div className="px-6 py-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  You owe
                </p>
                <p
                  className={`tabular-nums mt-1 text-lg font-semibold ${
                    (kpis?.you_owe_minor || 0) > 0
                      ? 'text-[#DC2626] dark:text-[#F87171]'
                      : 'text-[#111111] dark:text-white'
                  }`}
                >
                  {formatCurrency(kpis?.you_owe || 0, activeCur)}
                </p>
              </div>
              <div className="px-6 py-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  Owed to you
                </p>
                <p
                  className={`tabular-nums mt-1 text-lg font-semibold ${
                    (kpis?.others_owe_you_minor || 0) > 0
                      ? 'text-[#15803D] dark:text-[#4ADE80]'
                      : 'text-[#111111] dark:text-white'
                  }`}
                >
                  {formatCurrency(kpis?.others_owe_you || 0, activeCur)}
                </p>
              </div>
              <div className="col-span-2 px-6 py-4 sm:col-span-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  Total group spending
                </p>
                <p className="tabular-nums mt-1 text-lg font-semibold text-[#111111] dark:text-white">
                  {formatCurrency(kpis?.total_group_expenses || 0, activeCur)}
                </p>
              </div>
            </div>

            {/* Optional Personal Monthly Budget bar (shown in user's preferred currency ledger) */}
            {user?.preferences?.monthly_budget_minor > 0 &&
              activeCur === (user?.preferred_currency || 'INR') && (() => {
              const budgetMinor = user.preferences.monthly_budget_minor;
              const budgetMajor = budgetMinor / 10 ** getCurrencyMinorUnits(activeCur);
              const nowMonth = new Date().toISOString().slice(0, 7);
              const thisMonthEntry = (summary?.monthly_summary || []).find(
                (m) => m.month === nowMonth
              );
              const spentMajor = Number(thisMonthEntry?.amount || 0);
              const pct = Math.min(100, Math.round((spentMajor / budgetMajor) * 100));
              const isOver = spentMajor >= budgetMajor;
              const isWarn = !isOver && pct >= 80;
              return (
                <div className="border-t border-[#EFEFEB] px-6 py-3.5 dark:border-[#242428]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-neutral-600 dark:text-neutral-300">
                      Monthly budget ({nowMonth})
                      {isOver && (
                        <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#DC2626] dark:bg-red-500/15 dark:text-[#F87171]">
                          Over limit
                        </span>
                      )}
                      {isWarn && (
                        <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                          {pct}% used
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
                      <strong className="text-[#111111] dark:text-white">
                        {formatCurrency(spentMajor, activeCur)}
                      </strong>{' '}
                      / {formatCurrency(budgetMajor, activeCur)}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEFEB] dark:bg-[#242428]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isOver
                          ? 'bg-[#DC2626]'
                          : isWarn
                          ? 'bg-amber-500'
                          : 'bg-[#111111] dark:bg-[#F4F4F5]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })()}
          </section>

          {groups.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No groups yet"
              description="Create your first group to start logging expenses, tracking who owes whom, and simplifying settlements."
              action={
                <button onClick={() => setShowGroupModal(true)} className="btn-primary">
                  <Plus className="h-4 w-4" /> Create first group
                </button>
              }
            />
          ) : (
            <>
              {/* Separate currency switcher strip */}
              {summary?.totals_by_currency && Object.keys(summary.totals_by_currency).length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    Ledgers:
                  </span>
                  {Object.values(summary.totals_by_currency).map((row) => (
                    <button
                      key={row.currency}
                      onClick={() => setSelectedCurrency(row.currency)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        row.currency === activeCur
                          ? 'border-[#111111] bg-[#111111] text-white dark:border-[#F4F4F5] dark:bg-[#F4F4F5] dark:text-[#111111]'
                          : 'border-[#E0E0DC] bg-white text-neutral-600 hover:bg-[#F5F5F3] dark:border-[#2A2A2F] dark:bg-[#161618] dark:text-neutral-300'
                      }`}
                    >
                      {row.currency}{' '}
                      <span className="tabular-nums opacity-75">
                        {formatCurrency(row.net_balance, row.currency)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Compact Groups strip */}
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                    Active groups ({groups.length})
                  </h2>
                  <Link
                    to="/groups"
                    className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white"
                  >
                    Manage all <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {groups.slice(0, 6).map((g) => {
                    const spend = g.total_spend_by_currency?.[g.default_currency]?.amount || '0';
                    const net = g.user_net_by_currency?.[g.default_currency];
                    const netVal = net?.net_balance_minor || 0;
                    return (
                      <Link
                        key={g.id}
                        to={`/groups/${g.id}`}
                        className="slate-card group flex flex-col justify-between p-4 transition-colors hover:border-[#BDBDB6] dark:hover:border-[#3A3A40]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#111111] dark:text-white">
                              {g.name}
                            </p>
                            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                              {g.category} · {g.member_count} member{g.member_count === 1 ? '' : 's'}
                            </p>
                          </div>
                          <div className="flex -space-x-1.5">
                            {(g.members || []).slice(0, 3).map((m) => (
                              <span
                                key={m.user_id}
                                title={m.full_name}
                                className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#F0F0EC] text-[9px] font-semibold text-[#111111] dark:border-[#161618] dark:bg-[#26262A] dark:text-neutral-200"
                              >
                                {getInitials(m.full_name)}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="mt-4 flex items-end justify-between border-t border-[#F1F1ED] pt-3 text-xs dark:border-[#222226]">
                          <span className="text-neutral-500 dark:text-neutral-400">
                            Spent{' '}
                            <span className="tabular-nums font-medium text-[#111111] dark:text-neutral-200">
                              {formatCurrency(spend, g.default_currency)}
                            </span>
                          </span>
                          <span
                            className={`tabular-nums font-semibold ${
                              netVal > 0
                                ? 'text-[#15803D] dark:text-[#4ADE80]'
                                : netVal < 0
                                ? 'text-[#DC2626] dark:text-[#F87171]'
                                : 'text-neutral-400'
                            }`}
                          >
                            {netVal > 0
                              ? `+${formatCurrency(net.net_balance, g.default_currency)}`
                              : netVal < 0
                              ? formatCurrency(net.net_balance, g.default_currency)
                              : 'Settled'}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>

              {/* Hairline Recent Expenses Ledger + Activity */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="slate-card lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-[#EFEFEB] px-5 py-4 dark:border-[#242428]">
                    <div>
                      <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                        Recent expenses
                      </h2>
                      <p className="text-[11px] text-neutral-400">
                        Click any row to inspect exact split breakdown
                      </p>
                    </div>
                    <Link
                      to="/expenses"
                      className="text-xs font-medium text-neutral-500 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white"
                    >
                      View all →
                    </Link>
                  </div>
                  {summary?.recent_expenses?.length > 0 ? (
                    <div className="divide-y divide-[#EFEFEB] dark:divide-[#242428]">
                      {summary.recent_expenses.map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => openExpenseDrawer(e.id)}
                          className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[#F9F9F7] dark:hover:bg-[#1C1C1F]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#111111] dark:text-white">
                              {e.title}
                            </p>
                            <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                              {e.group_name} · Paid by {e.paid_by_name} ·{' '}
                              {formatDate(e.expense_date, tz)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="tabular-nums text-sm font-semibold text-[#111111] dark:text-white">
                              {formatCurrency(e.amount, e.currency)}
                            </p>
                            <p className="text-[10.5px] capitalize text-neutral-400">
                              {e.split_method}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-10 text-center text-sm text-neutral-400">
                      No expenses logged yet.
                    </p>
                  )}
                </div>

                <div className="slate-card lg:col-span-5">
                  <div className="border-b border-[#EFEFEB] px-5 py-4 dark:border-[#242428]">
                    <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                      Activity
                    </h2>
                  </div>
                  {summary?.recent_activity?.length > 0 ? (
                    <div className="divide-y divide-[#EFEFEB] dark:divide-[#242428]">
                      {summary.recent_activity.slice(0, 7).map((act) => (
                        <div key={act.id} className="px-5 py-3 text-sm">
                          <p className="text-neutral-700 dark:text-neutral-200">{act.summary}</p>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            {formatRelativeTime(act.created_at)}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="py-10 text-center text-sm text-neutral-400">
                      No recent activity yet.
                    </p>
                  )}
                </div>
              </div>

              {/* Charts row */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="slate-card p-5 lg:col-span-7">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                      Monthly spending ({activeCur})
                    </h2>
                    <Link
                      to="/analytics"
                      className="text-xs font-medium text-neutral-500 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white"
                    >
                      Analytics →
                    </Link>
                  </div>
                  {summary?.monthly_summary?.length > 0 ? (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={summary.monthly_summary}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.16)" vertical={false} />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                          <Tooltip
                            cursor={{ fill: 'rgba(113,113,122,0.10)' }}
                            content={<ChartTooltip currency={activeCur} />}
                          />
                          <Bar dataKey="amount" name="Spent" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={42} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="flex h-60 items-center justify-center text-sm text-neutral-400">
                      Add expenses in {activeCur} to see monthly trends.
                    </div>
                  )}
                </div>

                <div className="slate-card p-5 lg:col-span-5">
                  <h2 className="mb-4 text-sm font-semibold text-[#111111] dark:text-white">
                    By category ({activeCur})
                  </h2>
                  {summary?.spending_by_category?.length > 0 ? (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={summary.spending_by_category}
                            dataKey="amount"
                            nameKey="category"
                            innerRadius={52}
                            outerRadius={80}
                            paddingAngle={2}
                            strokeWidth={0}
                          >
                            {summary.spending_by_category.map((_entry, idx) => (
                              <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip content={<ChartTooltip currency={activeCur} />} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="flex h-52 items-center justify-center text-sm text-neutral-400">
                      No categorized expenses yet.
                    </div>
                  )}
                  {summary?.spending_by_category?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                      {summary.spending_by_category.slice(0, 6).map((c, idx) => (
                        <span
                          key={c.category}
                          className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300"
                        >
                          <span
                            className="h-2 w-2 rounded-sm"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          {c.category}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <GroupModal
        open={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        onSaved={(created) => {
          if (created?.id) {
            navigate(`/groups/${created.id}`, {
              state: created.invite_links?.length ? { inviteLinks: created.invite_links } : undefined,
            });
          } else {
            loadData(selectedCurrency);
          }
        }}
      />
      <ExpenseModal
        open={showExpenseModal}
        onClose={() => {
          setShowExpenseModal(false);
          setEditingExpense(null);
        }}
        onSaved={() => loadData(selectedCurrency)}
        onGroupUpdated={() => loadData(selectedCurrency)}
        groups={groups}
        initialExpense={editingExpense}
      />
      <ExpenseDetailDrawer
        expense={drawerExpense}
        loading={drawerLoading}
        timezone={tz}
        onClose={() => {
          setDrawerExpense(null);
          setDrawerLoading(false);
        }}
        onEdit={(exp) => {
          setDrawerExpense(null);
          setEditingExpense(exp);
          setShowExpenseModal(true);
        }}
        onDelete={handleDeleteExpense}
      />
    </Layout>
  );
}
