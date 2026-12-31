import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Lightbulb,
  ListTodo,
  Zap,
  Loader2,
  X,
  AlertCircle,
  FileText,
  MessageCircleQuestion,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

function SummarySkeleton() {
  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-[#1D212B]/60 border border-[#262B36] space-y-2.5">
        <div className="h-2.5 w-20 rounded skeleton-shimmer" />
        <div className="h-3.5 w-full rounded skeleton-shimmer" />
        <div className="h-3.5 w-4/5 rounded skeleton-shimmer" />
      </div>
      <div className="p-4 rounded-xl bg-[#1D212B]/60 border border-[#262B36] space-y-2.5">
        <div className="flex justify-between">
          <div className="h-2.5 w-24 rounded skeleton-shimmer" />
          <div className="h-3 w-10 rounded skeleton-shimmer" />
        </div>
        <div className="h-4 w-36 rounded skeleton-shimmer" />
        <div className="h-1.5 w-full rounded-full skeleton-shimmer" />
      </div>
      <div className="flex gap-2">
        <div className="h-6 w-16 rounded-md skeleton-shimmer" />
        <div className="h-6 w-20 rounded-md skeleton-shimmer" />
        <div className="h-6 w-14 rounded-md skeleton-shimmer" />
      </div>
      <div className="p-4 rounded-xl bg-[#1D212B]/60 border border-[#262B36] space-y-2">
        <div className="h-2.5 w-16 rounded skeleton-shimmer" />
        <div className="h-3 w-full rounded skeleton-shimmer" />
        <div className="h-3 w-5/6 rounded skeleton-shimmer" />
      </div>
    </div>
  );
}

