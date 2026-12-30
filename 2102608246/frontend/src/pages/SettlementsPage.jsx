import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Check, Info, Sparkles, XCircle } from 'lucide-react';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import SettlementModal from '../components/SettlementModal';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateTime } from '../lib/format';

export default function SettlementsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const tz = user?.preferences?.timezone || 'UTC';

  const [statusFilter, setStatusFilter] = useState('');
  const [settlements, setSettlements] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.listAllSettlements({ status: statusFilter || undefined }),
      api.listGroups(),
    ])
      .then(([res, grpRes]) => {
        setSettlements(res.settlements || []);
        const list = grpRes.groups || [];
        setGroups(list);
        if (!selectedGroupId && list[0]?.id) setSelectedGroupId(String(list[0].id));
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const activeGroup = groups.find((g) => String(g.id) === String(selectedGroupId)) || groups[0] || null;

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleComplete = async (id) => {
    try {
      await api.completeSettlement(id);
      toast.success('Settlement marked completed.');
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCancel = async (id) => {
    try {
      await api.cancelSettlement(id);
      toast.info('Pending settlement cancelled.');
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout
      title="Settlements"
      subtitle="Track pending and completed payments across your groups."
      actions={
        groups.length > 0 && (
          <div className="flex items-center gap-2">
            {groups.length > 1 && (
              <select
                aria-label="Select group to settle"
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="slate-input w-auto py-1.5 text-xs"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShowSettleModal(true)}
              className="btn-primary shrink-0 px-3.5 py-2 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" /> Settle Up
            </button>
          </div>
        )
      }
    >
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-navy-900 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>
          Payment records are saved for history — no real bank or card transfer is initiated.
        </span>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {[
          { value: '', label: 'All' },
          { value: 'pending', label: 'Pending' },
          { value: 'completed', label: 'Completed' },
          { value: 'cancelled', label: 'Cancelled' },
        ].map((item) => (
          <button
            key={item.label}
            onClick={() => setStatusFilter(item.value)}
            className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors ${
              statusFilter === item.value
                ? 'border-[#111111] bg-[#111111] text-white dark:border-[#F4F4F5] dark:bg-[#F4F4F5] dark:text-[#111111]'
                : 'border-[#E0E0DC] bg-white text-neutral-600 hover:bg-[#F5F5F3] dark:border-[#2A2A2F] dark:bg-[#161618] dark:text-neutral-300 dark:hover:bg-[#222226]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="slate-card h-48 animate-pulse" />
      ) : settlements.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No settlements found"
          description="Open any group's Balances tab to review simplified payment suggestions and record settlements."
          action={
            <Link to="/groups" className="btn-primary">
              View Groups
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {settlements.map((s) => (
            <div key={s.id} className="slate-card p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={s.status} />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {s.from_user?.full_name} → {s.to_user?.full_name}
                    </span>
                    <Link
                      to={`/groups/${s.group_id}`}
                      className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      {s.group_name}
                    </Link>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {s.payment_method || 'Recorded Payment'} · {formatDateTime(s.created_at, tz)}
                    {s.reference_note ? ` · ${s.reference_note}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                    {formatCurrency(s.amount, s.currency)}
                  </span>
                  {s.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleComplete(s.id)}
                        className="btn-primary px-3 py-1.5 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" /> Complete
                      </button>
                      <button
                        onClick={() => handleCancel(s.id)}
                        className="btn-secondary px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {s.audit_records?.length > 0 && (
                <details className="mt-3 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                  <summary className="cursor-pointer font-semibold text-slate-500 dark:text-slate-400">
                    History ({s.audit_records.length} {s.audit_records.length === 1 ? 'event' : 'events'})
                  </summary>
                  <ul className="mt-2 space-y-1 text-slate-500 dark:text-slate-400">
                    {s.audit_records.map((r) => (
                      <li key={r.id}>
                        <strong className="capitalize">{r.action}</strong> by {r.actor?.full_name} at{' '}
                        {formatDateTime(r.created_at, tz)} {r.note ? `— ${r.note}` : ''}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          ))}
        </div>
      )}

      <SettlementModal
        open={showSettleModal}
        onClose={() => setShowSettleModal(false)}
        onSaved={loadData}
        group={activeGroup}
      />
    </Layout>
  );
}
