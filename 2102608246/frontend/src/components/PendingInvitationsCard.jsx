import React, { useCallback, useEffect, useState } from 'react';
import { Check, Mail, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../lib/format';

export default function PendingInvitationsCard({ onChanged, compact = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const tz = user?.preferences?.timezone || 'UTC';

  const [invitations, setInvitations] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    api
      .listMyInvitations()
      .then((res) => setInvitations(res.invitations || []))
      .catch(() => setInvitations([]));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener('slate:notifications-updated', load);
    return () => window.removeEventListener('slate:notifications-updated', load);
  }, [load]);

  if (invitations.length === 0) return null;

  const handleAccept = async (inv) => {
    setBusyId(inv.id);
    try {
      await api.acceptInvitationById(inv.id);
      toast.success(`Joined "${inv.group_name}"!`);
      setInvitations((prev) => prev.filter((item) => item.id !== inv.id));
      window.dispatchEvent(new Event('slate:notifications-updated'));
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not accept invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (inv) => {
    setBusyId(inv.id);
    try {
      await api.declineInvitationById(inv.id);
      toast.info(`Declined invitation to "${inv.group_name}".`);
      setInvitations((prev) => prev.filter((item) => item.id !== inv.id));
      window.dispatchEvent(new Event('slate:notifications-updated'));
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not decline invitation.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-emerald-200 bg-emerald-50/80 dark:border-emerald-500/30 dark:bg-emerald-500/10 ${
        compact ? 'p-3.5' : 'p-4'
      }`}
    >
      <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-200">
        <Mail className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        Pending Group Invitations ({invitations.length})
      </div>
      <div className="space-y-2">
        {invitations.map((inv) => (
          <div
            key={inv.id}
            className="flex flex-col justify-between gap-2.5 rounded-xl border border-emerald-200/80 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center dark:border-emerald-500/20 dark:bg-navy-900"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {inv.group_name}
                <span className="ml-2 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-navy-800 dark:text-slate-300">
                  {inv.group_category} · {inv.default_currency}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Invited by <strong>{inv.invited_by_name}</strong> · Expires {formatDate(inv.expires_at, tz)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => handleAccept(inv)}
                disabled={busyId === inv.id}
                className="btn-primary px-3 py-1.5 text-xs"
              >
                <Check className="h-3.5 w-3.5" /> Accept
              </button>
              <button
                type="button"
                onClick={() => handleDecline(inv)}
                disabled={busyId === inv.id}
                className="btn-secondary px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400"
              >
                <X className="h-3.5 w-3.5" /> Decline
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
