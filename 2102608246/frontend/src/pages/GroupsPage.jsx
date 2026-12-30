import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Users } from 'lucide-react';
import Layout from '../components/Layout';
import EmptyState from '../components/EmptyState';
import GroupModal from '../components/GroupModal';
import PendingInvitationsCard from '../components/PendingInvitationsCard';
import StatusBadge from '../components/StatusBadge';
import { api } from '../lib/api';
import { GROUP_CATEGORIES } from '../lib/constants';
import { formatCurrency, getInitials } from '../lib/format';

export default function GroupsPage() {
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const loadGroups = useCallback(() => {
    setLoading(true);
    api
      .listGroups({ search: search.trim() || undefined, category: category || undefined })
      .then((res) => setGroups(res.groups || []))
      .catch(() => setGroups([]))
      .finally(() => setLoading(false));
  }, [search, category]);

  useEffect(() => {
    const timer = setTimeout(loadGroups, 180);
    return () => clearTimeout(timer);
  }, [loadGroups]);

  return (
    <Layout
      title="Groups"
      subtitle="Manage shared travel trips, households, events, dining groups, and teams."
      actions={
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus className="h-4 w-4" /> Create Group
        </button>
      }
    >
      <div className="mb-6">
        <PendingInvitationsCard onChanged={loadGroups} />
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            className="slate-input pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search groups by name or description..."
          />
        </div>
        <select
          className="slate-input sm:w-48"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All Categories</option>
          {GROUP_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="slate-card h-44 animate-pulse" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          icon={Users}
          title={search || category ? 'No matching groups' : 'No groups yet'}
          description="Create a group to track shared expenses, invite members, and simplify settlements."
          action={
            <button onClick={() => setShowCreate(true)} className="btn-primary">
              <Plus className="h-4 w-4" /> Create Group
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => {
            const defNet = g.user_net_by_currency?.[g.default_currency];
            const netMinor = defNet?.net_balance_minor || 0;
            const totalSpend = g.total_spend_by_currency?.[g.default_currency]?.amount || '0';

            return (
              <Link
                key={g.id}
                to={`/groups/${g.id}`}
                className="slate-card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 dark:hover:border-emerald-500/50"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-navy-800 dark:text-slate-300">
                      {g.category}
                    </span>
                    <StatusBadge status={g.viewer_role} />
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-slate-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-400">
                    {g.name}
                  </h3>
                  {g.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">
                      {g.description}
                    </p>
                  )}
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2.5">
                      {g.members?.length > 0 && (
                        <div className="flex -space-x-2">
                          {g.members.slice(0, 4).map((m) => (
                            <span
                              key={m.user_id}
                              title={m.full_name}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#111111] text-[9px] font-bold text-white dark:border-[#161618] dark:bg-[#E4E4E7] dark:text-[#111111]"
                            >
                              {getInitials(m.full_name)}
                            </span>
                          ))}
                          {g.members.length > 4 && (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-neutral-200 text-[9px] font-bold text-neutral-700 dark:border-[#161618] dark:bg-[#2A2A2F] dark:text-neutral-200">
                              +{g.members.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                      <span>
                        {g.member_count} {g.member_count === 1 ? 'member' : 'members'} · {g.expense_count}{' '}
                        {g.expense_count === 1 ? 'expense' : 'expenses'}
                      </span>
                    </div>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {g.default_currency}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-baseline justify-between">
                    <span className="text-xs text-slate-400">
                      Spent{' '}
                      <strong className="tabular-nums text-slate-700 dark:text-slate-200">
                        {formatCurrency(totalSpend, g.default_currency)}
                      </strong>
                    </span>
                    <span
                      className={`tabular-nums text-sm font-bold ${
                        netMinor > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : netMinor < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {netMinor === 0
                        ? 'Settled'
                        : `${netMinor > 0 ? '+' : ''}${formatCurrency(
                            defNet.net_balance,
                            g.default_currency
                          )}`}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <GroupModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSaved={(created) => {
          if (created?.id) {
            navigate(`/groups/${created.id}`, {
              state: created.invite_links?.length ? { inviteLinks: created.invite_links } : undefined,
            });
          } else {
            loadGroups();
          }
        }}
      />
    </Layout>
  );
}
