import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cpu } from 'lucide-react';
import AuthScreen from './components/AuthScreen';
import NavRail from './components/NavRail';
import WritingDesk from './components/WritingDesk';
import CompanionDrawer from './components/CompanionDrawer';
import BentoDashboard from './components/BentoDashboard';
import ActivityTimeline from './components/ActivityTimeline';
import AISummariesView from './components/AISummariesView';
import SearchMemoryView from './components/SearchMemoryView';
import SettingsView from './components/SettingsView';
import { daysAgoISO } from './data/seedEntries';
import { getCurrentSession, signOut } from './utils/auth';
import {
  loadEntries,
  saveEntries,
  loadSettings,
  saveSettings,
  loadWeeklyDigest,
  saveWeeklyDigest,
  loadDraft,
  saveDraft,
  clearDraft,
  resetDemoData,
} from './utils/storage';
import { summarizeEntry, detectFocusAreas } from './services/aiEngine';

function createEmptyDraft() {
  return {
    id: `entry-${Date.now()}`,
    date: daysAgoISO(0),
    title: '',
    content: '',
    chips: [],
    createdAt: new Date().toISOString(),
    summary: null,
  };
}

export default function App() {
  const [session, setSession] = useState(() => getCurrentSession());
  const userId = session?.userId;

  const [activeTab, setActiveTab] = useState('today');
  const [entries, setEntries] = useState([]);
  const [settings, setSettings] = useState(() => loadSettings('guest'));
  const [weeklyDigest, setWeeklyDigest] = useState(null);
  const [draft, setDraft] = useState(() => createEmptyDraft());

  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [highlightedEntryId, setHighlightedEntryId] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const loadedUserIdRef = useRef(null);

  // Load isolated per-user data whenever active session changes
  useEffect(() => {
    if (!userId) {
      loadedUserIdRef.current = null;
      return;
    }
    const userEntries = loadEntries(userId);
    const userSettings = loadSettings(userId, session?.name);
    const userDigest = loadWeeklyDigest(userId);
    const savedDraft = loadDraft(userId);

    loadedUserIdRef.current = userId;
    setEntries(userEntries);
    setSettings(userSettings);
    setWeeklyDigest(userDigest);

    const todayIso = daysAgoISO(0);
    const existingToday = userEntries.find((e) => e.date === todayIso);
    if (savedDraft && (savedDraft.content?.trim() || savedDraft.title?.trim())) {
      setDraft(savedDraft);
    } else {
      setDraft(existingToday || createEmptyDraft());
    }
    setActiveTab('today');
    setSummaryError('');
    setHighlightedEntryId(null);
  }, [userId, session?.name]);

  // Persist entries & settings strictly under current userId (only after initial load)
  useEffect(() => {
    if (!userId || loadedUserIdRef.current !== userId) return;
    saveEntries(entries, userId);
  }, [entries, userId]);

  useEffect(() => {
    if (!userId || loadedUserIdRef.current !== userId) return;
    saveSettings(settings, userId);
  }, [settings, userId]);

  // Auto-save in-progress draft to per-user localStorage key
  useEffect(() => {
    if (!userId) return undefined;
    if (!draft.content?.trim() && !draft.title?.trim()) return undefined;
    const timer = setTimeout(() => {
      saveDraft(draft, userId);
      setDraftSaved(true);
    }, 300);
    return () => clearTimeout(timer);
  }, [draft, userId]);

  const isLiveMode =
    settings.aiMode === 'live' && Boolean(settings.geminiApiKey?.trim());

  const upsertDraftIntoEntries = useCallback((updatedDraft) => {
    const nowIso = new Date().toISOString();
    const resolvedChips =
      updatedDraft.chips?.length > 0
        ? updatedDraft.chips
        : detectFocusAreas(updatedDraft.content);

    const record = {
      ...updatedDraft,
      chips: resolvedChips,
      title:
        updatedDraft.title.trim() ||
        `Journal Note — ${updatedDraft.date}`,
      updatedAt: nowIso,
      createdAt: updatedDraft.createdAt || nowIso,
    };

    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [record, ...prev];
    });
    return record;
  }, []);

  const handleSaveEntry = () => {
    if (!draft.content.trim()) return;
    const saved = upsertDraftIntoEntries(draft);
    setDraft(saved);
    if (userId) clearDraft(userId);
    setDraftSaved(false);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  const handleGenerateSummary = useCallback(async () => {
    if (isSummarizing || draft.content.trim().length === 0) return;
    setSummaryError('');
    setIsSummarizing(true);
    try {
      const result = await summarizeEntry(draft.content, draft.chips, settings);
      const updated = {
        ...draft,
        chips:
          draft.chips?.length > 0
            ? draft.chips
            : result.detectedFocus || detectFocusAreas(draft.content),
        summary: result,
      };
      const saved = upsertDraftIntoEntries(updated);
      setDraft(saved);
      if (userId) clearDraft(userId);
      setDraftSaved(false);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2000);
    } catch (err) {
      setSummaryError(err.message);
    } finally {
      setIsSummarizing(false);
    }
  }, [draft, isSummarizing, settings, userId, upsertDraftIntoEntries]);

  // Global Keyboard Shortcuts: Ctrl/Cmd + K -> Search & Memory, Ctrl/Cmd + Enter -> Summarize
  useEffect(() => {
    if (!session) return undefined;
    const onKeyDown = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveTab('search');
      } else if (e.key === 'Enter') {
        if (activeTab === 'today' && draft.content.trim().length > 0) {
          e.preventDefault();
          handleGenerateSummary();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, activeTab, draft.content, handleGenerateSummary]);

  const handleLoadInEditor = (entry) => {
    setDraft(entry);
    setSummaryError('');
    setActiveTab('today');
  };

  const handleJumpToTimelineEntry = (entryId) => {
    setHighlightedEntryId(entryId);
    setActiveTab('timeline');
  };

  const handleDeleteEntry = (id) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    if (draft.id === id) {
      setDraft(createEmptyDraft());
    }
  };

  const handleSaveWeeklyDigest = (digest) => {
    setWeeklyDigest(digest);
    if (userId) saveWeeklyDigest(digest, userId);
  };

  const handleImportBackup = (backup) => {
    if (Array.isArray(backup.entries) && backup.entries.length > 0) {
      setEntries(backup.entries);
      setDraft(backup.entries[0]);
    }
    if (backup.weeklyDigest) {
      setWeeklyDigest(backup.weeklyDigest);
      if (userId) saveWeeklyDigest(backup.weeklyDigest, userId);
    }
    if (backup.settings) {
      setSettings((prev) => ({
        ...prev,
        ...backup.settings,
        geminiApiKey: prev.geminiApiKey,
      }));
    }
  };

  const handleResetDemoData = () => {
    const fresh = resetDemoData(userId);
    setEntries(fresh);
    setWeeklyDigest(null);
    setDraft(createEmptyDraft());
  };

  const handleSignOut = () => {
    signOut();
    setSession(null);
    setEntries([]);
    setWeeklyDigest(null);
    setDraft(createEmptyDraft());
  };

  if (!session) {
    return <AuthScreen onAuthSuccess={setSession} />;
  }

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#F3F4F6] flex flex-col lg:flex-row">
      {/* Zone 1: Left Slim Navigation Rail */}
      <NavRail
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        aiMode={settings.aiMode}
        hasApiKey={settings.geminiApiKey}
        mobileOpen={mobileNavOpen}
        setMobileOpen={setMobileNavOpen}
        entryCount={entries.length}
        session={session}
        onSignOut={handleSignOut}
      />

      {/* Zone 2 & 3: Center Canvas (+ Right AI Companion Drawer on Today's Entry) */}
      <main className="flex-1 min-w-0 flex flex-col pt-14 lg:pt-0 min-h-screen lg:h-screen lg:overflow-hidden relative">
        {/* Floating Mode Badge (Desktop Top-Right inside main area) */}
        <div className="hidden lg:flex items-center justify-end gap-2 px-6 pt-4 pb-0 shrink-0 no-print">
          <button
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono border transition-all backdrop-blur-md ${
              isLiveMode
                ? 'bg-[#4ECDC4]/10 border-[#4ECDC4]/40 text-[#4ECDC4] hover:bg-[#4ECDC4]/20'
                : 'bg-[#F5B742]/10 border-[#F5B742]/35 text-[#F5B742] hover:bg-[#F5B742]/20'
            }`}
            title="Click to configure Smart Demo Mode or Gemini Live Mode"
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>{isLiveMode ? 'Gemini Live Active' : 'Demo Mode Active'}</span>
          </button>
        </div>

        <div className="flex-1 flex min-w-0 min-h-0">
          <AnimatePresence mode="wait">
            {activeTab === 'today' && (
              <motion.div
                key="today"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex-1 flex min-w-0 h-full"
              >
                <WritingDesk
                  draft={draft}
                  onChangeDraft={setDraft}
                  onSaveEntry={handleSaveEntry}
                  onGenerateSummary={handleGenerateSummary}
                  isSummarizing={isSummarizing}
                  settings={settings}
                  savedFeedback={savedFeedback}
                  draftSaved={draftSaved}
                  onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
                />
                <CompanionDrawer
                  draft={draft}
                  summary={draft.summary}
                  onGenerateSummary={handleGenerateSummary}
                  isSummarizing={isSummarizing}
                  summaryError={summaryError}
                  mobileOpen={mobileDrawerOpen}
                  onCloseMobile={() => setMobileDrawerOpen(false)}
                />
              </motion.div>
            )}

            {activeTab === 'timeline' && (
              <motion.div
                key="timeline"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex-1 flex min-w-0 h-full"
              >
                <ActivityTimeline
                  entries={entries}
                  onLoadInEditor={handleLoadInEditor}
                  onDeleteEntry={handleDeleteEntry}
                  highlightedEntryId={highlightedEntryId}
                  onClearHighlight={() => setHighlightedEntryId(null)}
                />
              </motion.div>
            )}

            {activeTab === 'summaries' && (
              <motion.div
                key="summaries"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex-1 flex min-w-0 h-full"
              >
                <AISummariesView
                  entries={entries}
                  settings={settings}
                  weeklyDigest={weeklyDigest}
                  onSaveWeeklyDigest={handleSaveWeeklyDigest}
                />
              </motion.div>
            )}

            {activeTab === 'analytics' && (
              <motion.div
                key="analytics"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex-1 flex min-w-0 h-full"
              >
                <BentoDashboard
                  entries={entries}
                  settings={settings}
                  onOpenWeeklyDigest={() => setActiveTab('summaries')}
                  onJumpToTimelineEntry={handleJumpToTimelineEntry}
                />
              </motion.div>
            )}

            {activeTab === 'search' && (
              <motion.div
                key="search"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex-1 flex min-w-0 h-full"
              >
                <SearchMemoryView
                  entries={entries}
                  settings={settings}
                  onOpenEntry={handleLoadInEditor}
                  onJumpToTimelineEntry={handleJumpToTimelineEntry}
                />
              </motion.div>
            )}

            {activeTab === 'settings' && (
              <motion.div
                key="settings"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex-1 flex min-w-0 h-full"
              >
                <SettingsView
                  settings={settings}
                  entries={entries}
                  weeklyDigest={weeklyDigest}
                  onUpdateSettings={setSettings}
                  onImportBackup={handleImportBackup}
                  onResetDemoData={handleResetDemoData}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
