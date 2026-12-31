import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Save,
  Check,
  Sparkles,
  FileText,
  Wand2,
  Loader2,
  PanelRightOpen,
  FlaskConical,
  Clock,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { QUICK_CHIPS, formatTimeAMPM } from '../data/seedEntries';
import { cleanVoiceTranscript, detectFocusAreas } from '../services/aiEngine';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function detectLiveMood(text) {
  const lower = text.toLowerCase();
  if (!text.trim()) return { label: 'Awaiting thoughts', color: '#9CA3AF', bg: 'rgba(156,163,175,0.1)' };
  if (/breakthrough|solved|fixed|excited|energized|pr|personal best|inspired/.test(lower)) {
    return { label: 'Energized & Focused', color: '#F5B742', bg: 'rgba(245,183,66,0.12)' };
  }
  if (/calm|coffee|peace|reset|grateful|grounded/.test(lower)) {
    return { label: 'Calm & Grounded', color: '#4ECDC4', bg: 'rgba(78,205,196,0.12)' };
  }
  if (/drained|tired|exhausted|stuck|429|frustrating|late|fatigue/.test(lower)) {
    return { label: 'Low Energy / Strained', color: '#FF6B6B', bg: 'rgba(255,107,107,0.12)' };
  }
  return { label: 'Reflective & Steady', color: '#4ECDC4', bg: 'rgba(78,205,196,0.12)' };
}

