import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Receipt,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, resolveMediaUrl } from '../lib/api';
import { getInitials } from '../lib/format';
import BrandMark from './BrandMark';
import CommandSearch from './CommandSearch';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/groups', label: 'Groups', icon: Users },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/settlements', label: 'Settlements', icon: ArrowLeftRight },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/assistant', label: 'Slate AI', icon: Sparkles },
];

const SECONDARY_ITEMS = [
  { to: '/api-keys', label: 'API Keys', icon: KeyRound },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
];

let lastBadgeFetchAt = 0;
let cachedBadgeCounts = { unread: 0, invites: 0 };
const BADGE_CACHE_TTL_MS = 30000;

export default function Layout({ children, title, subtitle, actions }) {
  const { user, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(cachedBadgeCounts.unread);
  const [inviteCount, setInviteCount] = useState(cachedBadgeCounts.invites);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar_url]);

  const refreshUnread = useCallback((force = false) => {
    const now = Date.now();
    if (!force && lastBadgeFetchAt > 0 && now - lastBadgeFetchAt < BADGE_CACHE_TTL_MS) {
      setUnreadCount(cachedBadgeCounts.unread);
      setInviteCount(cachedBadgeCounts.invites);
      return;
    }
    lastBadgeFetchAt = now;
    api
      .listNotifications(true)
      .then((res) => {
        const count = res.unread_count || 0;
        cachedBadgeCounts = { ...cachedBadgeCounts, unread: count };
        setUnreadCount(count);
      })
      .catch(() => {});
    api
      .listMyInvitations()
      .then((res) => {
        const count = res.total || 0;
        cachedBadgeCounts = { ...cachedBadgeCounts, invites: count };
        setInviteCount(count);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshUnread(false);
  }, [location.pathname, refreshUnread]);

  useEffect(() => {
    const onForceRefresh = () => refreshUnread(true);
    window.addEventListener('slate:notifications-updated', onForceRefresh);
    return () => window.removeEventListener('slate:notifications-updated', onForceRefresh);
  }, [refreshUnread]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = async () => {
    lastBadgeFetchAt = 0;
    cachedBadgeCounts = { unread: 0, invites: 0 };
    await logout();
    navigate('/login');
  };

  const renderNavLink = (item) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={() => setSidebarOpen(false)}
        className={({ isActive }) =>
          `flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors ${
            isActive
              ? 'bg-[#E9E9E4] text-[#111111] dark:bg-[#222226] dark:text-white'
              : 'text-neutral-600 hover:bg-[#ECECE7] hover:text-[#111111] dark:text-neutral-400 dark:hover:bg-[#1C1C1F] dark:hover:text-[#F4F4F5]'
          }`
        }
      >
        <span className="flex items-center gap-2.5">
          <Icon className="h-[16px] w-[16px] stroke-[1.9]" />
          <span>{item.label}</span>
        </span>
        {item.to === '/notifications' && unreadCount > 0 && (
          <span className="rounded-md bg-[#111111] px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#111111]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
        {item.to === '/groups' && inviteCount > 0 && (
          <span
            className="rounded-md bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
            title={`${inviteCount} pending group invitation(s)`}
          >
            {inviteCount}
          </span>
        )}
      </NavLink>
    );
  };

  const themeOptions = [
    { id: 'light', icon: Sun, label: 'Light' },
    { id: 'dark', icon: Moon, label: 'Dark' },
    { id: 'system', icon: Monitor, label: 'System' },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-4">
        <Link to="/dashboard" onClick={() => setSidebarOpen(false)}>
          <BrandMark size={28} />
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-neutral-500 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 pb-4">
        <div className="space-y-0.5">{NAV_ITEMS.map(renderNavLink)}</div>
        <div className="border-t border-[#E3E3DE] pt-4 dark:border-[#242428]">
          <p className="mb-1.5 px-3 text-[10.5px] font-medium uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
            Workspace
          </p>
          <div className="space-y-0.5">{SECONDARY_ITEMS.map(renderNavLink)}</div>
        </div>
      </nav>

      <div className="space-y-2.5 border-t border-[#E3E3DE] p-2.5 dark:border-[#242428]">
        {/* 3-way Light / Dark / System switcher */}
        <div
          className="grid grid-cols-3 gap-0.5 rounded-lg border border-[#E3E3DE] bg-[#E9E9E4]/60 p-0.5 dark:border-[#26262A] dark:bg-[#19191C]"
          role="group"
          aria-label="Color theme"
        >
          {themeOptions.map((opt) => {
            const OptIcon = opt.icon;
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                title={`${opt.label} mode`}
                className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-white text-[#111111] shadow-sm dark:bg-[#2A2A2F] dark:text-white'
                    : 'text-neutral-500 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                <OptIcon className="h-3 w-3" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          {user?.avatar_url && !avatarFailed ? (
            <img
              src={resolveMediaUrl(user.avatar_url)}
              alt={user.full_name}
              onError={() => setAvatarFailed(true)}
              className="h-8 w-8 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#111111] text-[11px] font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#111111]">
              {getInitials(user?.full_name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-[#111111] dark:text-white">
              {user?.full_name}
            </p>
            <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
              {user?.username ? `@${user.username} · ` : ''}
              {user?.preferred_currency}
            </p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-[#E5E5E0] hover:text-red-600 dark:hover:bg-[#242428] dark:hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F7F5] dark:bg-[#0E0E10]">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[#E5E5E2] bg-[#F2F2EE] dark:border-[#232327] dark:bg-[#111113] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-60 border-r border-[#E5E5E2] bg-[#F2F2EE] shadow-elevated dark:border-[#232327] dark:bg-[#111113]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#E5E5E2] bg-[#F7F7F5]/90 px-4 backdrop-blur-md dark:border-[#232327] dark:bg-[#0E0E10]/90 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#DCDCD8] p-1.5 text-neutral-600 lg:hidden dark:border-[#2E2E33] dark:text-neutral-300"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              onClick={() => setSearchOpen(true)}
              className="flex w-44 items-center justify-between gap-2 rounded-lg border border-[#E0E0DC] bg-white px-3 py-1.5 text-xs text-neutral-500 transition-colors hover:border-[#C8C8C2] sm:w-72 dark:border-[#28282C] dark:bg-[#161618] dark:text-neutral-400 dark:hover:border-[#3A3A40]"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Search groups &amp; expenses...</span>
              </span>
              <kbd className="hidden rounded border border-[#E0E0DC] bg-[#F7F7F5] px-1.5 py-0.5 text-[10px] font-medium text-neutral-500 sm:inline dark:border-[#323237] dark:bg-[#1E1E22] dark:text-neutral-400">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/notifications"
              className="relative rounded-lg border border-[#E0E0DC] bg-white p-1.5 text-neutral-600 transition-colors hover:bg-[#F2F2EE] dark:border-[#28282C] dark:bg-[#161618] dark:text-neutral-300 dark:hover:bg-[#1E1E22]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-red-600" />
              )}
            </Link>
            <Link
              to="/assistant"
              className="hidden items-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] transition-colors hover:bg-[#F2F2EE] sm:inline-flex dark:border-[#2E2E33] dark:bg-[#161618] dark:text-[#F4F4F5] dark:hover:bg-[#1E1E22]"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Ask Slate AI
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {(title || actions) && (
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                {title && (
                  <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
                )}
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
            </div>
          )}
          {children}
        </main>
      </div>

      <CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
