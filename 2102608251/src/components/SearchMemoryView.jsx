import React, { useMemo, useState } from 'react';
import { Search, Sparkles, Send, Loader2, Tag, ArrowUpRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { askMyDiary } from '../services/aiEngine';
import { formatReadableDate, formatTimeAMPM, getTimeOfDayZone } from '../data/seedEntries';

const SUGGESTIONS = [
  'What drained my energy this week?',
  'Summarize my coding progress',
  'When did I feel most energized?',
  'What tasks are still pending?',
];

export default function SearchMemoryView({
  entries,
  settings,
  onOpenEntry,
  onJumpToTimelineEntry,
}) {
  const [keyword, setKeyword] = useState('');
  const [activeTag, setActiveTag] = useState('All');
  const [question, setQuestion] = useState('');
  const [ragResponse, setRagResponse] = useState(null);
  const [loadingRag, setLoadingRag] = useState(false);

  const allTags = useMemo(() => {
    const set = new Set();
    entries.forEach((e) => {
      (e.chips || []).forEach((c) => set.add(c));
      (e.summary?.tags || []).forEach((t) => set.add(t));
    });
    return ['All', ...Array.from(set)];
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return [...entries]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .filter((e) => {
        const matchesTag =
          activeTag === 'All' ||
          (e.chips || []).includes(activeTag) ||
          (e.summary?.tags || []).includes(activeTag);
        if (!matchesTag) return false;
        if (!q) return true;
        const text = `${e.title} ${e.content} ${(e.summary?.tldr || '')} ${(e.summary?.tags || []).join(' ')}`.toLowerCase();
        return text.includes(q);
      });
  }, [entries, keyword, activeTag]);

  const handleAsk = async (qOverride) => {
    const query = (qOverride ?? question).trim();
    if (!query) return;
    setQuestion(query);
    setLoadingRag(true);
    try {
      const res = await askMyDiary(query, entries, settings);
      setRagResponse(res);
    } catch (err) {
      setRagResponse({ answer: err.message, sources: [] });
    } finally {
      setLoadingRag(false);
    }
  };

  const handleCitationClick = (sourceId) => {
    if (onJumpToTimelineEntry) {
      onJumpToTimelineEntry(sourceId);
      return;
    }
    const target = entries.find((e) => e.id === sourceId);
    if (target && onOpenEntry) {
      onOpenEntry(target);
    }
  };

  return (
    <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#4ECDC4]">
            Semantic Retrieval & Archive
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3F4F6] mt-1">
            Search & Memory
          </h1>
        </div>

        {/* Natural Language "Ask My Diary" RAG Card */}
        <div className="editorial-card p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-4 h-4 text-[#F5B742]" />
            <h2 className="font-serif text-2xl text-[#F3F4F6]">Ask My Diary</h2>
          </div>
          <p className="text-xs text-[#9CA3AF] mb-4">
            Ask open-ended questions grounded in your personal journal history. Click any citation chip to jump directly to that entry.
          </p>

          <div className="flex flex-wrap gap-2 mb-4">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => handleAsk(s)}
                className="text-xs px-3 py-1.5 rounded-full bg-[#0F1115] border border-[#262B36] text-[#9CA3AF] hover:text-[#F5B742] hover:border-[#F5B742]/40 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything about your past week..."
              className="flex-1 rounded-xl bg-[#0F1115] border border-[#262B36] px-4 py-2.5 text-sm text-[#F3F4F6] placeholder-[#9CA3AF]/50 focus:outline-none focus:border-[#F5B742]"
            />
            <button
              type="submit"
              disabled={loadingRag || !question.trim()}
              className="px-4 py-2.5 rounded-xl bg-[#F5B742] text-[#0F1115] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#f7c564] disabled:opacity-40 shrink-0"
            >
              {loadingRag ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Query Memory</span>
            </button>
          </form>

          {loadingRag ? (
            <div className="mt-4 p-4 rounded-xl bg-[#0F1115] border border-[#262B36] space-y-2.5">
              <div className="h-3.5 w-3/4 rounded skeleton-shimmer" />
              <div className="h-3.5 w-full rounded skeleton-shimmer" />
              <div className="h-3.5 w-2/3 rounded skeleton-shimmer" />
            </div>
          ) : (
            ragResponse && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 p-4 rounded-xl bg-[#0F1115] border border-[#262B36]"
              >
                <p className="text-sm text-[#F3F4F6] whitespace-pre-line leading-relaxed">
                  {ragResponse.answer}
                </p>
                {ragResponse.sources?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-[#262B36]">
                    <span className="font-mono text-[10px] uppercase text-[#9CA3AF]">
                      Grounded Citations:
                    </span>
                    {ragResponse.sources.map((src) => {
                      const shortDate = formatReadableDate(src.date).replace(/^[A-Za-z]+,\s*/, '');
                      const zone = getTimeOfDayZone(src.createdAt);
                      return (
                        <button
                          key={src.id}
                          onClick={() => handleCitationClick(src.id)}
                          className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-[#171A21] border border-[#262B36] text-[#4ECDC4] hover:border-[#4ECDC4] hover:bg-[#4ECDC4]/10 transition-colors inline-flex items-center gap-1"
                          title={`Jump to "${src.title}" on Activity Timeline`}
                        >
                          <span>[{shortDate} · {zone}]</span>
                          <span className="hidden sm:inline text-[#9CA3AF]">· {src.title}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )
          )}
        </div>

        {/* Instant Keyword & Tag Filter */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Filter entries by keyword, topic, or mood..."
                className="w-full rounded-xl bg-[#171A21] border border-[#262B36] pl-10 pr-4 py-2.5 text-sm text-[#F3F4F6] placeholder-[#9CA3AF]/50 focus:outline-none focus:border-[#4ECDC4]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-[#9CA3AF] mr-1" />
            {allTags.slice(0, 14).map((t) => (
              <button
                key={t}
                onClick={() => setActiveTag(t)}
                className={`font-mono text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                  activeTag === t
                    ? 'bg-[#4ECDC4]/15 border-[#4ECDC4] text-[#4ECDC4]'
                    : 'bg-[#171A21] border-[#262B36] text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {filteredEntries.map((entry) => (
              <div
                key={entry.id}
                onClick={() => onOpenEntry(entry)}
                className="editorial-card p-5 cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs font-mono text-[#9CA3AF] mb-1.5">
                  <span>
                    {formatReadableDate(entry.date)}
                    {entry.createdAt ? ` · ${formatTimeAMPM(entry.createdAt)}` : ''}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#F5B742] transition-colors" />
                </div>
                <h3 className="font-serif text-xl text-[#F3F4F6] mb-2">
                  {entry.title}
                </h3>
                <p className="text-xs text-[#9CA3AF] line-clamp-3 leading-relaxed">
                  {entry.summary?.tldr || entry.content}
                </p>
              </div>
            ))}
            {filteredEntries.length === 0 && (
              <div className="md:col-span-2 editorial-card p-8 text-center text-sm text-[#9CA3AF]">
                No entries matched your filter.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
