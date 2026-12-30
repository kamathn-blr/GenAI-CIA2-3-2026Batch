import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, CheckCircle2, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

export default function RemoveMemberModal({
  open,
  onClose,
  group,
  member,
  isSelf = false,
  onRemoved,
  onSettleRequested,
}) {
  const toast = useToast();
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [targetUserId, setTargetUserId] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const otherMembers = (group?.members || []).filter(
    (m) => member && m.user_id !== member.user_id
  );

  useEffect(() => {
    if (!open || !group?.id || !member?.user_id) return;
    setError('');
    setImpact(null);
    setBusyAction('');
    setLoading(true);
    setTargetUserId(otherMembers[0]?.user_id ? String(otherMembers[0].user_id) : '');

    api
      .getMemberImpact(group.id, member.user_id)
      .then((res) => setImpact(res))
      .catch((err) => setError(err.message || 'Could not check member balances.'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group?.id, member?.user_id]);

  if (!member) return null;

  const handleDirectRemove = async () => {
    setError('');
    setBusyAction('remove');
    try {
      const res = await api.removeMember(group.id, member.user_id);
      toast.success(res.message || `${member.full_name} removed from group.`);
      onRemoved?.({ leftGroup: isSelf });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not remove member.');
    } finally {
      setBusyAction('');
    }
  };

  const handleReassignAndRemove = async () => {
    if (!targetUserId) {
      setError('Select a member to reassign bills to.');
      return;
    }
    setError('');
    setBusyAction('reassign');
    try {
      const res = await api.reassignAndRemoveMember(group.id, member.user_id, {
        target_user_id: Number(targetUserId),
        remove_after: true,
      });
      toast.success(res.message || `Reassigned bills and removed ${member.full_name}.`);
      onRemoved?.({ leftGroup: isSelf, group: res });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not reassign and remove member.');
    } finally {
      setBusyAction('');
    }
  };

  const handleOpenSettle = () => {
    const first = impact?.unsettled_currencies?.[0];
    if (!first) return;
    const netMinor = first.net_balance_minor;
    const absAmount = first.net_balance.replace(/^-/, '');
    const fallbackOther = otherMembers[0]?.user_id;
    onClose();
    onSettleRequested?.({
      currency: first.currency,
      amount: absAmount,
      from_user_id: netMinor < 0 ? member.user_id : fallbackOther,
      to_user_id: netMinor > 0 ? member.user_id : fallbackOther,
      reference_note: `Clearing balance before removing ${member.full_name}`,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isSelf ? 'Leave Group' : `Remove ${member.full_name}`}
      subtitle={
        member.is_guest
          ? 'Guest member'
          : member.email || 'Group member'
      }
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
            Checking bills and balances...
          </div>
        )}

        {!loading && impact && !impact.has_unsettled_balance && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-semibold">Balance is completely settled</p>
                <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80">
                  {impact.expense_count > 0
                    ? `${member.full_name} appears in ${impact.expense_count} historical expense(s), but owes/is owed nothing. Safe to remove.`
                    : `${member.full_name} has no expenses or unsettled balances in this group.`}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={Boolean(busyAction)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={handleDirectRemove}
                disabled={Boolean(busyAction)}
              >
                <Trash2 className="h-4 w-4" />
                {busyAction === 'remove'
                  ? 'Removing...'
                  : isSelf
                  ? 'Leave Group'
                  : 'Remove Member'}
              </button>
            </div>
          </div>
        )}

        {!loading && impact && impact.has_unsettled_balance && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {member.full_name} has unsettled split bill(s)
                </p>
                <p className="text-xs text-amber-800/90 dark:text-amber-300/90">
                  Before removing, either <strong>reassign their bills to someone else</strong> or{' '}
                  <strong>clear/settle their balance</strong> first.
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {impact.unsettled_currencies.map((u) => (
                    <span
                      key={u.currency}
                      className={`tabular-nums rounded-md px-2 py-0.5 text-xs font-bold ${
                        u.net_balance_minor > 0
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                      }`}
                    >
                      {u.net_balance_minor > 0 ? 'Owed ' : 'Owes '}
                      {formatCurrency(u.net_balance.replace(/^-/, ''), u.currency)}
                    </span>
                  ))}
                  <span className="rounded-md bg-white/80 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-black/25 dark:text-amber-200">
                    {impact.expense_count} expense(s)
                  </span>
                </div>
              </div>
            </div>

            {/* Option 1: Reassign bills to someone else */}
            {otherMembers.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#111113]">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <RefreshCw className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Option 1: Change / reassign bills to someone else
                </p>
                <p className="mb-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Moves all of {member.full_name}&apos;s paid bills &amp; split shares to the selected member, then removes {member.full_name}.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="slate-input flex-1 py-1.5 text-xs"
                  >
                    {otherMembers.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name}
                        {m.is_placeholder ? ` (${m.is_guest ? 'Guest' : 'Unregistered'})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleReassignAndRemove}
                    disabled={Boolean(busyAction)}
                    className="btn-primary shrink-0 px-3 py-1.5 text-xs"
                  >
                    {busyAction === 'reassign' ? 'Reassigning...' : 'Reassign & Remove'}
                  </button>
                </div>
              </div>
            )}

            {/* Option 2: Clear / settle balance first */}
            {onSettleRequested && (
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-[#161618]">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Option 2: Clear / settle the bill first
                </p>
                <p className="mb-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Record a settlement payment to bring {member.full_name}&apos;s balance to zero, then remove them.
                </p>
                <button
                  type="button"
                  onClick={handleOpenSettle}
                  className="btn-secondary w-full py-1.5 text-xs"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Settle Balance Now
                </button>
              </div>
            )}

            <div className="flex justify-end">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={Boolean(busyAction)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