export default function WritingDesk({
  draft,
  onChangeDraft,
  onSaveEntry,
  onGenerateSummary,
  isSummarizing,
  settings,
  savedFeedback,
  draftSaved,
  onOpenMobileDrawer,
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isCleaningVoice, setIsCleaningVoice] = useState(false);
  const [voiceFallbackOpen, setVoiceFallbackOpen] = useState(false);
  const [voiceFallbackText, setVoiceFallbackText] = useState('');
  const [voiceNotice, setVoiceNotice] = useState(null); // { type: 'info'|'error', text }
  const [manualChipsOverride, setManualChipsOverride] = useState(false);

  const recognitionRef = useRef(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const wordCount = draft.content.trim()
    ? draft.content.trim().split(/\s+/).length
    : 0;
  const liveMood = detectLiveMood(draft.content);

  const entryDateFormatted = (() => {
    if (draft.date) {
      const [y, m, d] = draft.date.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  })();

  const entryTimeLabel = formatTimeAMPM(draft.createdAt) || 'New Entry';

  // Reset manual override when switching to a different entry
  useEffect(() => {
    setManualChipsOverride(false);
  }, [draft.id]);

  // Automatic Focus Detection (debounced as user stops typing)
  useEffect(() => {
    if (manualChipsOverride) return undefined;
    const text = draft.content || '';
    if (text.trim().length < 8) return undefined;

    const timer = setTimeout(() => {
      const detected = detectFocusAreas(text);
      const current = draftRef.current.chips || [];
      const same =
        detected.length === current.length &&
        detected.every((c, i) => current[i] === c);
      if (!same) {
        onChangeDraft({ ...draftRef.current, chips: detected });
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [draft.content, manualChipsOverride, onChangeDraft]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const toggleChip = (chipId) => {
    setManualChipsOverride(true);
    const exists = (draft.chips || []).includes(chipId);
    const next = exists
      ? draft.chips.filter((c) => c !== chipId)
      : [...(draft.chips || []), chipId];
    onChangeDraft({ ...draft, chips: next });
  };

  const handleVoiceCleanAndAppend = async (rawText) => {
    if (!rawText.trim()) return;
    setIsCleaningVoice(true);
    setVoiceNotice({ type: 'info', text: 'Polishing dictation with smart punctuation...' });
    try {
      const cleaned = await cleanVoiceTranscript(rawText, settings);
      const cur = draftRef.current;
      const separator = cur.content.trim() ? '\n\n' : '';
      const nextContent = `${cur.content.trim()}${separator}${cleaned}`;
      const detected = manualChipsOverride ? cur.chips : detectFocusAreas(nextContent);
      onChangeDraft({
        ...cur,
        content: nextContent,
        chips: detected,
      });
      setVoiceNotice({ type: 'info', text: 'Voice note added & punctuated' });
      setTimeout(() => setVoiceNotice(null), 2800);
    } catch {
      const cur = draftRef.current;
      const separator = cur.content.trim() ? '\n\n' : '';
      onChangeDraft({
        ...cur,
        content: `${cur.content.trim()}${separator}${rawText}`,
      });
      setVoiceNotice(null);
    } finally {
      setIsCleaningVoice(false);
    }
  };

  const handleMicClick = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceNotice({
        type: 'error',
        text: 'Live microphone speech-to-text is not supported in this browser. Use the quick transcript cleaner instead.',
      });
      setVoiceFallbackOpen(true);
      return;
    }

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = true;

      let finalCollected = '';
      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalCollected += ` ${transcript}`;
          } else {
            interim += transcript;
          }
        }
        setInterimTranscript(interim.trim());
      };

      recognition.onerror = (event) => {
        setIsRecording(false);
        setInterimTranscript('');
        const msg =
          event.error === 'not-allowed'
            ? 'Microphone permission was denied. Allow mic access in browser settings or paste a transcript.'
            : 'Microphone unavailable right now. You can paste a spoken transcript below.';
        setVoiceNotice({ type: 'error', text: msg });
      };

      recognition.onend = () => {
        setIsRecording(false);
        setInterimTranscript('');
        if (finalCollected.trim()) {
          handleVoiceCleanAndAppend(finalCollected.trim());
        }
      };

      recognitionRef.current = recognition;
      setVoiceNotice(null);
      recognition.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
      setVoiceNotice({
        type: 'error',
        text: 'Could not access microphone. You can still use the transcript cleaner.',
      });
      setVoiceFallbackOpen(true);
    }
  };

  const handleLoadSampleRawDump = () => {
    const sampleText = `- spent ~3 hrs debugging why the cosine similarity search kept returning random paragraphs, realized i forgot to L2-normalize vectors before dot product!! finally fixed it at 5pm
- skipped lunch because of back-to-back compiler lab, felt super drained around 6pm ngl
- forced myself to do a 35 min run + cold shower -> total mental reset, energy came right back
- coffee with Aarav, sketched the dark-mode editorial layout & decided on Instrument Serif
- note to self: never stack heavy paper reading right after 3hr labs
- todo: finish CIA-3 presentation slides tomorrow morning, email Prof. Nair about dataset rubric, and test localStorage JSON export`;

    setManualChipsOverride(false);
    onChangeDraft({
      ...draft,
      title: 'Messy Thursday — RAG Pipeline, Gym & Viva Prep',
      chips: detectFocusAreas(sampleText),
      content: sampleText,
    });
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full overflow-y-auto px-4 sm:px-8 lg:px-12 py-6 sm:py-8">
      <div className="max-w-3xl w-full mx-auto">
        {/* Top Editorial Meta Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs uppercase tracking-widest text-[#9CA3AF]">
              {entryDateFormatted}
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-[#171A21] border border-[#262B36] text-[#F5B742] inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {entryTimeLabel}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleLoadSampleRawDump}
              className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg bg-[#171A21] border border-[#262B36] text-[#F5B742] hover:border-[#F5B742]/50 hover:bg-[#1D212B] transition-all"
              title="Load a messy daily brain-dump to test AI summarisation"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Try Sample Raw Dump</span>
            </button>
            <button
              onClick={onOpenMobileDrawer}
              className="xl:hidden flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-[#171A21] border border-[#262B36] text-[#4ECDC4]"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              AI Drawer
            </button>
          </div>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl text-[#F3F4F6] tracking-tight mb-1.5">
          {getGreeting()}, {settings.userName || 'Friend'}.
        </h1>
        <p className="text-sm text-[#9CA3AF] mb-5 leading-relaxed">
          {settings.dailyPrompt}
        </p>

        {/* Voice-First Primary Capture Bar */}
        <div className="mb-6 p-3.5 rounded-2xl bg-[#171A21] border border-[#262B36] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={handleMicClick}
                disabled={isCleaningVoice}
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 ${
                  isRecording
                    ? 'bg-[#FF6B6B] text-[#0F1115] shadow-lg shadow-[#FF6B6B]/25'
                    : 'bg-[#F5B742] hover:bg-[#f7c564] text-[#0F1115] shadow-lg shadow-[#F5B742]/15'
                }`}
              >
                {isCleaningVoice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isRecording ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
                <span>
                  {isCleaningVoice
                    ? 'Polishing Voice...'
                    : isRecording
                    ? 'Stop & Clean Voice'
                    : 'Start Voice Entry'}
                </span>
              </button>

              {isRecording && (
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Pulsing Amber Waveform */}
                  <div className="flex items-center gap-1 h-5 shrink-0" aria-hidden="true">
                    {[0.4, 0.9, 0.6, 1.0, 0.5].map((h, i) => (
                      <motion.span
                        key={i}
                        animate={{ scaleY: [0.35, h, 0.35] }}
                        transition={{
                          repeat: Infinity,
                          duration: 0.75,
                          delay: i * 0.1,
                        }}
                        className="w-1 h-4 rounded-full bg-[#F5B742] origin-center"
                      />
                    ))}
                  </div>
                  <span className="text-xs text-[#F3F4F6] truncate">
                    {interimTranscript || 'Listening... speak naturally'}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setVoiceFallbackOpen(true)}
              className="text-[11px] font-mono text-[#9CA3AF] hover:text-[#4ECDC4] transition-colors"
            >
              Paste Transcript
            </button>
          </div>
          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
            Speak naturally—Smriti adds punctuation and detects focus areas automatically.
          </p>
        </div>

        {/* Inline Voice Permission / Support Notice */}
        {voiceNotice && (
          <div
            className={`mb-5 p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              voiceNotice.type === 'error'
                ? 'bg-[#FF6B6B]/10 border-[#FF6B6B]/40 text-[#FF6B6B]'
                : 'bg-[#4ECDC4]/10 border-[#4ECDC4]/40 text-[#4ECDC4]'
            }`}
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {voiceNotice.text}
            </span>
            {voiceNotice.type === 'error' && (
              <button
                onClick={() => setVoiceFallbackOpen(true)}
                className="font-mono underline shrink-0"
              >
                Open Cleaner
              </button>
            )}
          </div>
        )}

        {/* Entry Title */}
        <input
          type="text"
          value={draft.title}
          onChange={(e) => onChangeDraft({ ...draft, title: e.target.value })}
          placeholder="Give today's entry a headline (or leave blank to auto-title)..."
          className="w-full bg-transparent font-serif text-2xl sm:text-3xl text-[#F3F4F6] placeholder-[#9CA3AF]/40 focus:outline-none border-b border-[#262B36] focus:border-[#F5B742]/60 pb-3 mb-5 transition-colors"
        />

        {/* Auto-Detected Focus Chips (Click to Override) */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#4ECDC4] flex items-center gap-1 mr-1">
            <Sparkles className="w-3 h-3" />
            {manualChipsOverride ? 'Focus (Custom):' : 'Auto-detected Focus:'}
          </span>
          {QUICK_CHIPS.map((chip) => {
            const active = (draft.chips || []).includes(chip.id);
            return (
              <button
                key={chip.id}
                onClick={() => toggleChip(chip.id)}
                title={
                  active
                    ? 'Auto-detected from your note (click to remove)'
                    : 'Click to add this focus tag'
                }
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all border ${
                  active
                    ? 'bg-[#1D212B] text-[#F3F4F6]'
                    : 'bg-transparent text-[#9CA3AF]/60 border-[#262B36]/70 hover:border-[#3A4152] hover:text-[#F3F4F6]'
                }`}
                style={
                  active
                    ? {
                        borderColor: chip.color,
                        boxShadow: `0 0 0 1px ${chip.color}33`,
                      }
                    : undefined
                }
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-full mr-1.5"
                  style={{ backgroundColor: chip.color }}
                />
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Distraction-Free Writing Surface */}
        <div className="editorial-card p-4 sm:p-6 mb-5 focus-within:border-[#F5B742]/50">
          <textarea
            value={draft.content}
            onChange={(e) =>
              onChangeDraft({ ...draft, content: e.target.value })
            }
            rows={11}
            placeholder="Write freely about your day—Smriti automatically detects your focus areas, mood, and action items..."
            className="w-full bg-transparent text-[#F3F4F6] placeholder-[#9CA3AF]/40 text-[15px] leading-relaxed resize-y focus:outline-none min-h-[220px]"
          />

          {/* Bottom Desk Telemetry & Actions */}
          <div className="pt-4 mt-4 border-t border-[#262B36] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono text-[#9CA3AF] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                {wordCount} words
              </span>

              {/* Distinct Animated Live Mood Pill */}
              <AnimatePresence mode="wait">
                <motion.span
                  key={liveMood.label}
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.18 }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[11px]"
                  style={{
                    color: liveMood.color,
                    backgroundColor: liveMood.bg,
                    borderColor: `${liveMood.color}44`,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: liveMood.color }}
                  />
                  {liveMood.label}
                </motion.span>
              </AnimatePresence>

              {draftSaved && !savedFeedback && (
                <span className="font-mono text-[10px] text-[#4ECDC4]">
                  Draft saved
                </span>
              )}

              <span className="hidden md:inline-flex items-center gap-1 font-mono text-[10px] text-[#9CA3AF]/70">
                <Lock className="w-3 h-3" /> Private to your account
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Save Entry */}
              <button
                onClick={onSaveEntry}
                disabled={!draft.content.trim()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-[#1D212B] border border-[#262B36] text-[#F3F4F6] hover:border-[#4ECDC4]/60 disabled:opacity-40 transition-all"
              >
                {savedFeedback ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4ECDC4]" />
                    <span className="text-[#4ECDC4]">Saved</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5 text-[#4ECDC4]" />
                    <span>Save Entry</span>
                  </>
                )}
              </button>

              {/* Quick Summarize Trigger on mobile/tablet */}
              <button
                onClick={onGenerateSummary}
                disabled={isSummarizing || draft.content.trim().length === 0}
                className="xl:hidden flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#F5B742] text-[#0F1115] hover:bg-[#f7c564] disabled:opacity-40 transition-all"
              >
                {isSummarizing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Summarize</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Graceful Voice-to-Diary Fallback Modal */}
      <AnimatePresence>
        {voiceFallbackOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="editorial-card max-w-lg w-full p-6"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-2xl text-[#F3F4F6] flex items-center gap-2">
                  <Wand2 className="w-5 h-5 text-[#F5B742]" />
                  Voice Transcript Cleaner
                </h3>
                <button
                  onClick={() => setVoiceFallbackOpen(false)}
                  className="text-xs font-mono text-[#9CA3AF] hover:text-[#F3F4F6]"
                >
                  ESC
                </button>
              </div>
              <p className="text-xs text-[#9CA3AF] mb-4">
                Paste or type a messy spoken transcript below (or load a sample), and Smriti will remove filler words and add punctuation.
              </p>
              <textarea
                value={voiceFallbackText}
                onChange={(e) => setVoiceFallbackText(e.target.value)}
                rows={4}
                placeholder='e.g. "um so today I like spent two hours fixing the react chart and uh went for a run, need to finish slides tomorrow"'
                className="w-full rounded-xl bg-[#0F1115] border border-[#262B36] p-3 text-sm text-[#F3F4F6] placeholder-[#9CA3AF]/40 focus:outline-none focus:border-[#F5B742] mb-4"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() =>
                    setVoiceFallbackText(
                      'um so today I basically spent like two hours debugging the RAG pipeline and uh finally got the embeddings working, then went for a quick 30 minute walk, need to prep the presentation slides tomorrow'
                    )
                  }
                  className="text-xs font-mono text-[#4ECDC4] hover:underline"
                >
                  Load messy voice sample
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setVoiceFallbackOpen(false)}
                    className="px-3.5 py-2 rounded-xl text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      const txt = voiceFallbackText;
                      setVoiceFallbackOpen(false);
                      setVoiceFallbackText('');
                      await handleVoiceCleanAndAppend(txt);
                    }}
                    disabled={!voiceFallbackText.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F5B742] text-[#0F1115] hover:bg-[#f7c564] disabled:opacity-40"
                  >
                    Clean & Insert
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