export default function CompanionDrawer({
  draft,
  summary,
  onGenerateSummary,
  isSummarizing,
  summaryError,
  mobileOpen,
  onCloseMobile,
}) {
  const [checkedTasks, setCheckedTasks] = useState({});
  const [viewMode, setViewMode] = useState('distilled'); // 'distilled' | 'raw'

  // Real-time lightweight heuristics while user is typing
  const liveInsights = useMemo(() => {
    const text = draft.content || '';
    const suggestions = [];
    if (!text.trim()) {
      suggestions.push('Start with 2–3 rough bullet points. Smriti will structure them.');
      suggestions.push('Tag your focus areas (Coding, Study, Fitness) for time-distribution charts.');
      return suggestions;
    }
    if (/need to|todo|tomorrow|must|finish|submit|email/i.test(text)) {
      suggestions.push('Action item detected — I will extract this into Pending Tasks.');
    }
    if (/tired|drained|late|stuck|exhausted|429/i.test(text)) {
      suggestions.push('Fatigue signal noticed — consider logging what caused the energy dip.');
    }
    if (/learned|realized|clicked|insight|because/i.test(text)) {
      suggestions.push('Key learning captured — ready to highlight in your summary.');
    }
    if (suggestions.length === 0) {
      suggestions.push('Good momentum. Click "Generate Daily Summary" whenever you’re ready.');
    }
    return suggestions;
  }, [draft.content]);

  const toggleTask = (idx) => {
    setCheckedTasks((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const drawerBody = (
    <div className="flex flex-col h-full p-5 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#F5B742]" />
          <h2 className="font-serif text-xl text-[#F3F4F6]">AI Companion</h2>
        </div>
        {onCloseMobile && (
          <button
            onClick={onCloseMobile}
            className="xl:hidden p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#F3F4F6]"
            aria-label="Close AI drawer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Primary CTA */}
      <button
        onClick={onGenerateSummary}
        disabled={isSummarizing || draft.content.trim().length === 0}
        className={`w-full py-2.5 px-3.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all mb-1.5 ${
          draft.content.trim().length > 0 && !isSummarizing
            ? 'bg-[#F5B742] hover:bg-[#f7c564] text-[#0F1115] shadow-lg shadow-[#F5B742]/20'
            : 'bg-[#F5B742]/30 text-[#0F1115]/60 cursor-not-allowed'
        }`}
      >
        {isSummarizing ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          <Sparkles className="w-4 h-4 shrink-0" />
        )}
        <span className="truncate">{isSummarizing ? 'Synthesizing...' : 'Generate Daily Summary'}</span>
      </button>
      <p className="text-center font-mono text-[10px] text-[#9CA3AF]/80 mb-4">
        Shortcut: <kbd className="px-1 py-0.5 rounded bg-[#0F1115] border border-[#262B36] text-[#9CA3AF]">Ctrl/Cmd + Enter</kbd>
      </p>

      {summaryError && (
        <div className="mb-4 p-3 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/40 text-xs text-[#FF6B6B] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{summaryError}</span>
        </div>
      )}

      {/* Live Companion Suggestions */}
      <div className="mb-4 p-3.5 rounded-xl bg-[#0F1115]/70 border border-[#262B36]">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF] block mb-2">
          Live Signals
        </span>
        <ul className="space-y-2">
          {liveInsights.map((tip, idx) => (
            <li key={idx} className="text-xs text-[#9CA3AF] flex items-start gap-2 leading-relaxed">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ECDC4] mt-1.5 shrink-0" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Shimmer Loading State */}
      {isSummarizing ? (
        <SummarySkeleton />
      ) : summary ? (
        <div className="space-y-4">
          {/* Raw vs. Distilled Comparison Toggle */}
          <div className="p-1 rounded-xl bg-[#0F1115] border border-[#262B36] grid grid-cols-2 gap-1">
            {[
              { id: 'distilled', label: 'AI Distilled', icon: Sparkles },
              { id: 'raw', label: 'Raw Entry', icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setViewMode(tab.id)}
                  className={`relative py-1.5 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    active ? 'text-[#0F1115]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="summary-mode-pill"
                      className="absolute inset-0 rounded-lg bg-[#F5B742]"
                      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    />
                  )}
                  <Icon className="w-3 h-3 relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {viewMode === 'raw' ? (
              <motion.div
                key="raw-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
                className="p-4 rounded-xl bg-[#0F1115]/90 border border-[#262B36]"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                    Unstructured Source
                  </span>
                  <span className="font-mono text-[10px] text-[#9CA3AF]">
                    {draft.content.trim().split(/\s+/).length} words
                  </span>
                </div>
                <p className="text-xs text-[#F3F4F6]/80 whitespace-pre-line leading-relaxed font-mono">
                  {draft.content || 'No raw text entered yet.'}
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="distilled-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
                className="space-y-3.5"
              >
                {/* TL;DR */}
                <div className="p-4 rounded-xl bg-[#1D212B]/80 border border-[#262B36]">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#F5B742] block mb-1.5">
                    2-Line TL;DR
                  </span>
                  <p className="text-xs sm:text-[13px] text-[#F3F4F6] leading-relaxed whitespace-pre-line">
                    {summary.tldr}
                  </p>
                </div>

                {/* Mood & Energy Score */}
                <div className="p-4 rounded-xl bg-[#1D212B]/80 border border-[#262B36]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1">
                      <Zap className="w-3 h-3 text-[#F5B742]" /> Mood & Energy
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#F5B742]">
                      {summary.energyScore}/10
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#F3F4F6] mb-2.5">
                    {summary.mood}
                  </p>
                  <div className="w-full h-1.5 rounded-full bg-[#0F1115] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${(summary.energyScore / 10) * 100}%`,
                        backgroundColor:
                          summary.energyScore >= 7
                            ? '#4ECDC4'
                            : summary.energyScore >= 5
                            ? '#F5B742'
                            : '#FF6B6B',
                      }}
                    />
                  </div>
                </div>

                {/* Auto Tags */}
                {summary.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {summary.tags.map((tag) => (
                      <span
                        key={tag}
                        className="font-mono text-[11px] px-2.5 py-1 rounded-md bg-[#0F1115] border border-[#262B36] text-[#4ECDC4]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Wins */}
                {summary.wins?.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#1D212B]/60 border border-[#262B36]">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#4ECDC4] flex items-center gap-1.5 mb-2">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Wins
                    </span>
                    <ul className="space-y-1.5">
                      {summary.wins.map((w, i) => (
                        <li key={i} className="text-xs text-[#F3F4F6]/90 leading-relaxed">
                          • {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Learnings */}
                {summary.learnings?.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#1D212B]/60 border border-[#262B36]">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#F5B742] flex items-center gap-1.5 mb-2">
                      <Lightbulb className="w-3.5 h-3.5" /> Learnings
                    </span>
                    <ul className="space-y-1.5">
                      {summary.learnings.map((l, i) => (
                        <li key={i} className="text-xs text-[#F3F4F6]/90 leading-relaxed">
                          • {l}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Pending Tasks */}
                {summary.pendingTasks?.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#1D212B]/60 border border-[#262B36]">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#FF6B6B] flex items-center gap-1.5 mb-2">
                      <ListTodo className="w-3.5 h-3.5" /> Pending Tasks
                    </span>
                    <ul className="space-y-2">
                      {summary.pendingTasks.map((t, i) => (
                        <li key={i}>
                          <label className="flex items-start gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(checkedTasks[i])}
                              onChange={() => toggleTask(i)}
                              className="mt-0.5 accent-[#F5B742] rounded"
                            />
                            <span
                              className={`leading-relaxed ${
                                checkedTasks[i]
                                  ? 'line-through text-[#9CA3AF]'
                                  : 'text-[#F3F4F6]/90'
                              }`}
                            >
                              {t}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* AI Follow-Up Reflection Prompt */}
                {summary.followUpQuestion && (
                  <div className="p-4 rounded-xl bg-[#F5B742]/10 border border-[#F5B742]/30">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#F5B742] flex items-center gap-1.5 mb-1.5">
                      <MessageCircleQuestion className="w-3.5 h-3.5" /> Reflection Prompt
                    </span>
                    <p className="text-xs text-[#F3F4F6] italic leading-relaxed">
                      “{summary.followUpQuestion}”
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 border border-dashed border-[#262B36] rounded-2xl">
          <Sparkles className="w-6 h-6 text-[#9CA3AF]/50 mb-2" />
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Write your thoughts in the editor, then click{' '}
            <span className="text-[#F5B742]">Generate Daily Summary</span> (or press{' '}
            <kbd className="font-mono text-[10px] px-1 py-0.5 rounded bg-[#0F1115] border border-[#262B36]">
              ⌘↵
            </kbd>
            ) to extract your TL;DR, mood score, wins, and tasks.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Frosted Glass Drawer */}
      <aside className="hidden xl:block w-88 shrink-0 border-l border-[#262B36] glass-drawer h-screen sticky top-0 no-print">
        {drawerBody}
      </aside>

      {/* Mobile/Tablet Slide-Over Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="xl:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: 340 }}
              animate={{ x: 0 }}
              exit={{ x: 340 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="xl:hidden fixed top-0 right-0 bottom-0 w-80 sm:w-96 z-50 glass-drawer border-l border-[#262B36]"
            >
              {drawerBody}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
