import React from 'react';
import {
  PenLine,
  Clock,
  Sparkles,
  BarChart3,
  Search,
  Settings,
  Menu,
  X,
  Cpu,
  LogOut,
  User,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const NAV_ITEMS = [
  { id: 'today', label: "Today's Entry", icon: PenLine },
  { id: 'timeline', label: 'Activity Timeline', icon: Clock },
  { id: 'summaries', label: 'AI Summaries', icon: Sparkles },
  { id: 'analytics', label: 'Mood & Analytics', icon: BarChart3 },
  { id: 'search', label: 'Search & Memory', icon: Search },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function NavRail({
  activeTab,
  onSelectTab,
  aiMode,
  hasApiKey,
  mobileOpen,
  setMobileOpen,
  entryCount,
  session,
  onSignOut,
}) {
  const isLive = aiMode === 'live' && Boolean(hasApiKey?.trim());

  const railContent = (
    <div className="flex flex-col h-full justify-between py-6 px-3">
      <div>
        {/* Brand Mark */}
        <div className="flex items-center justify-between px-2.5 mb-8">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F5B742]/15 border border-[#F5B742]/40 flex items-center justify-center text-[#F5B742]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <span className="font-serif text-xl tracking-tight text-[#F3F4F6] block leading-none">
                Smriti
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#9CA3AF]">
                Editorial AI
              </span>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1D212B]"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors relative ${
                  active
                    ? 'text-[#F3F4F6] bg-[#1D212B] border border-[#262B36]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#171A21] border border-transparent'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#F5B742]"
                  />
                )}
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#F5B742]' : 'text-[#9CA3AF]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'search' && (
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#0F1115] border border-[#262B36] text-[#9CA3AF]">
                    ⌘K
                  </kbd>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Engine Status + Active User & Sign Out */}
      <div className="px-2 space-y-2.5">
        <button
          onClick={() => {
            onSelectTab('settings');
            setMobileOpen(false);
          }}
          className="w-full text-left p-3 rounded-xl bg-[#171A21] border border-[#262B36] hover:border-[#F5B742]/40 transition-colors"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5">
              <Cpu className="w-3 h-3" /> AI Engine
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                isLive ? 'bg-[#4ECDC4]' : 'bg-[#F5B742]'
              }`}
            />
          </div>
          <p className="text-xs font-medium text-[#F3F4F6]">
            {isLive ? 'Gemini Live Mode' : 'Smart Demo Mode'}
          </p>
          <p className="font-mono text-[11px] text-[#9CA3AF] mt-0.5">
            {entryCount} private {entryCount === 1 ? 'entry' : 'entries'}
          </p>
        </button>

        {session && (
          <div className="p-2.5 rounded-xl bg-[#171A21]/70 border border-[#262B36] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#1D212B] border border-[#262B36] flex items-center justify-center text-[#4ECDC4] shrink-0">
                <User className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#F3F4F6] truncate">
                  {session.name}
                </p>
                <p className="font-mono text-[10px] text-[#9CA3AF] truncate">
                  {session.isGuest ? 'Guest Demo' : session.email}
                </p>
              </div>
            </div>
            <button
              onClick={onSignOut}
              className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#FF6B6B] hover:bg-[#1D212B] transition-colors shrink-0"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-30 h-14 bg-[#0F1115]/90 backdrop-blur-md border-b border-[#262B36] px-4 flex items-center justify-between no-print">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-lg text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#171A21]"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-serif text-xl text-[#F3F4F6]">Smriti</span>
        </div>
        <button
          onClick={() => onSelectTab('settings')}
          className={`font-mono text-[11px] px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
            isLive
              ? 'text-[#4ECDC4] border-[#4ECDC4]/30 bg-[#4ECDC4]/10'
              : 'text-[#F5B742] border-[#F5B742]/30 bg-[#F5B742]/10'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isLive ? 'bg-[#4ECDC4]' : 'bg-[#F5B742]'
            }`}
          />
          {isLive ? 'Live Mode' : 'Demo Mode Active'}
        </button>
      </div>

      {/* Desktop Left Rail */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-[#262B36] bg-[#0F1115] h-screen sticky top-0 no-print">
        {railContent}
      </aside>

      {/* Mobile Slide-Over Rail */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="lg:hidden fixed top-0 left-0 bottom-0 w-64 z-50 bg-[#0F1115] border-r border-[#262B36]"
            >
              {railContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
