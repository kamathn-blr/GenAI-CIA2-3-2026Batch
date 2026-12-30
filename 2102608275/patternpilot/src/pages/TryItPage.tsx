import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Code2,
  Compass,
  FileCode2,
  Info,
  ScanSearch,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import { ALLOWED_LANGUAGES, DESIGN_PATTERNS, type SupportedLanguage } from '../../shared/patterns';
import { SAMPLE_EXAMPLES } from '../../shared/examples';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  deleteUserAnalysis,
  listUserAnalyses,
  saveAnalysisRecord,
  type AnalysisRecord,
} from '../lib/userData';
import { CategoryLabel, getCategoryColorClasses } from '../components/CategoryLabel';
import { CodeBlock } from '../components/CodeBlock';
import { CodeDiffView } from '../components/CodeDiffView';
import { CopyMarkdownButton } from '../components/CopyMarkdownButton';
import {
  buildAntiPatternsMarkdown,
  buildIdentifyMarkdown,
  buildRecommendMarkdown,
  buildRefactorMarkdown,
} from '../lib/exportMarkdown';
import { CustomSelect, type CustomSelectOption } from '../components/CustomSelect';
import { HelpTooltip } from '../components/HelpTooltip';
import { HistoryDrawer } from '../components/HistoryDrawer';
import { MermaidDiagram } from '../components/MermaidDiagram';
import { AnimatedHeading, PREMIUM_EASE, Reveal } from '../components/MotionPrimitives';

type TabKey = 'identify' | 'recommend' | 'antipatterns';

interface IdentifyResult {
  pattern: string;
  category: string;
  confidence: number;
  summary: string;
  why: string;
  keyClues: string[];
  mermaid?: string;
}

interface RecommendationItem {
  pattern: string;
  category: string;
  fitScore: number;
  whyItFits: string;
  whenNotToUse: string;
  exampleCode: string;
}

interface RecommendResult {
  recommendations: RecommendationItem[];
  mermaid?: string;
  beginnerTip?: string;
}

interface AntiPatternIssue {
  name: string;
  severity: 'low' | 'medium' | 'high';
  explanation: string;
  fixHint: string;
}

interface AntiPatternsResult {
  summary: string;
  issues: AntiPatternIssue[];
  suggestedPattern: string;
  suggestedCategory: string;
}

interface RefactorResult {
  refactoredCode: string;
  changesSummary: string[];
  mermaid?: string;
  pattern: string;
}

const TABS: { key: TabKey; label: string }[] = [
  { key: 'identify', label: 'I have code' },
  { key: 'recommend', label: 'I have a problem' },
  { key: 'antipatterns', label: 'Messy code' },
];

const SAMPLE_OPTIONS: CustomSelectOption<string>[] = SAMPLE_EXAMPLES.map((sample) => ({
  value: sample.id,
  label: sample.label.replace(/\s*\([^)]*\)\s*$/, ''),
  meta: sample.language,
  description: sample.hint,
}));

const LANGUAGE_OPTIONS: CustomSelectOption<SupportedLanguage>[] = ALLOWED_LANGUAGES.map((lang) => ({
  value: lang,
  label: lang,
}));

const EXAMPLE_PROBLEM_PROMPT =
  "I'm building an e-commerce checkout where customers can pay with credit card, PayPal, or crypto, and I want to add new payment methods later without rewriting the checkout function.";

class ApiRequestError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
  }
}

const SEVERITY_META = {
  low: {
    label: 'Low',
    icon: Info,
    classes: 'text-sky-700 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/60 dark:border-sky-800/70',
  },
  medium: {
    label: 'Medium',
    icon: AlertTriangle,
    classes: 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/60 dark:border-amber-800/70',
  },
  high: {
    label: 'High',
    icon: AlertCircle,
    classes: 'text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/60 dark:border-rose-800/70',
  },
};

function FriendlyLoader({ message }: { message: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.24, ease: PREMIUM_EASE }}
      className="ev-panel-card p-6"
    >
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f2efff] dark:bg-[#231a54]/70">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 1.1, ease: 'linear' }}
            className="h-4 w-4 rounded-full border-2 border-[#d8d0ff] border-t-[#5b3df5] dark:border-[#4b38b3]/65 dark:border-t-[#b4a6ff]"
          />
        </div>
        <p className="font-display text-sm font-medium text-[#0c0e1f] dark:text-[#e8e9f8]">
          {message}
        </p>
      </div>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="ev-shimmer h-3.5 w-24 rounded-full" />
            <div className="ev-shimmer h-7 w-48 rounded-lg" />
          </div>
          <div className="ev-shimmer h-2.5 w-40 rounded-full" />
        </div>
        <div className="space-y-2.5 border-t hairline-rule pt-4">
          <div className="ev-shimmer h-3.5 w-full rounded-full" />
          <div className="ev-shimmer h-3.5 w-11/12 rounded-full" />
          <div className="ev-shimmer h-3.5 w-3/4 rounded-full" />
        </div>
      </div>
    </motion.div>
  );
}

function buildPatternProblemPrompt(patternName: string): string {
  const normalized = patternName.trim().toLowerCase();
  const match = DESIGN_PATTERNS.find(
    (p) => p.name.toLowerCase() === normalized || p.id === normalized
  );
  if (match?.whenToUse[0]) {
    const raw = match.whenToUse[0].trim().replace(/\.$/, '');
    const scenario = raw.charAt(0).toLowerCase() + raw.slice(1);
    return `I am building a software feature that requires ${scenario}. Which design pattern fits best, and how should I structure it cleanly with example code?`;
  }
  return `I am building a software feature where I want to apply the ${patternName} design pattern cleanly to keep components decoupled and easy to extend.`;
}

