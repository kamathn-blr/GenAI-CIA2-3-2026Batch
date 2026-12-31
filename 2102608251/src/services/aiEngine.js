import { formatReadableDate } from '../data/seedEntries';

// ============================================================================
// Gemini REST Client (Live Mode)
// ============================================================================
async function callGeminiAPI({ apiKey, model = 'gemini-2.5-flash', prompt, expectJson = false }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API key is missing. Add it in Settings or switch to Smart Demo Mode.');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      ...(expectJson ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 180) || res.statusText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  if (expectJson) {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(cleaned);
  }
  return text.trim();
}

// ============================================================================
// Smart Demo Mode Heuristics (100% Offline & Deterministic)
// ============================================================================
const POSITIVE_WORDS = [
  'breakthrough', 'solved', 'fixed', 'shipped', 'completed', 'finished', 'energized',
  'excited', 'happy', 'calm', 'clear', 'proud', 'pr', 'personal best', 'clicked',
  'solid', 'great', 'awesome', 'good', 'focused', 'inspired', 'restored', 'progress',
  'won', 'win', 'built', 'clean', 'insight', 'achieved', 'smooth', 'coffee',
];

const DRAIN_WORDS = [
  'drained', 'exhausted', 'tired', 'stuck', 'frustrating', 'frustrated', 'blocked',
  'late', 'overwhelmed', 'anxious', 'stress', 'stressed', 'fatigue', 'tight',
  'skipped', 'bug', 'error', '429', 'failed', 'procrastinate', 'burnout', 'heavy',
  'confused', 'headache', 'delay', 'delays',
];

const TASK_MARKERS = [
  /\bneed to\b/i,
  /\btodo\b/i,
  /\bto-do\b/i,
  /\bmust\b/i,
  /\bshould\b/i,
  /\btomorrow\b/i,
  /\bfollow up\b/i,
  /\bsubmit\b/i,
  /\bfinish\b/i,
  /\bprep(?:are)?\b/i,
  /\bemail\b/i,
  /\bwrite\b/i,
  /\bremind myself\b/i,
  /\brevise\b/i,
];

const LEARNING_MARKERS = [
  /\blearned\b/i,
  /\bclicked\b/i,
  /\brealized\b/i,
  /\bnote to self\b/i,
  /\bdiscovered\b/i,
  /\binsight\b/i,
  /\bwhy\b/i,
  /\bprevents\b/i,
  /\bbecause\b/i,
  /\blesson\b/i,
];

const WIN_MARKERS = [
  /\bfixed\b/i,
  /\bcompleted\b/i,
  /\bbuilt\b/i,
  /\bshipped\b/i,
  /\bhit a\b/i,
  /\bpersonal best\b/i,
  /\bsolved\b/i,
  /\bmastered\b/i,
  /\bstarted\b/i,
  /\bdesigned\b/i,
  /\bworkout\b/i,
  /\brun\b/i,
];

const TAG_KEYWORDS = {
  '#coding': ['code', 'coding', 'debug', 'api', 'react', 'pipeline', 'vector', 'json', 'script', 'git', 'ui', 'frontend'],
  '#gen-ai': ['llm', 'gemini', 'rag', 'embedding', 'prompt', 'attention', 'transformer', 'model', 'ai'],
  '#study': ['study', 'lecture', 'quiz', 'exam', 'paper', 'read', 'reading', 'notes', 'math', 'viva', 'rubric'],
  '#fitness': ['run', 'gym', 'workout', 'mobility', 'stretch', 'dips', 'cardio', 'walk'],
  '#mindfulness': ['calm', 'reflect', 'reflection', 'coffee', 'reset', 'journal', 'meditate', 'sleep'],
  '#energy-drain': ['drained', 'fatigue', 'exhausted', 'late', '429', 'stuck', 'burnout'],
  '#planning': ['milestone', 'plan', 'roadmap', 'todo', 'schedule', 'friday', 'monday'],
};

