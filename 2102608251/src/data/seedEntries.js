// Helper to get YYYY-MM-DD for N days ago
export function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Helper to create an ISO timestamp N days ago at a specific local hour & minute
function daysAgoAtTime(days, hour24, minute) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour24, minute, 0, 0);
  return d.toISOString();
}

export function formatReadableDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimeAMPM(isoTimestamp) {
  if (!isoTimestamp) return '';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

// Morning: 05:00 AM - 11:59 AM | Afternoon: 12:00 PM - 05:59 PM | Night: 06:00 PM - 04:59 AM
export function getTimeOfDayZone(isoTimestamp) {
  const d = isoTimestamp ? new Date(isoTimestamp) : new Date();
  const hour = Number.isNaN(d.getTime()) ? 12 : d.getHours();
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 18) return 'Afternoon';
  return 'Night';
}

export const QUICK_CHIPS = [
  { id: 'Coding', label: 'Coding', color: '#F5B742' },
  { id: 'Study', label: 'Study', color: '#4ECDC4' },
  { id: 'Fitness', label: 'Fitness', color: '#6EE7B7' },
  { id: 'Social', label: 'Social', color: '#A78BFA' },
  { id: 'Idea', label: 'Idea', color: '#F472B6' },
  { id: 'Reflection', label: 'Reflection', color: '#9CA3AF' },
];