interface TryItPageProps {
  search?: string;
  onNavigate?: (path: string) => void;
  onReplaceSearch?: (nextSearch: string) => void;
}

export function TryItPage({ search = '', onNavigate, onReplaceSearch }: TryItPageProps) {
  const { user, profile, authReady, profileReady, authBusy, signInWithGoogle, savePreferredLanguage } =
    useAuth();
  const { showToast } = useToast();
  const uid = user?.uid ?? null;

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    const tab = params.get('tab');
    if (tab === 'identify' || tab === 'recommend' || tab === 'antipatterns') return tab;
    return 'identify';
  });
  const [selectedExample, setSelectedExample] = useState('');
  const [historyOpen, setHistoryOpen] = useState(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    return params.get('history') === '1';
  });
  const [historyItems, setHistoryItems] = useState<AnalysisRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [deletingHistoryId, setDeletingHistoryId] = useState<string | null>(null);

  // Tab 1 state
  const [identifyCode, setIdentifyCode] = useState('');
  const [identifyLang, setIdentifyLang] = useState<SupportedLanguage>('Python');
  const [identifyLoading, setIdentifyLoading] = useState(false);
  const [identifyError, setIdentifyError] = useState<string | null>(null);
  const [identifyErrorCode, setIdentifyErrorCode] = useState<string | null>(null);
  const [identifyResult, setIdentifyResult] = useState<IdentifyResult | null>(null);

  // Tab 2 state
  const [problemText, setProblemText] = useState(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    const qParam = params.get('q');
    if (qParam && qParam.trim()) return qParam.trim();
    const patternParam = params.get('pattern');
    if (!patternParam) return '';
    return buildPatternProblemPrompt(patternParam);
  });
  const [recommendLang, setRecommendLang] = useState<SupportedLanguage>('Python');
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [recommendError, setRecommendError] = useState<string | null>(null);
  const [recommendErrorCode, setRecommendErrorCode] = useState<string | null>(null);
  const [recommendResult, setRecommendResult] = useState<RecommendResult | null>(null);
  const [refactorView, setRefactorView] = useState<'split' | 'diff'>('split');

  // Tab 3 state
  const [messyCode, setMessyCode] = useState('');
  const [messyLang, setMessyLang] = useState<SupportedLanguage>('JavaScript');
  const [messyLoading, setMessyLoading] = useState(false);
  const [messyError, setMessyError] = useState<string | null>(null);
  const [messyErrorCode, setMessyErrorCode] = useState<string | null>(null);
  const [messyResult, setMessyResult] = useState<AntiPatternsResult | null>(null);
  const [refactorLoading, setRefactorLoading] = useState(false);
  const [refactorResult, setRefactorResult] = useState<RefactorResult | null>(null);

  // Sync URL query params when navigating within /app (e.g. from Command Palette or Menu)
  useEffect(() => {
    if (!search) return;
    const params = new URLSearchParams(search);
    const tab = params.get('tab');
    if (tab === 'identify' || tab === 'recommend' || tab === 'antipatterns') {
      setActiveTab(tab);
    }
    if (params.get('history') === '1') {
      setHistoryOpen(true);
    }
    const qParam = params.get('q');
    if (qParam && qParam.trim()) {
      setActiveTab('recommend');
      setProblemText(qParam.trim());
      setRecommendError(null);
      setRecommendErrorCode(null);
      setRecommendResult(null);
    }
    const patternParam = params.get('pattern');
    if (patternParam) {
      setActiveTab('recommend');
      setProblemText(buildPatternProblemPrompt(patternParam));
      setRecommendError(null);
      setRecommendErrorCode(null);
      setRecommendResult(null);
    }
  }, [search]);

  // Reset user-scoped state cleanly on sign-out or account switch
  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setHistoryItems([]);
      setHistoryLoading(false);
      setIdentifyResult(null);
      setRecommendResult(null);
      setMessyResult(null);
      setRefactorResult(null);
      return;
    }

    if (!profileReady) return;

    let cancelled = false;
    setHistoryLoading(true);
    listUserAnalyses(uid)
      .then((items) => {
        if (!cancelled) setHistoryItems(items);
      })
      .catch(() => {
        if (!cancelled) {
          showToast('Could not load your saved history.', 'error');
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, profileReady, uid, showToast]);

  // Apply user's saved preferred language once per sign-in (so changing one tab or loading a sample won't overwrite the others)
  const appliedPrefUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!uid) {
      appliedPrefUidRef.current = null;
      return;
    }
    if (!profileReady || !profile?.preferredLanguage) return;
    if (appliedPrefUidRef.current === uid) return;
    appliedPrefUidRef.current = uid;
    setIdentifyLang(profile.preferredLanguage);
    setRecommendLang(profile.preferredLanguage);
    setMessyLang(profile.preferredLanguage);
  }, [profileReady, profile?.preferredLanguage, uid]);

  const handleLanguageChange = (
    setter: (lang: SupportedLanguage) => void,
    lang: SupportedLanguage
  ) => {
    setter(lang);
    if (uid && profileReady) {
      void savePreferredLanguage(lang);
    }
  };

  const handleDeleteHistory = useCallback(
    async (id: string) => {
      if (!uid) return;
      setDeletingHistoryId(id);
      try {
        await deleteUserAnalysis(uid, id);
        setHistoryItems((prev) => prev.filter((item) => item.id !== id));
        showToast('Removed from your history.');
      } catch {
        showToast('Could not delete that item. Please try again.', 'error');
      } finally {
        setDeletingHistoryId(null);
      }
    },
    [uid, showToast]
  );

  const handleRestoreHistory = useCallback((record: AnalysisRecord) => {
    setSelectedExample('');
    setRefactorView('split');
    if (record.kind === 'identify') {
      setActiveTab('identify');
      setIdentifyCode(record.inputText);
      setIdentifyLang(record.language);
      setIdentifyError(null);
      setIdentifyErrorCode(null);
      setIdentifyResult({
        pattern: record.resultPattern || record.title,
        category: record.resultCategory || 'None',
        confidence: record.confidence ?? 0,
        summary: record.resultSummary,
        why: record.why || '',
        keyClues: record.keyClues || [],
        mermaid: record.mermaid,
      });
    } else if (record.kind === 'recommend') {
      setActiveTab('recommend');
      setProblemText(record.inputText);
      setRecommendLang(record.language);
      setRecommendError(null);
      setRecommendErrorCode(null);
      setRecommendResult({
        recommendations: record.recommendations || [],
        beginnerTip: record.beginnerTip,
        mermaid: record.mermaid,
      });
    } else if (record.kind === 'antipatterns') {
      setActiveTab('antipatterns');
      setMessyCode(record.inputText);
      setMessyLang(record.language);
      setMessyError(null);
      setMessyErrorCode(null);
      setRefactorResult(null);
      setMessyResult({
        summary: record.resultSummary,
        issues: record.issues || [],
        suggestedPattern: record.resultPattern || '',
        suggestedCategory: record.resultCategory || '',
      });
    } else if (record.kind === 'refactor') {
      setActiveTab('antipatterns');
      setMessyCode(record.inputText);
      setMessyLang(record.language);
      setMessyError(null);
      setMessyErrorCode(null);
      setMessyResult({
        summary: record.resultSummary,
        issues: record.issues || [],
        suggestedPattern: record.resultPattern || '',
        suggestedCategory: record.resultCategory || '',
      });
      setRefactorResult({
        pattern: record.resultPattern || record.title,
        refactoredCode: record.outputCode || '',
        changesSummary: record.keyClues || [],
        mermaid: record.mermaid,
      });
    }
  }, []);

  const handleLoadExample = (exampleId: string) => {
    setSelectedExample(exampleId);
    const sample = SAMPLE_EXAMPLES.find((s) => s.id === exampleId);
    if (!sample) return;

    setActiveTab(sample.recommendedTab);
    if (sample.recommendedTab === 'identify') {
      setIdentifyCode(sample.code);
      setIdentifyLang(sample.language);
      setIdentifyError(null);
      setIdentifyErrorCode(null);
      setIdentifyResult(null);
    } else {
      setMessyCode(sample.code);
      setMessyLang(sample.language);
      setMessyError(null);
      setMessyErrorCode(null);
      setMessyResult(null);
      setRefactorResult(null);
    }
  };

  async function postJson<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
    if (!res.ok) {
      const isVercelProtected =
        res.status === 401 && Boolean(data?.protection?.vercel_auth_enabled);
      const msg = isVercelProtected
        ? 'This preview deployment is blocked by Vercel Authentication. Open your permanent production URL to analyze code.'
        : data?.error?.message ||
          (res.status === 404
            ? 'The backend API route was not found on this deployment.'
            : 'Something went wrong. Please try again.');
      throw new ApiRequestError(msg, data?.error?.code);
    }
    if (!data) {
      throw new Error(
        'The server did not return analysis data. Make sure the backend API is deployed and GEMINI_API_KEY is set.'
      );
    }
    return data as T;
  }

  const runIdentify = async () => {
    setIdentifyError(null);
    setIdentifyErrorCode(null);
    setIdentifyResult(null);
    setIdentifyLoading(true);
    try {
      const data = await postJson<IdentifyResult>('/api/internal/identify', {
        code: identifyCode,
        language: identifyLang,
      });
      setIdentifyResult(data);
      if (uid && profileReady) {
        saveAnalysisRecord(uid, {
          kind: 'identify',
          title: data.pattern || 'Identified pattern',
          language: identifyLang,
          inputText: identifyCode,
          resultSummary: data.summary,
          resultPattern: data.pattern,
          resultCategory: data.category,
          confidence: data.confidence,
          why: data.why,
          keyClues: data.keyClues,
          mermaid: data.mermaid,
        })
          .then((saved) => setHistoryItems((prev) => [saved, ...prev].slice(0, 50)))
          .catch(() => showToast('Could not save this result to your account.', 'error'));
      }
    } catch (err) {
      setIdentifyError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setIdentifyErrorCode(err instanceof ApiRequestError ? (err.code ?? null) : null);
    } finally {
      setIdentifyLoading(false);
    }
  };

  const runRecommend = async () => {
    setRecommendError(null);
    setRecommendErrorCode(null);
    setRecommendResult(null);
    setRecommendLoading(true);
    try {
      const data = await postJson<RecommendResult>('/api/internal/recommend', {
        problem: problemText,
        language: recommendLang,
      });
      setRecommendResult(data);
      if (uid && profileReady) {
        const top = data.recommendations?.[0];
        saveAnalysisRecord(uid, {
          kind: 'recommend',
          title: top?.pattern || 'Pattern recommendation',
          language: recommendLang,
          inputText: problemText,
          resultSummary: top?.whyItFits || data.beginnerTip || 'Recommended patterns saved.',
          resultPattern: top?.pattern,
          resultCategory: top?.category,
          confidence: top?.fitScore,
          beginnerTip: data.beginnerTip,
          recommendations: data.recommendations,
          mermaid: data.mermaid,
        })
          .then((saved) => setHistoryItems((prev) => [saved, ...prev].slice(0, 50)))
          .catch(() => showToast('Could not save this result to your account.', 'error'));
      }
    } catch (err) {
      setRecommendError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setRecommendErrorCode(err instanceof ApiRequestError ? (err.code ?? null) : null);
    } finally {
      setRecommendLoading(false);
    }
  };

  const runAntiPatterns = async () => {
    setMessyError(null);
    setMessyErrorCode(null);
    setMessyResult(null);
    setRefactorResult(null);
    setMessyLoading(true);
    try {
      const data = await postJson<AntiPatternsResult>('/api/internal/antipatterns', {
        code: messyCode,
        language: messyLang,
      });
      setMessyResult(data);
      if (uid && profileReady) {
        saveAnalysisRecord(uid, {
          kind: 'antipatterns',
          title: data.suggestedPattern
            ? `Review → ${data.suggestedPattern}`
            : 'Anti-pattern check',
          language: messyLang,
          inputText: messyCode,
          resultSummary: data.summary,
          resultPattern: data.suggestedPattern,
          resultCategory: data.suggestedCategory,
          issues: data.issues,
        })
          .then((saved) => setHistoryItems((prev) => [saved, ...prev].slice(0, 50)))
          .catch(() => showToast('Could not save this result to your account.', 'error'));
      }
    } catch (err) {
      setMessyError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setMessyErrorCode(err instanceof ApiRequestError ? (err.code ?? null) : null);
    } finally {
      setMessyLoading(false);
    }
  };

  const runRefactor = async () => {
    if (!messyResult) return;
    setMessyError(null);
    setMessyErrorCode(null);
    setRefactorLoading(true);
    try {
      const patternName =
        messyResult.suggestedPattern && messyResult.suggestedPattern !== 'None'
          ? messyResult.suggestedPattern
          : 'Clean Modular Functions';
      const data = await postJson<RefactorResult>('/api/internal/refactor', {
        code: messyCode,
        language: messyLang,
        pattern: patternName,
      });
      setRefactorResult(data);
      if (uid && profileReady) {
        saveAnalysisRecord(uid, {
          kind: 'refactor',
          title: `Refactored with ${data.pattern || patternName}`,
          language: messyLang,
          inputText: messyCode,
          resultSummary: messyResult.summary,
          resultPattern: data.pattern || patternName,
          resultCategory: messyResult.suggestedCategory,
          outputCode: data.refactoredCode,
          keyClues: data.changesSummary,
          issues: messyResult.issues,
          mermaid: data.mermaid,
        })
          .then((saved) => setHistoryItems((prev) => [saved, ...prev].slice(0, 50)))
          .catch(() => showToast('Could not save this refactor to your account.', 'error'));
      }
    } catch (err) {
      setMessyError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setMessyErrorCode(err instanceof ApiRequestError ? (err.code ?? null) : null);
    } finally {
      setRefactorLoading(false);
    }
  };

  const handleCloseHistory = useCallback(() => {
    setHistoryOpen(false);
    if (typeof window !== 'undefined' && window.location.search.includes('history=1')) {
      const params = new URLSearchParams(window.location.search);
      params.delete('history');
      const nextStr = params.toString();
      const nextSearch = nextStr ? `?${nextStr}` : '';
      if (onReplaceSearch) onReplaceSearch(nextSearch);
      else window.history.replaceState({}, '', `/app${nextSearch}`);
    }
  }, [onReplaceSearch]);

  return (
    <div className="ev-page-ambient">
      <div className="relative z-10 mx-auto max-w-5xl px-5 py-12 sm:px-6 sm:py-14">
        {/* Header + Toolbar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <AnimatedHeading
              text="Pattern Lab"
              className="font-display text-3xl font-semibold tracking-[-0.035em] text-[#0c0e1f] sm:text-[2.25rem] dark:text-white"
            />
            <Reveal immediate delay={0.08} y={8}>
              <p className="mt-1.5 text-sm text-[#565872] dark:text-[#9c9eb8]">
                Analyze snippets, get tailored pattern picks, or refactor messy logic.
              </p>
            </Reveal>
          </div>

          <Reveal immediate delay={0.14} y={10} className="flex flex-wrap items-center gap-2.5 shrink-0">
            <CustomSelect
              id="example-select"
              value={selectedExample}
              onChange={(value) => handleLoadExample(value)}
              options={SAMPLE_OPTIONS}
              placeholder="Load sample"
              ariaLabel="Load sample code"
              leadingIcon={<FileCode2 className="h-4 w-4" />}
              align="responsive"
              className="min-w-[168px]"
              menuClassName="w-72 sm:w-80"
            />

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="group inline-flex h-10 items-center gap-2 rounded-xl border border-black/[0.08] bg-white px-3.5 text-sm font-medium text-[#0c0e1f] transition-all duration-150 hover:border-black/[0.15] hover:bg-[#f6f5fc] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]/40 dark:border-white/[0.1] dark:bg-[#090d24] dark:text-[#e8e9f8] dark:hover:border-white/[0.2] dark:hover:bg-[#11163a]"
            >
              <Clock className="h-4 w-4 text-[#7b7e98] transition-colors group-hover:text-[#5b3df5] dark:text-[#7f82a0] dark:group-hover:text-[#c8bcff]" />
              <span>History</span>
              {uid && historyItems.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#7b7e98] dark:text-[#6f7292]">
                  {historyItems.length}
                </span>
              )}
            </button>
          </Reveal>
        </div>

        {/* Sliding Underline Tabs */}
        <div
          role="tablist"
          aria-label="Analysis modes"
          className="mt-8 flex gap-1 border-b hairline-rule overflow-x-auto"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`relative px-4 py-3 text-sm font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] rounded-t-lg ${
                  active
                    ? 'text-[#0c0e1f] dark:text-white'
                    : 'text-[#6c6f8a] hover:text-[#0c0e1f] dark:text-[#7f82a0] dark:hover:text-[#e2e3f4]'
                }`}
              >
                {tab.label}
                {active && (
                  <motion.span
                    layoutId="pattern-lab-tab-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#5b3df5] dark:bg-[#a796ff]"
                  />
                )}
              </button>
            );
          })}
        </div>

      {/* Tab Content */}
      <div className="mt-8">
        <AnimatePresence mode="wait">
          {activeTab === 'identify' && (
            <motion.div
              key="identify"
              initial={{ opacity: 0, y: 10, scale: 0.994 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994 }}
              transition={{ duration: 0.24, ease: PREMIUM_EASE }}
              className="space-y-6"
            >
              <div className="ev-panel-card p-6 sm:p-7">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="identify-code"
                    className="text-[15px] font-semibold tracking-[-0.015em] text-[#0c0e1f] dark:text-white"
                  >
                    Paste your code
                  </label>
                  <div className="flex items-center gap-3">
                    <CustomSelect
                      id="identify-lang"
                      size="sm"
                      align="right"
                      value={identifyLang}
                      onChange={(lang) => handleLanguageChange(setIdentifyLang, lang)}
                      options={LANGUAGE_OPTIONS}
                      ariaLabel="Programming language"
                      leadingIcon={<Code2 className="h-3.5 w-3.5" />}
                      className="min-w-[132px]"
                      menuClassName="w-40"
                    />
                  </div>
                </div>

                <textarea
                  id="identify-code"
                  value={identifyCode}
                  onChange={(e) => {
                    setIdentifyCode(e.target.value);
                    if (selectedExample) setSelectedExample('');
                    if (identifyError) {
                      setIdentifyError(null);
                      setIdentifyErrorCode(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !identifyLoading && identifyCode.trim().length >= 5) {
                      e.preventDefault();
                      void runIdentify();
                    }
                  }}
                  maxLength={6000}
                  rows={10}
                  placeholder={`class Logger:\n    _instance = None\n    ...`}
                  className="ev-input-surface w-full resize-none rounded-xl p-4 font-mono text-[13px] leading-[1.7]"
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t hairline-rule pt-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6c6f8a] dark:text-[#7f82a0]">
                    <span>Any class, function, or module</span>
                    <span aria-hidden="true" className="opacity-50">·</span>
                    <span className="font-mono tabular-nums text-[#7b7e98] dark:text-[#6f7292]">
                      {identifyCode.length} / 6000
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="hidden items-center gap-1.5 text-xs text-[#7b7e98] sm:inline-flex dark:text-[#6f7292]">
                      <kbd className="rounded-md border border-black/[0.08] bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10px] dark:border-white/[0.1] dark:bg-white/[0.05]">⌘↵</kbd>
                      <span>to run</span>
                    </span>
                    <button
                      type="button"
                      disabled={identifyLoading || identifyCode.trim().length < 5}
                      onClick={runIdentify}
                      className="ev-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]"
                    >
                      <ScanSearch className="h-4 w-4" />
                      <span>{identifyLoading ? 'Analyzing...' : 'Analyze code'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {identifyError && (
                <div
                  role="alert"
                  className={`flex flex-col gap-3 rounded-xl border px-4 py-3.5 text-sm sm:flex-row sm:items-start sm:justify-between ${
                    identifyErrorCode === 'NOT_VALID_CODE'
                      ? 'border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {identifyErrorCode === 'NOT_VALID_CODE' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div>
                      {identifyErrorCode === 'NOT_VALID_CODE' && (
                        <p className="font-semibold text-amber-950 dark:text-amber-100">
                          Not valid source code
                        </p>
                      )}
                      <p className={identifyErrorCode === 'NOT_VALID_CODE' ? 'mt-0.5 leading-relaxed' : ''}>
                        {identifyError}
                      </p>
                    </div>
                  </div>
                  {identifyErrorCode === 'NOT_VALID_CODE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIdentifyErrorCode(null);
                        handleLoadExample('singleton-py');
                      }}
                      className="shrink-0 self-start rounded-lg border border-amber-300 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-white cursor-pointer dark:border-amber-700/70 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/60 whitespace-nowrap"
                    >
                      Load sample code
                    </button>
                  )}
                </div>
              )}

              {identifyLoading && <FriendlyLoader message="Thinking about your code..." />}

              {identifyResult && !identifyLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-6"
                >
                  <div className="ev-panel-card p-6 sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <CategoryLabel category={identifyResult.category} />
                        <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.025em] text-[#0c0e1f] dark:text-white">
                          {identifyResult.pattern}
                        </h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#565872] dark:text-[#b4b6cc]">
                          {identifyResult.summary}
                        </p>
                      </div>

                      <div className="flex w-full flex-col items-start gap-3 sm:w-52 sm:items-end">
                        <CopyMarkdownButton
                          getMarkdown={() =>
                            buildIdentifyMarkdown({
                              language: identifyLang,
                              code: identifyCode,
                              pattern: identifyResult.pattern,
                              category: identifyResult.category,
                              confidence: identifyResult.confidence,
                              summary: identifyResult.summary,
                              why: identifyResult.why,
                              keyClues: identifyResult.keyClues,
                              mermaid: identifyResult.mermaid,
                            })
                          }
                        />
                        <div className="w-full">
                          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#565872] dark:text-[#9c9eb8]">
                            <span className="inline-flex items-center">
                              Confidence
                              <HelpTooltip
                                label="Confidence"
                                explanation="How sure the AI is that your code matches this pattern, from 0% to 100%."
                              />
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[#0c0e1f] dark:text-white">
                              {identifyResult.confidence}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${identifyResult.confidence}%` }}
                              transition={{ duration: 0.65, ease: PREMIUM_EASE }}
                              className={`h-full rounded-full ${getCategoryColorClasses(identifyResult.category).bar}`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 border-t hairline-rule pt-5">
                      <h3 className="text-sm font-semibold text-[#0c0e1f] dark:text-white">
                        Why?
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#565872] dark:text-[#b4b6cc]">
                        {identifyResult.why}
                      </p>
                    </div>

                    {identifyResult.keyClues?.length > 0 && (
                      <div className="mt-5">
                        <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                          Clues we spotted
                        </h3>
                        <ul className="mt-2 space-y-1.5">
                          {identifyResult.keyClues.map((clue, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-300"
                            >
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#5b3df5] dark:text-[#a796ff]" />
                              <span>{clue}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <MermaidDiagram chart={identifyResult.mermaid} />
                </motion.div>
              )}
            </motion.div>
          )}

          {activeTab === 'recommend' && (
            <motion.div
              key="recommend"
              initial={{ opacity: 0, y: 10, scale: 0.994 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994 }}
              transition={{ duration: 0.24, ease: PREMIUM_EASE }}
              className="space-y-6"
            >
              <div className="ev-panel-card p-6 sm:p-7">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="problem-input"
                    className="text-[15px] font-semibold tracking-[-0.015em] text-[#0c0e1f] dark:text-white"
                  >
                    Describe your problem in plain English
                  </label>
                  <CustomSelect
                    id="recommend-lang"
                    size="sm"
                    align="right"
                    value={recommendLang}
                    onChange={(lang) => handleLanguageChange(setRecommendLang, lang)}
                    options={LANGUAGE_OPTIONS}
                    ariaLabel="Preferred language for example code"
                    leadingIcon={<Code2 className="h-3.5 w-3.5" />}
                    className="min-w-[132px]"
                    menuClassName="w-40"
                  />
                </div>

                <textarea
                  id="problem-input"
                  value={problemText}
                  onChange={(e) => {
                    setProblemText(e.target.value);
                    if (recommendError) {
                      setRecommendError(null);
                      setRecommendErrorCode(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !recommendLoading && problemText.trim().length >= 10) {
                      e.preventDefault();
                      void runRecommend();
                    }
                  }}
                  maxLength={2000}
                  rows={5}
                  placeholder="Example: I am building a weather app and want the phone screen, website, and email alerts to update automatically whenever new temperature data arrives."
                  className="ev-input-surface w-full resize-none rounded-xl p-4 text-[14.5px] leading-[1.65]"
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t hairline-rule pt-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6c6f8a] dark:text-[#7f82a0]">
                    <span>Mention what changes often or needs flexibility</span>
                    <span aria-hidden="true" className="opacity-50">·</span>
                    <span className="font-mono tabular-nums text-[#7b7e98] dark:text-[#6f7292]">
                      {problemText.length} / 2000
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="hidden items-center gap-1.5 text-xs text-[#7b7e98] sm:inline-flex dark:text-[#6f7292]">
                      <kbd className="rounded-md border border-black/[0.08] bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10px] dark:border-white/[0.1] dark:bg-white/[0.05]">⌘↵</kbd>
                      <span>to run</span>
                    </span>
                    <button
                      type="button"
                      disabled={recommendLoading || problemText.trim().length < 10}
                      onClick={runRecommend}
                      className="ev-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]"
                    >
                      <Compass className="h-4 w-4" />
                      <span>{recommendLoading ? 'Searching patterns...' : 'Find best pattern'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {recommendError && (
                <div
                  role="alert"
                  className={`flex flex-col gap-3 rounded-xl border px-4 py-3.5 text-sm sm:flex-row sm:items-start sm:justify-between ${
                    recommendErrorCode === 'NOT_A_DESIGN_PROBLEM'
                      ? 'border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {recommendErrorCode === 'NOT_A_DESIGN_PROBLEM' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div>
                      {recommendErrorCode === 'NOT_A_DESIGN_PROBLEM' && (
                        <p className="font-semibold text-amber-950 dark:text-amber-100">
                          Not a software design problem
                        </p>
                      )}
                      <p className={recommendErrorCode === 'NOT_A_DESIGN_PROBLEM' ? 'mt-0.5 leading-relaxed' : ''}>
                        {recommendError}
                      </p>
                    </div>
                  </div>
                  {recommendErrorCode === 'NOT_A_DESIGN_PROBLEM' && (
                    <button
                      type="button"
                      onClick={() => {
                        setProblemText(EXAMPLE_PROBLEM_PROMPT);
                        setRecommendError(null);
                        setRecommendErrorCode(null);
                      }}
                      className="shrink-0 self-start rounded-lg border border-amber-300 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-white cursor-pointer dark:border-amber-700/70 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/60 whitespace-nowrap"
                    >
                      Try example prompt
                    </button>
                  )}
                </div>
              )}

              {recommendLoading && <FriendlyLoader message="Matching your problem to the best patterns..." />}

              {recommendResult && !recommendLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-6"
                >
                  <div className="flex justify-end">
                    <CopyMarkdownButton
                      getMarkdown={() =>
                        buildRecommendMarkdown({
                          language: recommendLang,
                          problem: problemText,
                          recommendations: recommendResult.recommendations,
                          beginnerTip: recommendResult.beginnerTip,
                          mermaid: recommendResult.mermaid,
                        })
                      }
                    />
                  </div>
                  {recommendResult.recommendations.map((rec, idx) => (
                    <motion.div
                      key={rec.pattern + idx}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.34, delay: idx * 0.06, ease: PREMIUM_EASE }}
                      className="ev-panel-card p-6 sm:p-7"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CategoryLabel category={rec.category} />
                          <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.025em] text-[#0c0e1f] dark:text-white">
                            {rec.pattern}
                          </h2>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#5b3df5] dark:text-[#c8bcff]">
                          {Math.round(rec.fitScore)}% fit
                        </span>
                      </div>

                      <div className="mt-5 grid gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-black/[0.06] bg-[#f4f3fb] p-4 dark:border-white/[0.065] dark:bg-[#020413]">
                          <h3 className="text-xs font-semibold text-[#565872] dark:text-[#9c9eb8]">
                            Why it fits
                          </h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#2c2f48] dark:text-[#d6d8ea]">
                            {rec.whyItFits}
                          </p>
                        </div>
                        <div className="rounded-xl border border-black/[0.06] bg-[#f4f3fb] p-4 dark:border-white/[0.065] dark:bg-[#020413]">
                          <h3 className="text-xs font-semibold text-[#565872] dark:text-[#9c9eb8]">
                            When not to use it
                          </h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#2c2f48] dark:text-[#d6d8ea]">
                            {rec.whenNotToUse}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5">
                        <CodeBlock
                          code={rec.exampleCode}
                          label={`${rec.pattern} example (${recommendLang})`}
                        />
                      </div>
                    </motion.div>
                  ))}

                  {recommendResult.beginnerTip && (
                    <div className="rounded-xl border border-[#d8d0ff] bg-[#f4f1ff]/80 px-5 py-4 text-sm text-[#2c1f75] dark:border-[#4b38b3]/60 dark:bg-[#1b1442]/45 dark:text-[#dcd5ff]">
                      <strong className="font-semibold">Friendly tip: </strong>
                      {recommendResult.beginnerTip}
                    </div>
                  )}

                  <MermaidDiagram chart={recommendResult.mermaid} />
                </motion.div>
              )}
            </motion.div>
          )}

          {activeTab === 'antipatterns' && (
            <motion.div
              key="antipatterns"
              initial={{ opacity: 0, y: 10, scale: 0.994 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994 }}
              transition={{ duration: 0.24, ease: PREMIUM_EASE }}
              className="space-y-6"
            >
              <div className="ev-panel-card p-6 sm:p-7">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center">
                    <label
                      htmlFor="messy-code"
                      className="text-[15px] font-semibold tracking-[-0.015em] text-[#0c0e1f] dark:text-white"
                    >
                      Paste messy code to review
                    </label>
                    <HelpTooltip
                      label="Anti-pattern"
                      explanation="A common coding habit that looks quick at first, but makes code hard to read or change later."
                    />
                  </div>
                  <CustomSelect
                    id="messy-lang"
                    size="sm"
                    align="right"
                    value={messyLang}
                    onChange={(lang) => handleLanguageChange(setMessyLang, lang)}
                    options={LANGUAGE_OPTIONS}
                    ariaLabel="Programming language"
                    leadingIcon={<Code2 className="h-3.5 w-3.5" />}
                    className="min-w-[132px]"
                    menuClassName="w-40"
                  />
                </div>

                <textarea
                  id="messy-code"
                  value={messyCode}
                  onChange={(e) => {
                    setMessyCode(e.target.value);
                    if (selectedExample) setSelectedExample('');
                    if (messyError) {
                      setMessyError(null);
                      setMessyErrorCode(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !messyLoading && messyCode.trim().length >= 5) {
                      e.preventDefault();
                      void runAntiPatterns();
                    }
                  }}
                  maxLength={6000}
                  rows={10}
                  placeholder="Paste long functions, deeply nested if/else blocks, or hard-to-read code here..."
                  className="ev-input-surface w-full resize-none rounded-xl p-4 font-mono text-[13px] leading-[1.7]"
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t hairline-rule pt-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6c6f8a] dark:text-[#7f82a0]">
                    <span>Try “Messy code” from Load sample above</span>
                    <span aria-hidden="true" className="opacity-50">·</span>
                    <span className="font-mono tabular-nums text-[#7b7e98] dark:text-[#6f7292]">
                      {messyCode.length} / 6000
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="hidden items-center gap-1.5 text-xs text-[#7b7e98] sm:inline-flex dark:text-[#6f7292]">
                      <kbd className="rounded-md border border-black/[0.08] bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10px] dark:border-white/[0.1] dark:bg-white/[0.05]">⌘↵</kbd>
                      <span>to run</span>
                    </span>
                    <button
                      type="button"
                      disabled={messyLoading || messyCode.trim().length < 5}
                      onClick={runAntiPatterns}
                      className="ev-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]"
                    >
                      <ShieldAlert className="h-4 w-4" />
                      <span>{messyLoading ? 'Checking code...' : 'Spot bad habits'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {messyError && (
                <div
                  role="alert"
                  className={`flex flex-col gap-3 rounded-xl border px-4 py-3.5 text-sm sm:flex-row sm:items-start sm:justify-between ${
                    messyErrorCode === 'NOT_VALID_CODE'
                      ? 'border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {messyErrorCode === 'NOT_VALID_CODE' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div>
                      {messyErrorCode === 'NOT_VALID_CODE' && (
                        <p className="font-semibold text-amber-950 dark:text-amber-100">
                          Not valid source code
                        </p>
                      )}
                      <p className={messyErrorCode === 'NOT_VALID_CODE' ? 'mt-0.5 leading-relaxed' : ''}>
                        {messyError}
                      </p>
                    </div>
                  </div>
                  {messyErrorCode === 'NOT_VALID_CODE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMessyErrorCode(null);
                        handleLoadExample('messy-js');
                      }}
                      className="shrink-0 self-start rounded-lg border border-amber-300 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-white cursor-pointer dark:border-amber-700/70 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/60 whitespace-nowrap"
                    >
                      Load messy sample
                    </button>
                  )}
                </div>
              )}

              {messyLoading && <FriendlyLoader message="Looking for ways to make your code cleaner..." />}

              {messyResult && !messyLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-6"
                >
                  <div className="ev-panel-card p-6 sm:p-7">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#0c0e1f] dark:text-white">
                          What we found
                        </h2>
                        <p className="mt-1 text-sm text-[#565872] dark:text-[#b4b6cc]">
                          {messyResult.summary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <CopyMarkdownButton
                          getMarkdown={() =>
                            buildAntiPatternsMarkdown({
                              language: messyLang,
                              code: messyCode,
                              summary: messyResult.summary,
                              suggestedPattern: messyResult.suggestedPattern,
                              suggestedCategory: messyResult.suggestedCategory,
                              issues: messyResult.issues,
                            })
                          }
                        />
                        <button
                          type="button"
                          disabled={refactorLoading}
                          onClick={runRefactor}
                          className="inline-flex items-center gap-2 rounded-full border border-[#c4b8ff] bg-[#f2efff] px-4 py-2 text-sm font-medium text-[#5b3df5] transition-all duration-150 hover:bg-[#e6e0ff] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 dark:border-[#6d4aff]/50 dark:bg-[#231a54]/60 dark:text-[#dcd5ff] dark:hover:bg-[#2d226a]/75"
                        >
                          <span>
                            {refactorLoading
                              ? 'Rewriting...'
                              : !messyResult.suggestedPattern || messyResult.suggestedPattern === 'None'
                                ? 'Refactor to clean code'
                                : `Refactor with ${messyResult.suggestedPattern}`}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 divide-y hairline-rule">
                      {messyResult.issues.map((issue, idx) => {
                        const meta = SEVERITY_META[issue.severity] || SEVERITY_META.medium;
                        const SevIcon = meta.icon;
                        return (
                          <div key={issue.name + idx} className="py-4 first:pt-2 last:pb-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                                {issue.name}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${meta.classes}`}
                              >
                                <SevIcon className="h-3 w-3" />
                                {meta.label} severity
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300">
                              {issue.explanation}
                            </p>
                            <p className="mt-1 text-xs font-medium text-[#5b3df5] dark:text-[#c8bcff]">
                              Fix idea: {issue.fixHint}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {refactorLoading && (
                    <FriendlyLoader message="Writing a cleaner side-by-side version..." />
                  )}

                  {refactorResult && !refactorLoading && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-6"
                    >
                      <div className="ev-panel-card p-6 sm:p-7">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#0c0e1f] dark:text-white">
                            Before & After ({refactorResult.pattern})
                          </h2>
                          <div className="flex flex-wrap items-center gap-2">
                            <CopyMarkdownButton
                              getMarkdown={() =>
                                buildRefactorMarkdown({
                                  language: messyLang,
                                  pattern: refactorResult.pattern,
                                  originalCode: messyCode,
                                  refactoredCode: refactorResult.refactoredCode,
                                  changesSummary: refactorResult.changesSummary || [],
                                  mermaid: refactorResult.mermaid,
                                })
                              }
                            />
                            <div
                              role="group"
                              aria-label="Refactor view mode"
                              className="inline-flex rounded-full border hairline-rule bg-[var(--surface-subtle)] p-0.5 text-xs font-medium"
                            >
                              {(['split', 'diff'] as const).map((view) => {
                                const active = refactorView === view;
                                return (
                                  <button
                                    key={view}
                                    type="button"
                                    onClick={() => setRefactorView(view)}
                                    className={`relative rounded-full px-3 py-1 transition-colors cursor-pointer ${
                                      active
                                        ? 'text-[#0c0e1f] dark:text-white'
                                        : 'text-[#6c6f8a] hover:text-[#0c0e1f] dark:text-[#7f82a0] dark:hover:text-white'
                                    }`}
                                  >
                                    {active && (
                                      <motion.span
                                        layoutId="refactor-view-pill"
                                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                        className="absolute inset-0 rounded-full bg-white shadow-xs dark:bg-[#191f45]"
                                      />
                                    )}
                                    <span className="relative z-10">
                                      {view === 'split' ? 'Side by side' : 'Unified diff'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {refactorResult.changesSummary?.length > 0 && (
                          <ul className="mt-3 mb-5 space-y-1.5">
                            {refactorResult.changesSummary.map((item, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-300"
                              >
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {refactorView === 'diff' ? (
                          <CodeDiffView
                            original={messyCode}
                            refactored={refactorResult.refactoredCode}
                            language={messyLang}
                          />
                        ) : (
                          <div className="grid gap-4 lg:grid-cols-2">
                            <CodeBlock
                              code={messyCode}
                              label={`Original (${messyLang})`}
                              maxHeightClass="max-h-[460px]"
                            />
                            <CodeBlock
                              code={refactorResult.refactoredCode}
                              label={`Cleaner version (${messyLang})`}
                              maxHeightClass="max-h-[460px]"
                            />
                          </div>
                        )}
                      </div>

                      <MermaidDiagram chart={refactorResult.mermaid} />
                    </motion.div>
                  )}
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <HistoryDrawer
        open={historyOpen}
        onClose={handleCloseHistory}
        signedIn={Boolean(uid)}
        authBusy={authBusy}
        onSignIn={() => {
          setHistoryOpen(false);
          if (onNavigate) onNavigate('/login');
          else void signInWithGoogle();
        }}
        items={historyItems}
        loading={historyLoading}
        onSelect={handleRestoreHistory}
        onDelete={(id) => void handleDeleteHistory(id)}
        deletingId={deletingHistoryId}
      />
      </div>
    </div>
  );
}