function splitSentences(text) {
  return text
    .split(/\n+/)
    .flatMap((line) => line.replace(/^[-*•]\s*/, '').split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter((s) => s.length > 8);
}

function analyzeMoodAndEnergy(text) {
  const lower = text.toLowerCase();
  let pos = 0;
  let neg = 0;
  POSITIVE_WORDS.forEach((w) => {
    if (lower.includes(w)) pos += 1;
  });
  DRAIN_WORDS.forEach((w) => {
    if (lower.includes(w)) neg += 1;
  });

  const rawScore = 6 + pos * 0.7 - neg * 0.85;
  const energyScore = Math.max(1, Math.min(10, Math.round(rawScore)));

  let mood = 'Reflective & Balanced';
  if (energyScore >= 8 && pos > neg) mood = 'Energized & Focused';
  else if (energyScore >= 7 && lower.includes('calm')) mood = 'Calm & Grounded';
  else if (energyScore <= 4 && neg > pos) mood = 'Drained & Overextended';
  else if (neg > 0 && pos > 0) mood = 'Tired but Accomplished';
  else if (pos > neg) mood = 'Motivated & Steady';

  return { mood, energyScore };
}

function estimateTimeDistribution(text, chips = []) {
  const lower = text.toLowerCase();
  const buckets = {
    Coding: 0,
    Study: 0,
    Fitness: 0,
    Social: 0,
    Idea: 0,
    Reflection: 0,
  };

  chips.forEach((c) => {
    if (buckets[c] !== undefined) buckets[c] += 1.0;
  });

  if (/\b(code|debug|api|react|pipeline|ui|build|ship)\b/i.test(lower)) buckets.Coding += 2.0;
  if (/\b(study|lecture|paper|quiz|read|notes|viva)\b/i.test(lower)) buckets.Study += 1.8;
  if (/\b(run|gym|workout|walk|mobility|stretch)\b/i.test(lower)) buckets.Fitness += 0.8;
  if (/\b(coffee|sync|team|friend|aarav|maya|talk|dinner)\b/i.test(lower)) buckets.Social += 0.9;
  if (/\b(idea|sketch|prototype|brainstorm|concept)\b/i.test(lower)) buckets.Idea += 0.7;
  if (/\b(reflect|mindset|journal|procrastinat|feel|sleep)\b/i.test(lower)) buckets.Reflection += 0.7;

  const entries = Object.entries(buckets)
    .filter(([, hrs]) => hrs > 0)
    .map(([name, hours]) => ({ name, hours: Number(hours.toFixed(1)) }));

  if (entries.length === 0) {
    return [{ name: 'Reflection', hours: 1.0 }];
  }
  return entries;
}

function generateFollowUpQuestion(text, mood, energyScore) {
  const lower = text.toLowerCase();
  if (/drained|fatigue|exhausted|late|429|stuck|skipped lunch|tight/.test(lower) || energyScore <= 5) {
    return 'You mentioned feeling drained—what is one small boundary or recovery habit you can protect tomorrow?';
  }
  if (/breakthrough|fixed|solved|personal best|pr|shipped/.test(lower) || energyScore >= 8) {
    return 'You hit strong momentum today—what specific condition helped you lock into that flow state?';
  }
  if (/coffee|aarav|maya|team|sync|group|friend/.test(lower)) {
    return 'How did today’s conversations shift your perspective or clarity on your next milestone?';
  }
  if (/study|lecture|paper|quiz|viva|exam/.test(lower)) {
    return 'Which concept from today’s study session still feels fuzzy enough to revisit first tomorrow?';
  }
  return `Feeling ${mood.toLowerCase()}—what is the single most meaningful 15-minute step you want to start with tomorrow?`;
}

function demoSummarize(text, chips = []) {
  const sentences = splitSentences(text);
  const { mood, energyScore } = analyzeMoodAndEnergy(text);

  const wins = [];
  const learnings = [];
  const pendingTasks = [];

  sentences.forEach((s) => {
    if (TASK_MARKERS.some((rx) => rx.test(s)) && pendingTasks.length < 4) {
      pendingTasks.push(s.replace(/^(still |note to self:\s*)/i, ''));
    } else if (LEARNING_MARKERS.some((rx) => rx.test(s)) && learnings.length < 3) {
      learnings.push(s);
    } else if (WIN_MARKERS.some((rx) => rx.test(s)) && wins.length < 4) {
      wins.push(s);
    }
  });

  if (wins.length === 0 && sentences.length > 0) {
    wins.push(sentences[0]);
  }
  if (learnings.length === 0) {
    learnings.push(
      energyScore <= 5
        ? 'Noticed signs of cognitive fatigue; pacing deep-work blocks will protect tomorrow’s energy.'
        : 'Captured structured progress and maintained clarity on priorities.'
    );
  }
  if (pendingTasks.length === 0) {
    pendingTasks.push('Review today’s notes and set the first 15-minute focus block for tomorrow.');
  }

  // Build 2-line TL;DR
  const line1 = sentences[0] || 'Logged a concise reflection on today’s activities and focus.';
  const line2 =
    sentences.find((s, i) => i > 0 && (WIN_MARKERS.some((r) => r.test(s)) || DRAIN_WORDS.some((w) => s.toLowerCase().includes(w)))) ||
    `Overall mood felt ${mood.toLowerCase()} with an energy score of ${energyScore}/10.`;

  const lower = text.toLowerCase();
  const tags = [];
  Object.entries(TAG_KEYWORDS).forEach(([tag, words]) => {
    if (words.some((w) => lower.includes(w))) tags.push(tag);
  });
  chips.forEach((c) => {
    const t = `#${c.toLowerCase()}`;
    if (!tags.includes(t)) tags.push(t);
  });

  return {
    tldr: `${line1}\n${line2}`,
    wins,
    learnings,
    pendingTasks,
    mood,
    energyScore,
    followUpQuestion: generateFollowUpQuestion(text, mood, energyScore),
    tags: tags.slice(0, 5),
    timeDistribution: estimateTimeDistribution(text, chips),
  };
}

// ============================================================================
// Public AI Engine API
// ============================================================================
const FOCUS_RULES = {
  Coding: [
    'code', 'coding', 'debug', 'debugging', 'api', 'react', 'pipeline', 'vector',
    'embedding', 'embeddings', 'json', 'script', 'git', 'ui', 'frontend', 'backend',
    'css', 'tailwind', 'vite', 'bug', '429', 'cors', 'schema', 'recharts', 'function',
    'deploy', 'vercel', 'test', 'tests', 'rag', 'llm', 'prompt',
  ],
  Study: [
    'study', 'studying', 'lecture', 'lectures', 'quiz', 'exam', 'paper', 'papers',
    'read', 'reading', 'notes', 'math', 'viva', 'rubric', 'assignment', 'chapter',
    'chapters', 'course', 'professor', 'prof', 'lab', 'labs', 'revision', 'revise',
    'attention', 'transformer', 'transformers', 'neural', 'compiler',
  ],
  Fitness: [
    'run', 'running', 'gym', 'workout', 'mobility', 'stretch', 'stretching', 'dips',
    'cardio', 'walk', 'walking', 'push-pull', 'weights', 'lift', 'lifting', 'yoga',
    'shower', 'exercise', 'jog', 'steps', 'lake',
  ],
  Social: [
    'coffee', 'friend', 'friends', 'team', 'teammate', 'teammates', 'sync', 'group',
    'dinner', 'lunch', 'talk', 'chat', 'met', 'meeting', 'call', 'aarav', 'maya',
    'family', 'hangout',
  ],
  Idea: [
    'idea', 'ideas', 'sketch', 'sketched', 'prototype', 'brainstorm', 'concept',
    'design', 'typography', 'layout', 'feature', 'roadmap', 'milestone', 'milestones',
    'plan', 'planned', 'architecture', 'vision', 'invent',
  ],
  Reflection: [
    'reflect', 'reflected', 'reflection', 'mindset', 'journal', 'procrastinate',
    'procrastination', 'feel', 'felt', 'feeling', 'sleep', 'bedtime', 'tired',
    'drained', 'fatigue', 'calm', 'grateful', 'gratitude', 'note to self', 'reset',
    'energy', 'motivation', 'overwhelmed', 'remind myself',
  ],
};

export function detectFocusAreas(text = '') {
  const lower = text.toLowerCase();
  if (!lower.trim()) return [];

  const scores = Object.entries(FOCUS_RULES).map(([area, keywords]) => {
    let score = 0;
    keywords.forEach((kw) => {
      // Word-boundary match for short words, substring for multi-word
      if (kw.includes(' ')) {
        if (lower.includes(kw)) score += 2;
      } else {
        const rx = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (rx.test(lower)) score += 1;
      }
    });
    return { area, score };
  });

  const matched = scores
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((s) => s.area);

  return matched.length > 0 ? matched : ['Reflection'];
}

export async function summarizeEntry(text, chips = [], settings) {
  if (!text || text.trim().length < 12) {
    throw new Error('Please write at least a couple of sentences before summarising.');
  }

  const autoFocus = chips?.length > 0 ? chips : detectFocusAreas(text);

  if (settings?.aiMode === 'live' && settings?.geminiApiKey?.trim()) {
    const prompt = `You are Smriti, a calm, insightful personal diary assistant.
Analyze the following diary entry and activity tags (${autoFocus.join(', ') || 'auto-detect'}).
Return ONLY valid JSON matching this exact schema:
{
  "tldr": "Exactly 2 concise editorial sentences separated by \\n",
  "wins": ["string", ...],
  "learnings": ["string", ...],
  "pendingTasks": ["string", ...],
  "mood": "2-3 word mood label",
  "energyScore": 1-10 integer,
  "followUpQuestion": "One concise, empathetic follow-up reflection question tailored to this entry",
  "detectedFocus": ["Coding"|"Study"|"Fitness"|"Social"|"Idea"|"Reflection"],
  "tags": ["#tag1", "#tag2", "#tag3"],
  "timeDistribution": [{"name": "Coding|Study|Fitness|Social|Idea|Reflection", "hours": number}]
}

Diary Entry:
"""
${text}
"""`;

    const result = await callGeminiAPI({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      prompt,
      expectJson: true,
    });

    const detectedFocus =
      Array.isArray(result.detectedFocus) && result.detectedFocus.length > 0
        ? result.detectedFocus
        : detectFocusAreas(text);

    return {
      tldr: result.tldr || 'Summary generated.',
      wins: Array.isArray(result.wins) ? result.wins : [],
      learnings: Array.isArray(result.learnings) ? result.learnings : [],
      pendingTasks: Array.isArray(result.pendingTasks) ? result.pendingTasks : [],
      mood: result.mood || 'Reflective',
      energyScore: Number(result.energyScore) || 7,
      followUpQuestion:
        result.followUpQuestion ||
        generateFollowUpQuestion(text, result.mood || 'Reflective', Number(result.energyScore) || 7),
      detectedFocus,
      tags: Array.isArray(result.tags) ? result.tags : [],
      timeDistribution: Array.isArray(result.timeDistribution)
        ? result.timeDistribution
        : estimateTimeDistribution(text, detectedFocus),
    };
  }

  // Simulate realistic AI processing latency in demo mode
  await new Promise((r) => setTimeout(r, 550));
  const summary = demoSummarize(text, autoFocus);
  return {
    ...summary,
    detectedFocus: autoFocus,
  };
}

export async function cleanVoiceTranscript(rawTranscript, settings) {
  if (!rawTranscript?.trim()) return '';

  if (settings?.aiMode === 'live' && settings?.geminiApiKey?.trim()) {
    const prompt = `Clean up this raw voice-to-text diary dictation into crisp, natural first-person journal prose. Remove filler words ("um", "uh", "like"), fix punctuation, and preserve all facts and emotions. Return ONLY the cleaned text.

Raw dictation:
"""
${rawTranscript}
"""`;
    return await callGeminiAPI({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      prompt,
      expectJson: false,
    });
  }

  await new Promise((r) => setTimeout(r, 350));
  let cleaned = rawTranscript
    .replace(/\b(um+|uh+|er+|ah+|you know|sort of|kind of|basically|literally)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (cleaned.length > 0) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    if (!/[.!?]$/.test(cleaned)) cleaned += '.';
  }
  return cleaned;
}

export async function askMyDiary(question, entries, settings) {
  if (!question?.trim()) {
    throw new Error('Ask a question about your diary entries.');
  }

  const qLower = question.toLowerCase();
  const queryTerms = qLower
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['what', 'when', 'how', 'did', 'the', 'this', 'week', 'was', 'were', 'are', 'about', 'with', 'for'].includes(w));

  // Score entries for RAG context retrieval
  const scored = entries.map((entry) => {
    const haystack = `${entry.title} ${entry.content} ${(entry.chips || []).join(' ')} ${(entry.summary?.tags || []).join(' ')} ${entry.summary?.mood || ''}`.toLowerCase();
    let score = 0;

    queryTerms.forEach((term) => {
      if (haystack.includes(term)) score += 3;
    });

    // Semantic intent boosts
    if (/drain|tired|fatigue|exhaust|low energy|stress/.test(qLower) && (entry.summary?.energyScore || 7) <= 5) {
      score += 5;
    }
    if (/high energy|best|energiz|happy|win|proud|peak/.test(qLower) && (entry.summary?.energyScore || 5) >= 8) {
      score += 5;
    }
    if (/cod|program|project|rag|api|ui|build|debug/.test(qLower) && (entry.chips || []).includes('Coding')) {
      score += 4;
    }
    if (/study|learn|exam|quiz|class|paper/.test(qLower) && ((entry.chips || []).includes('Study') || entry.summary?.learnings?.length)) {
      score += 4;
    }
    if (/fit|gym|run|workout|health|exercise/.test(qLower) && (entry.chips || []).includes('Fitness')) {
      score += 4;
    }
    if (/todo|task|pending|left|unfinished|need to/.test(qLower) && entry.summary?.pendingTasks?.length) {
      score += 4;
    }

    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topMatches = scored.filter((s) => s.score > 0).slice(0, 3);
  const contextEntries = topMatches.length > 0 ? topMatches.map((s) => s.entry) : entries.slice(0, 3);

  if (settings?.aiMode === 'live' && settings?.geminiApiKey?.trim()) {
    const contextBlock = contextEntries
      .map(
        (e) =>
          `[${formatReadableDate(e.date)} | ${e.title} | Energy: ${e.summary?.energyScore ?? 'N/A'}/10 | Mood: ${e.summary?.mood ?? 'N/A'}]\n${e.content}`
      )
      .join('\n\n---\n\n');

    const prompt = `You are Smriti's personal memory assistant. Answer the user's question strictly grounded in their diary entries below. Cite specific dates and concrete details. Keep it concise, warm, and insightful (3-5 sentences).

Diary Context:
${contextBlock}

User Question: ${question}`;

    const answer = await callGeminiAPI({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      prompt,
      expectJson: false,
    });

    return {
      answer,
      sources: contextEntries.map((e) => ({
        id: e.id,
        date: e.date,
        createdAt: e.createdAt,
        title: e.title,
      })),
    };
  }

  // Smart Demo Mode RAG synthesis
  await new Promise((r) => setTimeout(r, 450));

  let answer = '';
  if (/drain|tired|fatigue|exhaust|low energy|stress/.test(qLower)) {
    const lowEntries = entries.filter((e) => (e.summary?.energyScore || 7) <= 5);
    if (lowEntries.length > 0) {
      const details = lowEntries
        .map((e) => `• ${formatReadableDate(e.date)} (${e.summary.energyScore}/10): ${e.summary.tldr.split('\n')[0]}`)
        .join('\n');
      answer = `Two main patterns drained your energy this week: late-night external API debugging past 11 PM and stacking dense reading blocks right after 3-hour lab sessions.\n\nGrounded highlights:\n${details}`;
    } else {
      answer = 'Your recent entries show consistently steady-to-high energy, with no major burnout spikes logged.';
    }
  } else if (/todo|task|pending|left|unfinished/.test(qLower)) {
    const tasks = entries.flatMap((e) =>
      (e.summary?.pendingTasks || []).map((t) => `• [${formatReadableDate(e.date)}] ${t}`)
    );
    answer =
      tasks.length > 0
        ? `Here are the open action items extracted across your recent diary entries:\n\n${tasks.slice(0, 6).join('\n')}`
        : 'No pending tasks found in your recent entries!';
  } else if (/cod|program|project|rag|api|ui|build/.test(qLower)) {
    const codingEntries = entries.filter((e) => (e.chips || []).includes('Coding'));
    const wins = codingEntries.flatMap((e) => e.summary?.wins || []).slice(0, 4);
    answer = `Across ${codingEntries.length} coding sessions this week, you made major strides on Smriti and your RAG pipeline:\n\n${wins
      .map((w) => `• ${w}`)
      .join('\n')}`;
  } else {
    const snippets = contextEntries
      .map((e) => `• ${formatReadableDate(e.date)} — "${e.title}": ${e.summary?.tldr?.split('\n')[0] || e.content.slice(0, 110)}`)
      .join('\n');
    answer = `Based on your most relevant journal entries:\n\n${snippets}\n\nYour average energy across these moments was ${(
      contextEntries.reduce((acc, e) => acc + (e.summary?.energyScore || 7), 0) / contextEntries.length
    ).toFixed(1)}/10.`;
  }

  return {
    answer,
    sources: contextEntries.map((e) => ({
      id: e.id,
      date: e.date,
      createdAt: e.createdAt,
      title: e.title,
    })),
  };
}

export async function generateWeeklyDigest(entries, settings) {
  const recent = [...entries]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 7);

  if (recent.length === 0) {
    throw new Error('Add at least one diary entry to generate a weekly digest.');
  }

  const totalWords = recent.reduce(
    (sum, e) => sum + (e.content ? e.content.trim().split(/\s+/).length : 0),
    0
  );
  const avgEnergy = (
    recent.reduce((sum, e) => sum + (e.summary?.energyScore || 7), 0) / recent.length
  ).toFixed(1);

  const categoryHours = {};
  recent.forEach((e) => {
    (e.summary?.timeDistribution || []).forEach((d) => {
      categoryHours[d.name] = (categoryHours[d.name] || 0) + d.hours;
    });
  });
  const topCategory =
    Object.entries(categoryHours).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Coding';

  if (settings?.aiMode === 'live' && settings?.geminiApiKey?.trim()) {
    const digestInput = recent
      .map(
        (e) =>
          `Date: ${e.date} | Title: ${e.title} | Energy: ${e.summary?.energyScore ?? 7}/10 | Mood: ${e.summary?.mood ?? 'Balanced'}\n${e.content}`
      )
      .join('\n\n---\n\n');

    const prompt = `You are Smriti's editorial weekly reviewer. Compile the last ${recent.length} diary entries into a cohesive, inspiring Weekly Digest.
Return ONLY valid JSON:
{
  "headline": "Editorial magazine-style title",
  "narrativeOverview": "2-paragraph cohesive synthesis of the week",
  "topWins": ["string", "string", "string"],
  "keyLearnings": ["string", "string", "string"],
  "energyPattern": "1-2 sentence insight on what boosted vs drained energy",
  "openLoops": ["string", "string"],
  "nextWeekFocus": "1 actionable intention for next week"
}

Entries:
${digestInput}`;

    const res = await callGeminiAPI({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      prompt,
      expectJson: true,
    });

    return {
      ...res,
      generatedAt: new Date().toISOString(),
      entryCount: recent.length,
      metrics: { avgEnergy, totalWords, topCategory },
    };
  }

  // Smart Demo Mode Weekly Digest
  await new Promise((r) => setTimeout(r, 650));

  const allWins = recent.flatMap((e) => e.summary?.wins || []);
  const allLearnings = recent.flatMap((e) => e.summary?.learnings || []);
  const allTasks = recent.flatMap((e) => e.summary?.pendingTasks || []);

  const peakEntry = [...recent].sort(
    (a, b) => (b.summary?.energyScore || 0) - (a.summary?.energyScore || 0)
  )[0];
  const lowEntry = [...recent].sort(
    (a, b) => (a.summary?.energyScore || 10) - (b.summary?.energyScore || 10)
  )[0];

  return {
    headline: 'Systems, Stamina & Editorial Craft: Your Week in Review',
    narrativeOverview: `Across ${recent.length} captured entries (${totalWords.toLocaleString()} words), your primary creative gravity centered around ${topCategory}, anchored by steady technical breakthroughs and deliberate design refinement. You moved from early-week friction with external API limits toward a resilient, offline-first architecture while keeping your visual standards uncompromising.\n\nJust as importantly, your logs reveal a clear link between physical movement and cognitive clarity: mornings with strength training or evening lake runs consistently preceded your sharpest problem-solving sessions.`,
    topWins: allWins.slice(0, 4),
    keyLearnings: allLearnings.slice(0, 3),
    energyPattern: `Energy averaged ${avgEnergy}/10—peaking at ${peakEntry?.summary?.energyScore}/10 on ${formatReadableDate(
      peakEntry.date
    )} ("${peakEntry.title}") and dipping to ${lowEntry?.summary?.energyScore}/10 on ${formatReadableDate(
      lowEntry.date
    )} due to late-night debugging and stacked reading blocks.`,
    openLoops: allTasks.slice(0, 4),
    nextWeekFocus:
      'Protect a 20-minute recovery walk after heavy lab sessions and enforce an 11 PM cutoff for external API debugging.',
    generatedAt: new Date().toISOString(),
    entryCount: recent.length,
    metrics: { avgEnergy, totalWords, topCategory },
  };
}