export const SEED_ENTRIES = [
  {
    id: 'entry-1',
    date: daysAgoISO(1),
    title: 'Vector Embeddings & Late-Night Breakthrough',
    content: `Spent 3.5 hours debugging the cosine similarity pipeline for my Gen AI CIA project. At first the retrieval chunks were returning completely off-topic paragraphs because I forgot to normalize the embeddings before dot-product scoring. Once I fixed the L2 normalization, the "Ask My Diary" prototype suddenly started pulling the exact right journal passages.

Had a quick 40-minute evening run around the lake to clear my head — felt like a total reset. Grabbed South Indian filter coffee with Aarav and we sketched out the three-zone editorial UI on a napkin.

Still need to finish the slides for Monday's review and write unit tests for the local-storage fallback.`,
    chips: ['Coding', 'Fitness', 'Social'],
    createdAt: daysAgoAtTime(1, 21, 35), // Night (09:35 PM)
    updatedAt: daysAgoAtTime(1, 21, 35),
    summary: {
      tldr: 'Resolved L2 normalization bug in the RAG cosine-similarity pipeline, unlocking accurate diary retrieval.\nBalanced intense coding with a 40-min lake run and UI brainstorming over coffee.',
      wins: [
        'Fixed L2 normalization so semantic diary search returns accurate passages',
        'Completed a 40-minute evening run that restored mental clarity',
        'Co-designed the 3-zone editorial layout with Aarav',
      ],
      learnings: [
        'Unnormalized embeddings silently skew dot-product similarity rankings',
        'Stepping away for cardio breaks debugging tunnel vision faster than staring at logs',
      ],
      pendingTasks: [
        'Finish presentation slides for Monday review',
        'Write unit tests for localStorage persistence fallback',
      ],
      mood: 'Energized & Focused',
      energyScore: 8,
      tags: ['#rag-pipeline', '#deep-work', '#running', '#ui-design'],
      timeDistribution: [
        { name: 'Coding', hours: 3.5 },
        { name: 'Fitness', hours: 0.7 },
        { name: 'Social', hours: 1.0 },
        { name: 'Idea', hours: 0.8 },
      ],
    },
  },
  {
    id: 'entry-2',
    date: daysAgoISO(2),
    title: 'Attention Mechanisms & Study Fatigue',
    content: `Long afternoon reading Vaswani et al. and annotating multi-head self-attention equations for the Neural Networks quiz. The math clicked around 4 PM, especially why scaling by sqrt(d_k) prevents softmax saturation.

Honestly felt pretty drained by 8 PM after back-to-back lectures and two hours of staring at PDFs. Skipped the gym because my lower back felt tight. Note to self: do not stack heavy reading blocks right after 3-hour lab sessions without a 20-minute walk in between.

Need to revise positional encoding derivations tomorrow morning and email Prof. Nair about the dataset rubric.`,
    chips: ['Study', 'Reflection'],
    createdAt: daysAgoAtTime(2, 16, 20), // Afternoon (04:20 PM)
    updatedAt: daysAgoAtTime(2, 16, 20),
    summary: {
      tldr: 'Mastered scaled dot-product attention math for the Neural Networks quiz.\nBack-to-back lectures and dense PDF reading caused noticeable evening fatigue.',
      wins: [
        'Grasped why scaling by sqrt(d_k) prevents softmax gradient saturation',
        'Completed full paper annotations ahead of quiz week',
      ],
      learnings: [
        'Stacking heavy reading after 3-hour labs drains focus; insert a 20-minute walk buffer',
      ],
      pendingTasks: [
        'Revise positional encoding derivations tomorrow morning',
        'Email Prof. Nair regarding dataset rubric',
      ],
      mood: 'Tired but Accomplished',
      energyScore: 5,
      tags: ['#transformers', '#study-session', '#energy-drain', '#self-care'],
      timeDistribution: [
        { name: 'Study', hours: 4.2 },
        { name: 'Reflection', hours: 0.5 },
      ],
    },
  },
  {
    id: 'entry-3',
    date: daysAgoISO(3),
    title: 'Design System Polish & Morning Strength Session',
    content: `Started the day at 6:45 AM with a solid 50-minute push-pull workout. Hit a personal best on weighted dips! Energy stayed surprisingly high all morning.

Spent the afternoon experimenting with typography pairings for Smriti. Tried Inter + Space Grotesk first, which felt too cold and "SaaS generic." Switching headlines to Instrument Serif against #0F1115 obsidian slate immediately gave it that calm, Apple Journal meets literary magazine warmth.

Idea: Add a "Weekly Digest" export that formats entries like a Sunday editorial newsletter.`,
    chips: ['Fitness', 'Coding', 'Idea'],
    createdAt: daysAgoAtTime(3, 8, 15), // Morning (08:15 AM)
    updatedAt: daysAgoAtTime(3, 8, 15),
    summary: {
      tldr: 'Early 6:45 AM workout fueled high focus all day and yielded a weighted-dips PR.\nLocked in the Warm Dusk Editorial typography pairing (Instrument Serif + Inter).',
      wins: [
        'Hit a new personal best on weighted dips during morning workout',
        'Found the right editorial visual identity using Instrument Serif on Obsidian Slate',
      ],
      learnings: [
        'Morning strength training reliably boosts cognitive stamina for afternoon design work',
      ],
      pendingTasks: [
        'Prototype the Weekly Digest editorial newsletter export view',
      ],
      mood: 'Inspired & Vital',
      energyScore: 9,
      tags: ['#strength-training', '#typography', '#design-system', '#product-idea'],
      timeDistribution: [
        { name: 'Fitness', hours: 0.9 },
        { name: 'Coding', hours: 2.8 },
        { name: 'Idea', hours: 1.0 },
      ],
    },
  },
  {
    id: 'entry-4',
    date: daysAgoISO(4),
    title: 'Prompt Engineering Lab & Group Sync Friction',
    content: `Lab session on structured JSON outputs and few-shot prompting. Built a clean schema validator so the LLM never breaks downstream UI cards when returning mood scores and action items.

Had a frustrating 1-hour group sync where two teammates hadn't pushed their API mocks yet, which blocked integration testing. Kept calm, documented the exact mock contract in Notion, and moved on to building the Recharts mood trend component instead.

Need to follow up with Maya on the mock endpoints before Friday.`,
    chips: ['Coding', 'Social', 'Study'],
    createdAt: daysAgoAtTime(4, 14, 45), // Afternoon (02:45 PM)
    updatedAt: daysAgoAtTime(4, 14, 45),
    summary: {
      tldr: 'Implemented strict JSON schema validation for structured LLM outputs during lab.\nNavigated teammate API delays by documenting mock contracts and building Recharts visuals.',
      wins: [
        'Built schema validator for reliable LLM JSON responses',
        'Unblocked frontend progress by pivoting to Recharts mood trend components',
      ],
      learnings: [
        'Writing explicit mock contracts prevents repeated integration bottlenecks in group projects',
      ],
      pendingTasks: [
        'Follow up with Maya on mock endpoints before Friday',
      ],
      mood: 'Steady & Pragmatic',
      energyScore: 6,
      tags: ['#prompt-engineering', '#teamwork', '#recharts', '#json-schema'],
      timeDistribution: [
        { name: 'Coding', hours: 3.0 },
        { name: 'Study', hours: 1.5 },
        { name: 'Social', hours: 1.0 },
      ],
    },
  },
  {
    id: 'entry-5',
    date: daysAgoISO(5),
    title: 'Quiet Sunday Reset & Reading Reflections',
    content: `No alarms today. Made pour-over coffee, read two chapters of "The Creative Act", and did a 25-minute mobility & stretching routine.

Reflected on why I procrastinate on big assignments: it's rarely laziness, almost always ambiguity about the very first 15-minute step. Breaking tasks into "open file and write 3 bullet points" dissolves the resistance immediately.

Planned out next week's milestones: finish Smriti frontend, record voice-to-diary demo, and prep CIA-3 viva notes.`,
    chips: ['Reflection', 'Fitness', 'Idea'],
    createdAt: daysAgoAtTime(5, 10, 10), // Morning (10:10 AM)
    updatedAt: daysAgoAtTime(5, 10, 10),
    summary: {
      tldr: 'Unplugged Sunday with pour-over coffee, mobility work, and deep reading.\nIdentified task ambiguity as the root cause of procrastination and mapped next week’s milestones.',
      wins: [
        'Completed 25-minute mobility routine and two chapters of reading',
        'Mapped clear weekly milestones for Smriti and CIA-3 viva prep',
      ],
      learnings: [
        'Procrastination drops sharply when the first step is shrunk to a 15-minute micro-action',
      ],
      pendingTasks: [
        'Record voice-to-diary demo',
        'Prepare CIA-3 viva notes',
      ],
      mood: 'Calm & Grounded',
      energyScore: 8,
      tags: ['#mindfulness', '#sunday-reset', '#habits', '#planning'],
      timeDistribution: [
        { name: 'Reflection', hours: 1.8 },
        { name: 'Fitness', hours: 0.5 },
        { name: 'Idea', hours: 0.7 },
      ],
    },
  },
  {
    id: 'entry-6',
    date: daysAgoISO(6),
    title: 'API Rate Limits & Late-Night Debugging Drain',
    content: `Got stuck for almost two hours on a CORS and rate-limit issue while testing free-tier inference endpoints. Watching 429 errors pile up at 11:30 PM really drained my motivation and pushed my bedtime past 1 AM.

Switched tactics: designed a Dual-Mode AI architecture where a smart local rule-based engine handles instant summaries offline, and Gemini Live Mode plugs in cleanly via a user-supplied key. That way the classroom demo can never fail because of Wi-Fi or quota limits!

Remind myself tomorrow: never debug external APIs past 11 PM.`,
    chips: ['Coding', 'Reflection'],
    createdAt: daysAgoAtTime(6, 23, 40), // Night (11:40 PM)
    updatedAt: daysAgoAtTime(6, 23, 40),
    summary: {
      tldr: 'Late-night 429 rate-limit debugging caused severe energy drain and pushed sleep past 1 AM.\nPivoted to a resilient Dual-Mode AI architecture (Local Demo + Live Gemini) for reliable demos.',
      wins: [
        'Architected resilient Dual-Mode AI engine so classroom demos work 100% offline',
      ],
      learnings: [
        'External API debugging past 11 PM yields diminishing returns and hurts next-day recovery',
        'Graceful offline fallbacks are essential for live academic project demos',
      ],
      pendingTasks: [
        'Add API key storage toggle in Settings with clear privacy notice',
      ],
      mood: 'Drained then Relieved',
      energyScore: 4,
      tags: ['#architecture', '#rate-limits', '#energy-drain', '#offline-first'],
      timeDistribution: [
        { name: 'Coding', hours: 3.2 },
        { name: 'Reflection', hours: 0.8 },
      ],
    },
  },
];

// Baseline 8-14 days ago mood/energy history so the 14-day trend chart is richly populated
export const HISTORICAL_TREND_BASELINE = [
  { daysAgo: 13, moodScore: 7, energyScore: 6 },
  { daysAgo: 12, moodScore: 6, energyScore: 5 },
  { daysAgo: 11, moodScore: 8, energyScore: 7 },
  { daysAgo: 10, moodScore: 7, energyScore: 8 },
  { daysAgo: 9, moodScore: 5, energyScore: 4 },
  { daysAgo: 8, moodScore: 7, energyScore: 7 },
  { daysAgo: 7, moodScore: 8, energyScore: 8 },
];

export const DEFAULT_SETTINGS = {
  aiMode: 'demo', // 'demo' | 'live'
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  userName: 'Siddharth',
  dailyPrompt: 'What moved the needle today, and what drained or restored your energy?',
  autoSummarize: true,
};
