import React, { useCallback, useEffect, useState } from 'react';
import { Download, Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import Layout from '../components/Layout';
import EmptyState from '../components/EmptyState';
import ExpenseModal from '../components/ExpenseModal';
import ConfirmDialog from '../components/ConfirmDialog';
import ExpenseDetailDrawer from '../components/ExpenseDetailDrawer';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CURRENCIES, EXPENSE_CATEGORIES } from '../lib/constants';
import { downloadCsv, formatCurrency, formatDate } from '../lib/format';

export default function ExpensesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const tz = user?.preferences?.timezone || 'UTC';

  const [groups, setGroups] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    search: '',
    group_id: '',
    category: '',
    currency: '',
    paid_by_id: '',
    date_from: '',
    date_to: '',
    min_amount: '',
    max_amount: '',
    sort_by: 'expense_date',
    sort_dir: 'desc',
  });
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const uniqueMembers = React.useMemo(() => {
    const map = new Map();
    groups.forEach((g) => {
      (g.members || []).forEach((m) => {
        if (!map.has(m.user_id)) map.set(m.user_id, m.full_name);
      });
    });
    return Array.from(map.entries()).map(([id, full_name]) => ({ id, full_name }));
  }, [groups]);

  const resetFilters = () =>
    setFilters({
      search: '',
      group_id: '',
      category: '',
      currency: '',
      paid_by_id: '',
      date_from: '',
      date_to: '',
      min_amount: '',
      max_amount: '',
      sort_by: 'expense_date',
      sort_dir: 'desc',
    });

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [grpRes, expRes] = await Promise.all([
        api.listGroups(),
        api.listExpenses(filters),
      ]);
      setGroups(grpRes.groups || []);
      setExpenses(expRes.expenses || []);
      setTotal(expRes.total || 0);
    } catch (err) {
      toast.error(err.message || 'Could not load expenses.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(loadData, 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await api.deleteExpense(deleting.id);
      toast.success(`Deleted "${deleting.title}".`);
      setDeleting(null);
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExport = () => {
    if (expenses.length === 0) return;
    downloadCsv(
      'slate-expenses.csv',
      ['Date', 'Title', 'Group', 'Category', 'Paid By', 'Split Method', 'Amount', 'Currency', 'Notes'],
      expenses.map((e) => [
        formatDate(e.expense_date, tz, 'iso'),
        e.title,
        e.group_name,
        e.category,
        e.paid_by?.full_name,
        e.split_method,
        e.amount,
        e.currency,
        e.notes || '',
      ])
    );
    toast.success('Exported expenses to CSV.');
  };

  return (
    <Layout
      title="Expenses"
      subtitle={`${total} recorded transaction(s) across your groups.`}
      actions={
        <>
          <button onClick={handleExport} className="btn-secondary" disabled={expenses.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </button>
          <button
            onClick={() => {
              setEditing(null);
              setShowModal(true);
            }}
            className="btn-primary"
            disabled={groups.length === 0}
          >
            <Plus className="h-4 w-4" /> Add Expense
          </button>
        </>
      }
    >
      {/* Filters */}
      <div className="slate-card mb-6 space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              className="slate-input pl-10"
              placeholder="Search title, description, or notes..."
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            />
          </div>
          <select
            className="slate-input"
            value={filters.group_id}
            onChange={(e) => setFilters((f) => ({ ...f, group_id: e.target.value }))}
          >
            <option value="">All Groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <select
            className="slate-input"
            value={filters.category}
            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
          >
            <option value="">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            className="slate-input"
            value={filters.currency}
            onChange={(e) => setFilters((f) => ({ ...f, currency: e.target.value }))}
          >
            <option value="">All Currencies</option>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
          <select
            className="slate-input"
            value={`${filters.sort_by}:${filters.sort_dir}`}
            onChange={(e) => {
              const [sort_by, sort_dir] = e.target.value.split(':');
              setFilters((f) => ({ ...f, sort_by, sort_dir }));
            }}
            aria-label="Sort expenses"
          >
            <option value="expense_date:desc">Newest first</option>
            <option value="expense_date:asc">Oldest first</option>
            <option value="amount_minor:desc">Highest amount</option>
            <option value="amount_minor:asc">Lowest amount</option>
            <option value="title:asc">Title (A–Z)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
          >
            {showAdvancedFilters ? 'Hide advanced filters' : 'Show date, member & amount filters'}
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          >
            Reset all filters
          </button>
        </div>

        {showAdvancedFilters && (
          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800">
            <div>
              <label className="slate-label">Paid By Member</label>
              <select
                className="slate-input"
                value={filters.paid_by_id}
                onChange={(e) => setFilters((f) => ({ ...f, paid_by_id: e.target.value }))}
              >
                <option value="">Anyone</option>
                {uniqueMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="slate-label">Date From</label>
              <input
                type="date"
                className="slate-input"
                value={filters.date_from}
                onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
              />
            </div>
            <div>
              <label className="slate-label">Date To</label>
              <input
                type="date"
                className="slate-input"
                value={filters.date_to}
                onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
              />
            </div>
            <div>
              <label className="slate-label">Min Amount</label>
              <input
                type="number"
                min="0"
                step="any"
                className="slate-input tabular-nums"
                placeholder="0.00"
                value={filters.min_amount}
                onChange={(e) => setFilters((f) => ({ ...f, min_amount: e.target.value }))}
              />
            </div>
            <div>
              <label className="slate-label">Max Amount</label>
              <input
                type="number"
                min="0"
                step="any"
                className="slate-input tabular-nums"
                placeholder="No limit"
                value={filters.max_amount}
                onChange={(e) => setFilters((f) => ({ ...f, max_amount: e.target.value }))}
              />
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="slate-card h-64 animate-pulse" />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses found"
          description={
            groups.length === 0
              ? 'Create a group first, then start adding shared expenses.'
              : 'Adjust your filters or add a new shared expense.'
          }
          action={
            groups.length > 0 && (
              <button
                onClick={() => {
                  setEditing(null);
                  setShowModal(true);
                }}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" /> Add Expense
              </button>
            )
          }
        />
      ) : (
        <div className="slate-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Expense</th>
                  <th className="px-4 py-3">Group</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Paid By</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.map((e) => (
                  <tr key={e.id} className="transition hover:bg-slate-50/70 dark:hover:bg-navy-800/40">
                    <td className="px-5 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(e.expense_date, tz)}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        onClick={() => setViewing(e)}
                        className="text-left font-semibold text-slate-900 hover:text-emerald-600 dark:text-white dark:hover:text-emerald-400"
                      >
                        {e.title}
                      </button>
                      <p className="text-xs capitalize text-slate-400">
                        {e.split_method} split · {e.allocations.length} people
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{e.group_name}</td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{e.category}</td>
                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-200">{e.paid_by?.full_name}</td>
                    <td className="px-4 py-3.5 text-right">
                      <p className="tabular-nums font-bold text-slate-900 dark:text-white">
                        {formatCurrency(e.amount, e.currency)}
                      </p>
                      {e.currency !== e.group_currency && e.converted_amount && (
                        <p className="tabular-nums text-[11px] text-slate-400">
                          ≈ {formatCurrency(e.converted_amount, e.group_currency)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          onClick={() => {
                            setEditing(e);
                            setShowModal(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-navy-700"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeleting(e)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/20"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-over detail drawer */}
      <ExpenseDetailDrawer
        expense={viewing}
        timezone={tz}
        onClose={() => setViewing(null)}
        onEdit={(exp) => {
          setViewing(null);
          setEditing(exp);
          setShowModal(true);
        }}
        onDelete={(exp) => {
          setViewing(null);
          setDeleting(exp);
        }}
      />

      <ExpenseModal
        open={showModal}
        onClose={() => {
          setShowModal(false);
          setEditing(null);
        }}
        onSaved={loadData}
        onGroupUpdated={loadData}
        groups={groups}
        initialExpense={editing}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Delete expense?"
        message={`Delete "${deleting?.title}"? Group balances will update automatically.`}
        confirmLabel="Delete Expense"
      />
    </Layout>
  );
}
