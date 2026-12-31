import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Flame,
  TrendingUp,
  Send,
  Sparkles,
  Clock,
  Award,
  Loader2,
  ArrowUpRight,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  HISTORICAL_TREND_BASELINE,
  daysAgoISO,
  formatReadableDate,
  getTimeOfDayZone,
} from '../data/seedEntries';
import { askMyDiary } from '../services/aiEngine';

const PIE_COLORS = {
  Coding: '#F5B742',
  Study: '#4ECDC4',
  Fitness: '#6EE7B7',
  Social: '#A78BFA',
  Idea: '#F472B6',
  Reflection: '#9CA3AF',
};

const PRESET_QUESTIONS = [
  'What drained my energy this week?',
  'Summarize my coding progress',
  'What tasks are still pending?',
];

export default function BentoDashboard({
  entries,
  settings,
  onOpenWeeklyDigest,
  onJumpToTimelineEntry,
}) {
  const [question, setQuestion] = useState('');
  const [qaResult, setQaResult] = useState(null);
  const [qaLoading, setQaLoading] = useState(false);

  // 1. True 7-Day Executive Summary metrics & synthesis
  const metrics = useMemo(() => {
    const cutoffIso = daysAgoISO(6);
    const weekEntries = entries.filter((e) => e.date >= cutoffIso);
    const pool = weekEntries.length > 0 ? weekEntries : entries;
    const count = pool.length || 1;

    const avgEnergy = (
      pool.reduce((acc, e) => acc + (e.summary?.energyScore || 7), 0) / count
    ).toFixed(1);

    const totalWords = pool.reduce(
      (acc, e) => acc + (e.content ? e.content.trim().split(/\s+/).length : 0),
      0
    );

    const focusHours = {};
    pool.forEach((e) => {
      (e.summary?.timeDistribution || []).forEach((d) => {
        focusHours[d.name] = (focusHours[d.name] || 0) + Number(d.hours || 0);
      });
    });
    const topFocusEntry = Object.entries(focusHours).sort((a, b) => b[1] - a[1])[0];
    const dominantFocus = topFocusEntry?.[0] || 'Reflection';
    const dominantHours = topFocusEntry ? topFocusEntry[1].toFixed(1) : '0.0';

    const withEnergy = [...pool].sort(
      (a, b) => (b.summary?.energyScore || 0) - (a.summary?.energyScore || 0)
    );
    const peakDay = withEnergy[0];
    const lowDay = withEnergy[withEnergy.length - 1];

    const synthesisHeadline = `${dominantFocus}-Led Week Across ${pool.length} Sessions`;
    const synthesisBody = peakDay
      ? `Your last 7 days centered on ${dominantFocus} (${dominantHours}h logged) across ${pool.length} captured sessions. Energy peaked on ${formatReadableDate(
          peakDay.date
        )} (${peakDay.summary?.energyScore ?? 7}/10) and dipped lowest on ${formatReadableDate(
          lowDay.date
        )} (${lowDay.summary?.energyScore ?? 5}/10), averaging ${avgEnergy}/10 overall.`
      : 'Start logging daily entries to unlock your 7-day pattern synthesis.';

    return {
      count: pool.length,
      avgEnergy,
      totalWords,
      synthesisHeadline,
      synthesisBody,
    };
  }, [entries]);

  // 2. Time-Distribution Donut Data
  const timeData = useMemo(() => {
    const totals = {};
    entries.forEach((e) => {
      (e.summary?.timeDistribution || []).forEach((item) => {
        totals[item.name] = (totals[item.name] || 0) + Number(item.hours || 0);
      });
    });
    const list = Object.entries(totals).map(([name, value]) => ({
      name,
      value: Number(value.toFixed(1)),
      color: PIE_COLORS[name] || '#9CA3AF',
    }));
    return list.length > 0 ? list : [{ name: 'Reflection', value: 1, color: '#9CA3AF' }];
  }, [entries]);

  // 3. 14-Day Mood & Energy Trend
  const trendData = useMemo(() => {
    const byDate = {};
    entries.forEach((e) => {
      const energy = e.summary?.energyScore || 7;
      const moodBoost = /energized|inspired|calm|vital/i.test(e.summary?.mood || '') ? 1 : 0;
      byDate[e.date] = {
        energy,
        mood: Math.min(10, energy + moodBoost),
      };
    });

    const baselineMap = {};
    HISTORICAL_TREND_BASELINE.forEach((b) => {
      baselineMap[daysAgoISO(b.daysAgo)] = {
        energy: b.energyScore,
        mood: b.moodScore,
      };
    });

    const points = [];
    for (let d = 13; d >= 0; d -= 1) {
      const iso = daysAgoISO(d);
      const val = byDate[iso] || baselineMap[iso] || { energy: 7, mood: 7 };
      points.push({
        label: formatReadableDate(iso).split(',')[1]?.trim() || iso.slice(5),
        Energy: val.energy,
        Mood: val.mood,
      });
    }
    return points;
  }, [entries]);

  // 4. Habits & Streaks (normalized to a 7-day weekly target)
  const habits = useMemo(() => {
    const cutoffIso = daysAgoISO(6);
    const weekEntries = entries.filter((e) => e.date >= cutoffIso);
    const uniqueDays = new Set(weekEntries.map((e) => e.date)).size;

    const chipCounts = {};
    weekEntries.forEach((e) => {
      (e.chips || []).forEach((c) => {
        chipCounts[c] = (chipCounts[c] || 0) + 1;
      });
    });

    const target = 7;
    const pct = (n) => Math.min(100, Math.round((n / target) * 100));

    const codingDays = Math.min(target, chipCounts.Coding || 0);
    const fitnessDays = Math.min(target, chipCounts.Fitness || 0);
    const reflectionDays = Math.min(target, chipCounts.Reflection || 0);
    const journalDays = Math.min(target, uniqueDays);

    return [
      {
        name: 'Daily Journaling',
        count: journalDays,
        target,
        progress: pct(journalDays),
        accent: '#F5B742',
      },
      {
        name: 'Deep Coding Blocks',
        count: codingDays,
        target,
        progress: pct(codingDays),
        accent: '#4ECDC4',
      },
      {
        name: 'Movement & Recovery',
        count: fitnessDays,
        target,
        progress: pct(fitnessDays),
        accent: '#6EE7B7',
      },
      {
        name: 'Evening Reflection',
        count: reflectionDays,
        target,
        progress: pct(reflectionDays),
        accent: '#A78BFA',
      },
    ];
  }, [entries]);

  const handleAsk = async (qText) => {
    const query = (qText ?? question).trim();
    if (!query) return;
    setQuestion(query);
    setQaLoading(true);
    try {
      const res = await askMyDiary(query, entries, settings);
      setQaResult(res);
    } catch (err) {
      setQaResult({ answer: err.message, sources: [] });
    } finally {
      setQaLoading(false);
    }
  };

  const handleCitationClick = (sourceId) => {
    if (onJumpToTimelineEntry) {
      onJumpToTimelineEntry(sourceId);
    }
  };

  return (
    <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#F5B742]">
              Personal Intelligence
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#F3F4F6] mt-1">
              Mood & Activity Bento
            </h1>
          </div>
          <button
            onClick={onOpenWeeklyDigest}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#171A21] border border-[#262B36] text-[#F5B742] hover:border-[#F5B742]/50 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Open Weekly Digest
          </button>
        </div>

        {/* Asymmetric Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 1. Executive Summary Card (Span 7) */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-7 editorial-card p-5 sm:p-6 flex flex-col justify-between min-w-0"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF]">
                  Executive Summary
                </span>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#4ECDC4]/10 text-[#4ECDC4] border border-[#4ECDC4]/30">
                  Last 7 Days
                </span>
              </div>
              <h2 className="font-serif text-2xl text-[#F3F4F6] mb-2">
                {metrics.synthesisHeadline}
              </h2>
              <p className="text-sm text-[#9CA3AF] leading-relaxed mb-5">
                {metrics.synthesisBody}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#262B36]">
              <div>
                <span className="font-mono text-[11px] text-[#9CA3AF] block">
                  Avg Energy
                </span>
                <span className="font-serif text-2xl text-[#F5B742]">
                  {metrics.avgEnergy}
                  <span className="text-sm text-[#9CA3AF]">/10</span>
                </span>
              </div>
              <div>
                <span className="font-mono text-[11px] text-[#9CA3AF] block">
                  Entries
                </span>
                <span className="font-serif text-2xl text-[#F3F4F6]">
                  {metrics.count}
                </span>
              </div>
              <div>
                <span className="font-mono text-[11px] text-[#9CA3AF] block">
                  Words Logged
                </span>
                <span className="font-serif text-2xl text-[#4ECDC4]">
                  {metrics.totalWords.toLocaleString()}
                </span>
              </div>
            </div>
          </motion.div>

          {/* 2. Time-Distribution Donut Chart (Span 5) */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="lg:col-span-5 editorial-card p-5 sm:p-6 min-w-0"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#F5B742]" /> Time Distribution
              </span>
              <span className="font-mono text-[11px] text-[#9CA3AF]">Hours</span>
            </div>
            <div className="h-48 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={timeData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {timeData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: '#0F1115',
                      border: '1px solid #262B36',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#F3F4F6',
                    }}
                    formatter={(val) => [`${val} hrs`, 'Logged']}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 justify-center mt-1">
              {timeData.map((item) => (
                <div key={item.name} className="flex items-center gap-1.5 text-xs">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-[#9CA3AF]">{item.name}</span>
                  <span className="font-mono text-[11px] text-[#F3F4F6]">
                    {item.value}h
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* 3. 14-Day Mood & Energy Trend (Span 8) */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-8 editorial-card p-5 sm:p-6 min-w-0"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#4ECDC4]" /> 14-Day Mood & Energy Trend
              </span>
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-[#9CA3AF]">
                  <span className="w-2.5 h-0.5 bg-[#F5B742]" /> Energy
                </span>
                <span className="flex items-center gap-1.5 text-[#9CA3AF]">
                  <span className="w-2.5 h-0.5 bg-[#4ECDC4]" /> Mood
                </span>
              </div>
            </div>
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={trendData}>
                  <CartesianGrid stroke="#262B36" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#9CA3AF"
                    tick={{ fontSize: 11, fill: '#9CA3AF' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[1, 10]}
                    stroke="#9CA3AF"
                    tick={{ fontSize: 11, fill: '#9CA3AF' }}
                    axisLine={false}
                    tickLine={false}
                    width={26}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: '#0F1115',
                      border: '1px solid #262B36',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#F3F4F6',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Energy"
                    stroke="#F5B742"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#F5B742' }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Mood"
                    stroke="#4ECDC4"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#4ECDC4' }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* 4. Top Extracted Habits & Streaks (Span 4) */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="lg:col-span-4 editorial-card p-5 sm:p-6 min-w-0"
          >
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5 mb-4">
              <Flame className="w-3.5 h-3.5 text-[#FF6B6B]" /> Habits & Streaks
            </span>
            <div className="space-y-4">
              {habits.map((h) => (
                <div
                  key={h.name}
                  className="group"
                  title={`${h.count} / ${h.target} days (${h.progress}% of 7-day target)`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#F3F4F6] font-medium flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" style={{ color: h.accent }} />
                      {h.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#9CA3AF]">
                      <span className="group-hover:hidden">
                        {h.count}/{h.target} days
                      </span>
                      <span className="hidden group-hover:inline text-[#F3F4F6]">
                        {h.count} / {h.target} days ({h.progress}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#0F1115] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${h.progress}%`, backgroundColor: h.accent }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* 5. Mini "Ask My Diary" RAG Q&A Box (Span 12) */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-12 editorial-card p-5 sm:p-6 min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#F5B742] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Ask My Diary (RAG Memory)
                </span>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  Query your saved journal entries with clickable source citations.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {PRESET_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => handleAsk(q)}
                    className="text-xs px-3 py-1 rounded-full bg-[#0F1115] border border-[#262B36] text-[#9CA3AF] hover:text-[#F5B742] hover:border-[#F5B742]/40 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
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
                placeholder='Ask e.g. "What drained my energy this week?" or "Summarize my coding progress"'
                className="flex-1 rounded-xl bg-[#0F1115] border border-[#262B36] px-4 py-2.5 text-sm text-[#F3F4F6] placeholder-[#9CA3AF]/50 focus:outline-none focus:border-[#F5B742]"
              />
              <button
                type="submit"
                disabled={qaLoading || !question.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#F5B742] text-[#0F1115] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#f7c564] disabled:opacity-40 transition-colors shrink-0"
              >
                {qaLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Ask</span>
              </button>
            </form>

            {qaLoading ? (
              <div className="mt-4 p-4 rounded-xl bg-[#0F1115]/90 border border-[#262B36] space-y-2.5">
                <div className="h-3.5 w-3/4 rounded skeleton-shimmer" />
                <div className="h-3.5 w-full rounded skeleton-shimmer" />
                <div className="h-3.5 w-2/3 rounded skeleton-shimmer" />
              </div>
            ) : (
              qaResult && (
                <div className="mt-4 p-4 rounded-xl bg-[#0F1115]/90 border border-[#262B36]">
                  <p className="text-sm text-[#F3F4F6] whitespace-pre-line leading-relaxed">
                    {qaResult.answer}
                  </p>
                  {qaResult.sources?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-[#262B36]">
                      <span className="font-mono text-[10px] uppercase text-[#9CA3AF]">
                        Grounded Citations:
                      </span>
                      {qaResult.sources.map((s) => {
                        const shortDate = formatReadableDate(s.date).replace(/^[A-Za-z]+,\s*/, '');
                        const zone = getTimeOfDayZone(s.createdAt);
                        return (
                          <button
                            key={s.id}
                            onClick={() => handleCitationClick(s.id)}
                            className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-[#171A21] border border-[#262B36] text-[#4ECDC4] hover:border-[#4ECDC4] hover:bg-[#4ECDC4]/10 transition-colors inline-flex items-center gap-1"
                            title={`Jump to "${s.title}" on Activity Timeline`}
                          >
                            <span>[{shortDate} · {zone}]</span>
                            <span className="hidden sm:inline text-[#9CA3AF]">· {s.title}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
