"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck, MailOpen } from "lucide-react";
import { EmptyState } from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import type { NotificationListResult } from "@/lib/notifications/notification-service";
import type { NotificationRow } from "@/types/database";

export function NotificationsPanel({
  initialResult,
}: {
  initialResult: NotificationListResult;
}) {
  const { pushToast } = useToast();
  const [notifications, setNotifications] = React.useState<NotificationRow[]>(
    initialResult.notifications,
  );
  const [unreadCount, setUnreadCount] = React.useState(
    initialResult.unreadCount,
  );
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [markingAll, setMarkingAll] = React.useState(false);

  const visibleItems = React.useMemo(
    () =>
      unreadOnly
        ? notifications.filter((n) => n.read_at === null)
        : notifications,
    [notifications, unreadOnly],
  );

  async function toggleRead(item: NotificationRow) {
    const nextRead = item.read_at === null;
    const prevNotifications = notifications;
    const prevUnreadCount = unreadCount;
    const optimisticReadAt = nextRead ? new Date().toISOString() : null;

    // Optimistic UI: update notification state and unread counter immediately
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === item.id ? { ...n, read_at: optimisticReadAt } : n,
      ),
    );
    setUnreadCount((c) => Math.max(0, c + (nextRead ? -1 : 1)));
    setBusyId(item.id);

    try {
      const res = await fetch(`/api/v1/notifications/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ read: nextRead }),
      });
      const payload = (await res.json()) as {
        notification?: NotificationRow;
      };
      if (!res.ok || !payload.notification) {
        setNotifications(prevNotifications);
        setUnreadCount(prevUnreadCount);
        pushToast({ title: "Could not update notification", tone: "error" });
        return;
      }

      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? payload.notification! : n)),
      );
    } catch {
      setNotifications(prevNotifications);
      setUnreadCount(prevUnreadCount);
      pushToast({ title: "Network error", tone: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    const prevNotifications = notifications;
    const prevUnreadCount = unreadCount;
    const now = new Date().toISOString();

    // Optimistic UI: mark all notifications read immediately before server response
    setNotifications((prev) =>
      prev.map((n) => (n.read_at ? n : { ...n, read_at: now })),
    );
    setUnreadCount(0);
    setMarkingAll(true);

    try {
      const res = await fetch("/api/v1/notifications", { method: "PATCH" });
      if (!res.ok) {
        setNotifications(prevNotifications);
        setUnreadCount(prevUnreadCount);
        pushToast({ title: "Could not mark all read", tone: "error" });
        return;
      }
      pushToast({ title: "All notifications marked read", tone: "info" });
    } catch {
      setNotifications(prevNotifications);
      setUnreadCount(prevUnreadCount);
      pushToast({ title: "Network error", tone: "error" });
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--ww-accent)]" aria-hidden="true" />
              Notifications
            </CardTitle>
            <Badge variant={unreadCount > 0 ? "warning" : "neutral"}>
              {unreadCount} unread
            </Badge>
          </div>
          <CardDescription>
            Idempotent alerts generated when deterministic rules detect unusual usage.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={unreadOnly ? "secondary" : "outline"}
            size="sm"
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly((v) => !v)}
          >
            Unread only
          </Button>
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={markingAll}
              onClick={() => void handleMarkAllRead()}
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </Button>
          ) : null}
        </div>
      </CardHeader>

      <CardContent>
        {visibleItems.length === 0 ? (
          <EmptyState
            title={
              unreadOnly ? "No unread notifications" : "No notifications yet"
            }
            description="Alerts appear automatically when a verified bill triggers an anomaly check."
          />
        ) : (
          <ul className="space-y-2.5">
            {visibleItems.map((item) => {
              const isUnread = item.read_at === null;
              return (
                <li
                  key={item.id}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-start sm:justify-between ${
                    isUnread
                      ? "border-[var(--ww-accent)]/40 bg-[var(--ww-surface-elevated)]"
                      : "border-[var(--border)] bg-[var(--ww-bg)]"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ww-text)]">
                        {item.title}
                      </span>
                      <Badge variant={isUnread ? "info" : "neutral"}>
                        {isUnread ? "Unread" : "Read"}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--ww-text-muted)]">
                      {item.message}
                    </p>
                    <div className="pt-1">
                      <Link
                        href="/anomalies"
                        className="text-xs font-medium text-[var(--ww-accent)] hover:underline"
                      >
                        Inspect anomaly details
                      </Link>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => void toggleRead(item)}
                  >
                    <MailOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    {isUnread ? "Mark read" : "Mark unread"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
