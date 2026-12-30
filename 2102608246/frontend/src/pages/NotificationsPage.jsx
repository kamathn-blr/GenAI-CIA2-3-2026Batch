import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import Layout from '../components/Layout';
import EmptyState from '../components/EmptyState';
import PendingInvitationsCard from '../components/PendingInvitationsCard';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatRelativeTime } from '../lib/format';

export default function NotificationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const tz = user?.preferences?.timezone || 'UTC';

  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filterUnread, setFilterUnread] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api
      .listNotifications(filterUnread)
      .then((res) => {
        setItems(res.notifications || []);
        setUnreadCount(res.unread_count || 0);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterUnread]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      window.dispatchEvent(new Event('slate:notifications-updated'));
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const markAll = async () => {
    try {
      await api.markAllNotificationsRead();
      window.dispatchEvent(new Event('slate:notifications-updated'));
      toast.success('All notifications marked as read.');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout
      title="Notifications"
      subtitle={`${unreadCount} unread notification(s).`}
      actions={
        <div className="flex gap-2">
          <button
            onClick={() => setFilterUnread((v) => !v)}
            className="btn-secondary text-xs"
          >
            {filterUnread ? 'Show All' : 'Unread Only'}
          </button>
          <button
            onClick={markAll}
            disabled={unreadCount === 0}
            className="btn-primary text-xs"
          >
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </button>
        </div>
      }
    >
      <div className="mb-5">
        <PendingInvitationsCard onChanged={load} compact />
      </div>

      {loading ? (
        <div className="slate-card h-40 animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="All caught up"
          description="You will be notified here about group invitations, new expenses, edits, and settlements."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <div
              key={n.id}
              className={`slate-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                !n.is_read ? 'border-l-4 border-l-emerald-500' : 'opacity-80'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                  {!n.is_read && (
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  )}
                </div>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {formatDateTime(n.created_at, tz)} · {formatRelativeTime(n.created_at)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {n.link && (
                  <Link to={n.link} className="btn-secondary px-3 py-1.5 text-xs">
                    Open
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
