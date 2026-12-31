import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  Trash2,
  Zap,
  ChevronDown,
  ChevronUp,
  Sunrise,
  Sun,
  Moon,
  Sparkles,
  FileText,
  CheckCircle2,
  Lightbulb,
  ListTodo,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  formatReadableDate,
  formatTimeAMPM,
  getTimeOfDayZone,
  QUICK_CHIPS,
} from '../data/seedEntries';

const ZONES = [
  {
    id: 'Morning',
    label: 'Morning',
    range: '05:00 AM – 11:59 AM',
    icon: Sunrise,
    accent: '#F5B742',
  },
  {
    id: 'Afternoon',
    label: 'Afternoon',
    range: '12:00 PM – 05:59 PM',
    icon: Sun,
    accent: '#4ECDC4',
  },
  {
    id: 'Night',
    label: 'Night',
    range: '06:00 PM – 04:59 AM',
    icon: Moon,
    accent: '#A78BFA',
  },
];

export default function ActivityTimeline({
  entries,
  onLoadInEditor,
  onDeleteEntry,
  highlightedEntryId,
  onClearHighlight,
}) {
  const [expandedId, setExpandedId] = useState(entries[0]?.id || null);
  const [diffModeById, setDiffModeById] = useState({}); // 'split' | 'raw' | 'distilled'
  const cardRefs = useRef({});

  useEffect(() => {
    if (!highlightedEntryId) return;
    setExpandedId(highlightedEntryId);
    const el = cardRefs.current[highlightedEntryId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const timer = setTimeout(() => {
      if (onClearHighlight) onClearHighlight();
    }, 4000);
    return () => clearTimeout(timer);
  }, [highlightedEntryId, onClearHighlight]);

  const groupedByZone = useMemo(() => {
    const sorted = [...entries].sort((a, b) => {
      const ta = new Date(a.createdAt || a.date).getTime();
      const tb = new Date(b.createdAt || b.date).getTime();
      return tb - ta;
    });

    const map = { Morning: [], Afternoon: [], Night: [] };
    sorted.forEach((entry) => {
      const zone = getTimeOfDayZone(entry.createdAt);
      map[zone].push(entry);
    });
    return map;
  }, [entries]);

  const getChipColor = (chipId) =>
    QUICK_CHIPS.find((c) => c.id === chipId)?.color || '#9CA3AF';

  const getDiffMode = (id) => diffModeById[id] || 'split';
  const setDiffMode = (id, mode) =>
    setDiffModeById((prev) => ({ ...prev, [id]: mode }));

  return (
    <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
      <div className="max-w-4xl mx-auto">
        <span className="font-mono text-xs uppercase tracking-widest text-[#4ECDC4]">
          Chronological Log • Time-of-Day Zones
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#F3F4F6] mt-1 mb-7">
          Activity Timeline
        </h1>

        {entries.length === 0 ? (
          <div className="editorial-card p-10 text-center text-[#9CA3AF]">
            No diary entries yet. Head to Today’s Entry to write or record your first note.
          </div>
        ) : (
          <div className="space-y-9">
            {ZONES.map((zone) => {
              const ZoneIcon = zone.icon;
              const items = groupedByZone[zone.id] || [];
              return (
                <section key={zone.id}>
                  {/* Zone Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[#262B36]">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center border border-[#262B36] bg-[#171A21]"
                        style={{ color: zone.accent }}
                      >
                        <ZoneIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="font-serif text-2xl text-[#F3F4F6] leading-none">
                          {zone.label}
                        </h2>
                        <span className="font-mono text-[10px] text-[#9CA3AF]">
                          {zone.range}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-[#171A21] border border-[#262B36] text-[#9CA3AF]">
                      {items.length} {items.length === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs font-mono text-[#9CA3AF]/60 pl-2">
                      No entries logged during {zone.label.toLowerCase()} hours yet.
                    </p>
                  ) : (
                    <div className="relative pl-6 border-l border-[#262B36] space-y-5">
                      {items.map((entry, idx) => {
                        const isExpanded = expandedId === entry.id;
                        const isHighlighted = highlightedEntryId === entry.id;
                        const energy = entry.summary?.energyScore;
                        const timeStr = formatTimeAMPM(entry.createdAt);
                        const mode = getDiffMode(entry.id);
                        return (
                          <motion.div
                            key={entry.id}
                            ref={(el) => {
                              cardRefs.current[entry.id] = el;
                            }}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.03 }}
                            className="relative"
                          >
                            <span
                              className="absolute -left-[31px] top-6 w-3 h-3 rounded-full bg-[#0F1115] border-2"
                              style={{ borderColor: zone.accent }}
                            />

                            <div
                              className={`editorial-card p-5 sm:p-6 transition-all ${
                                isHighlighted
                                  ? 'ring-2 ring-[#F5B742] border-[#F5B742]/70 shadow-lg shadow-[#F5B742]/10'
                                  : ''
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#9CA3AF] mb-1">
                                    <span className="flex items-center gap-1.5">
                                      <Calendar className="w-3.5 h-3.5 text-[#F5B742]" />
                                      {formatReadableDate(entry.date)}
                                    </span>
                                    {timeStr && (
                                      <span className="flex items-center gap-1 text-[#F3F4F6]/80">
                                        <Clock className="w-3 h-3 text-[#9CA3AF]" />
                                        {timeStr}
                                      </span>
                                    )}
                                    {energy && (
                                      <span className="flex items-center gap-1 text-[#4ECDC4]">
                                        <Zap className="w-3 h-3" /> {energy}/10
                                      </span>
                                    )}
                                    {entry.summary?.mood && (
                                      <span className="text-[#9CA3AF]">
                                        • {entry.summary.mood}
                                      </span>
                                    )}
                                  </div>
                                  <h3 className="font-serif text-2xl text-[#F3F4F6]">
                                    {entry.title || 'Untitled Entry'}
                                  </h3>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => onLoadInEditor(entry)}
                                    className="p-2 rounded-lg bg-[#0F1115] border border-[#262B36] text-[#9CA3AF] hover:text-[#F5B742] hover:border-[#F5B742]/40 transition-colors"
                                    title="Open in Writing Desk"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => onDeleteEntry(entry.id)}
                                    className="p-2 rounded-lg bg-[#0F1115] border border-[#262B36] text-[#9CA3AF] hover:text-[#FF6B6B] hover:border-[#FF6B6B]/40 transition-colors"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {entry.chips?.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                                  <span className="font-mono text-[10px] text-[#9CA3AF]/80 mr-1">
                                    Auto-detected Focus:
                                  </span>
                                  {entry.chips.map((c) => (
                                    <span
                                      key={c}
                                      className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#0F1115] border border-[#262B36]"
                                      style={{ color: getChipColor(c) }}
                                    >
                                      {c}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <p className="text-sm text-[#9CA3AF] leading-relaxed mb-3 whitespace-pre-line">
                                {entry.summary?.tldr || entry.content.slice(0, 180)}
                              </p>

                              <button
                                onClick={() =>
                                  setExpandedId(isExpanded ? null : entry.id)
                                }
                                className="text-xs font-mono text-[#F5B742] flex items-center gap-1 hover:underline"
                              >
                                {isExpanded ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" /> Hide Raw → Distilled View
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" />{' '}
                                    {entry.summary ? 'Compare Raw → Distilled' : 'Read full journal note'}
                                  </>
                                )}
                              </button>

                              {isExpanded && (
                                <div className="mt-4 pt-4 border-t border-[#262B36] space-y-4">
                                  {entry.summary ? (
                                    <>
                                      {/* Diff Mode Selector */}
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                                          Raw → Distilled Comparison
                                        </span>
                                        <div className="inline-flex p-0.5 rounded-lg bg-[#0F1115] border border-[#262B36]">
                                          {[
                                            { id: 'split', label: 'Side-by-Side' },
                                            { id: 'raw', label: 'Raw' },
                                            { id: 'distilled', label: 'Distilled' },
                                          ].map((opt) => (
                                            <button
                                              key={opt.id}
                                              onClick={() => setDiffMode(entry.id, opt.id)}
                                              className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors ${
                                                mode === opt.id
                                                  ? 'bg-[#1D212B] text-[#F5B742]'
                                                  : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                                              }`}
                                            >
                                              {opt.label}
                                            </button>
                                          ))}
                                        </div>
                                      </div>

                                      <div
                                        className={`grid gap-4 ${
                                          mode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                                        }`}
                                      >
                                        {(mode === 'split' || mode === 'raw') && (
                                          <div className="p-4 rounded-xl bg-[#0F1115]/90 border border-[#262B36]">
                                            <span className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5 mb-2">
                                              <FileText className="w-3 h-3" /> Raw Journal / Voice
                                            </span>
                                            <p className="text-xs text-[#F3F4F6]/85 whitespace-pre-line leading-relaxed font-mono">
                                              {entry.content}
                                            </p>
                                          </div>
                                        )}

                                        {(mode === 'split' || mode === 'distilled') && (
                                          <div className="p-4 rounded-xl bg-[#0F1115]/90 border border-[#4ECDC4]/30 space-y-3">
                                            <span className="font-mono text-[10px] uppercase tracking-wider text-[#4ECDC4] flex items-center gap-1.5">
                                              <Sparkles className="w-3 h-3" /> AI Distilled Output
                                            </span>
                                            {entry.summary.wins?.length > 0 && (
                                              <div>
                                                <span className="font-mono text-[10px] text-[#4ECDC4] flex items-center gap-1 mb-1">
                                                  <CheckCircle2 className="w-3 h-3" /> Wins
                                                </span>
                                                <ul className="space-y-1 text-xs text-[#F3F4F6]/90">
                                                  {entry.summary.wins.map((w, i) => (
                                                    <li key={i}>• {w}</li>
                                                  ))}
                                                </ul>
                                              </div>
                                            )}
                                            {entry.summary.learnings?.length > 0 && (
                                              <div>
                                                <span className="font-mono text-[10px] text-[#F5B742] flex items-center gap-1 mb-1">
                                                  <Lightbulb className="w-3 h-3" /> Learnings
                                                </span>
                                                <ul className="space-y-1 text-xs text-[#F3F4F6]/90">
                                                  {entry.summary.learnings.map((l, i) => (
                                                    <li key={i}>• {l}</li>
                                                  ))}
                                                </ul>
                                              </div>
                                            )}
                                            {entry.summary.pendingTasks?.length > 0 && (
                                              <div>
                                                <span className="font-mono text-[10px] text-[#FF6B6B] flex items-center gap-1 mb-1">
                                                  <ListTodo className="w-3 h-3" /> Pending Tasks
                                                </span>
                                                <ul className="space-y-1 text-xs text-[#F3F4F6]/90">
                                                  {entry.summary.pendingTasks.map((t, i) => (
                                                    <li key={i}>• {t}</li>
                                                  ))}
                                                </ul>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  ) : (
                                    <p className="text-sm text-[#F3F4F6]/90 whitespace-pre-line leading-relaxed">
                                      {entry.content}
                                    </p>
                                  )}

                                  {entry.summary?.tags?.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                      {entry.summary.tags.map((t) => (
                                        <span
                                          key={t}
                                          className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#0F1115] text-[#4ECDC4]"
                                        >
                                          {t}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
