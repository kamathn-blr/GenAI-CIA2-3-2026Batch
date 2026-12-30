import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { ALLOWED_LANGUAGES, DESIGN_PATTERNS } from '../shared/patterns';
import { buildOpenApiSpec } from '../shared/openapi';

// Load .env.local first (if present), then .env (harmless on Vercel where env vars are injected)
dotenv.config({ path: '.env.local' });
dotenv.config();

const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_CODE_LENGTH = 6000;
const MAX_PROBLEM_LENGTH = 2000;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Consistent JSON error helper
function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({
    error: { code, message },
  });
}

// Parse valid API keys from environment
function getValidApiKeys(): string[] {
  const raw = process.env.API_KEYS || '';
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

// Constant-time string comparison to avoid timing leaks
function secureEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isValidApiKey(candidate: string): boolean {
  const keys = getValidApiKeys();
  const demoKey = (process.env.DEMO_API_KEY || '').trim();
  const allowed = demoKey ? [...keys, demoKey] : keys;
  let matched = false;
  for (const key of allowed) {
    if (secureEquals(candidate, key)) {
      matched = true;
    }
  }
  return matched;
}

// In-memory sliding-window rate limiter (20 requests / minute per bucket)
const rateBuckets = new Map<string, number[]>();
const RATE_BUCKET_PRUNE_THRESHOLD = 500;

function pruneExpiredBuckets(cutoff: number) {
  for (const [key, list] of rateBuckets) {
    const fresh = list.filter((t) => t > cutoff);
    if (fresh.length === 0) {
      rateBuckets.delete(key);
    } else if (fresh.length !== list.length) {
      rateBuckets.set(key, fresh);
    }
  }
}

function checkRateLimit(bucketKey: string): {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
} {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  if (rateBuckets.size >= RATE_BUCKET_PRUNE_THRESHOLD) {
    pruneExpiredBuckets(cutoff);
  }
  const timestamps = (rateBuckets.get(bucketKey) || []).filter((t) => t > cutoff);

  if (timestamps.length >= RATE_LIMIT_MAX) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
    rateBuckets.set(bucketKey, timestamps);
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, RATE_LIMIT_MAX - timestamps.length),
  };
}

// Zod validation schemas
const languageSchema = z.enum(ALLOWED_LANGUAGES);

const identifySchema = z.object({
  code: z
    .string()
    .trim()
    .min(5, 'Please paste a little more code so we can analyze it.')
    .max(MAX_CODE_LENGTH, `Code must be ${MAX_CODE_LENGTH} characters or fewer.`),
  language: languageSchema,
});

const recommendSchema = z.object({
  problem: z
    .string()
    .trim()
    .min(10, 'Please describe your software design problem in a short sentence or two.')
    .max(MAX_PROBLEM_LENGTH, `Problem description must be ${MAX_PROBLEM_LENGTH} characters or fewer.`)
    .refine(
      (val) => {
        const words = val.match(/[a-zA-Z]{2,}/g) || [];
        return words.length >= 2;
      },
      { message: 'Please describe a real software design problem using a few words.' }
    ),
  language: languageSchema.optional().default('Python'),
});

const antipatternSchema = z.object({
  code: z
    .string()
    .trim()
    .min(5, 'Please paste a little more code so we can inspect it.')
    .max(MAX_CODE_LENGTH, `Code must be ${MAX_CODE_LENGTH} characters or fewer.`),
  language: languageSchema,
});

const refactorSchema = z.object({
  code: z
    .string()
    .trim()
    .min(5, 'Please paste a little more code to refactor.')
    .max(MAX_CODE_LENGTH, `Code must be ${MAX_CODE_LENGTH} characters or fewer.`),
  language: languageSchema,
  pattern: z
    .string()
    .trim()
    .min(2, 'Please provide the design pattern name.')
    .max(100, 'Pattern name is too long.'),
});

// Safe JSON parser helper
function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tryParse = (text: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(text);
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(trimmed);
  if (direct) return direct;

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const fromFenced = tryParse(unfenced);
  if (fromFenced) return fromFenced;

  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return tryParse(unfenced.slice(start, end + 1));
  }

  return null;
}

function normalizePercentage(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const scaled = num <= 1 ? num * 100 : num;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientUpstreamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === 'object' && err && 'status' in err
      ? Number((err as { status: unknown }).status)
      : NaN;
  if (status === 429 && /per day/i.test(msg)) return false;
  if (status === 500 || status === 502 || status === 503 || status === 504) return true;
  if (/ECONNRESET|ETIMEDOUT|fetch failed|UNAVAILABLE|temporarily unavailable/i.test(msg)) return true;
  return false;
}

// Call Gemini Interactions API expecting strict JSON, retrying once on invalid JSON or transient errors
async function callGeminiJson(params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const ai = getAiClient();

  let lastRaw = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const inputPrompt =
      attempt === 0
        ? params.prompt
        : `${params.prompt}\n\nIMPORTANT: Return ONLY a single valid JSON object matching the schema with no markdown fences or extra text.`;

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: params.systemInstruction,
        input: inputPrompt,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
      });

      lastRaw = interaction.output_text || '';
      const parsed = extractJsonObject(lastRaw);
      if (parsed) return parsed;
    } catch (err) {
      if (attempt === 0 && isTransientUpstreamError(err)) {
        await sleep(700);
        continue;
      }
      throw err;
    }
  }

  throw new Error(`INVALID_AI_JSON:${lastRaw.slice(0, 120)}`);
}

// Shared analysis handlers (used by both /api/v1/* and same-origin /api/internal/*)
async function handleIdentify(body: unknown, res: Response) {
  const parsed = identifySchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      'INVALID_INPUT',
      parsed.error.issues[0]?.message || 'Invalid request input.'
    );
  }

  const { code, language } = parsed.data;
  const schema = {
    type: 'object',
    properties: {
      isValidCode: {
        type: 'boolean',
        description:
          'Strictly true ONLY if the input is actual programming source code or pseudocode implementing classes, functions, variables, or control flow. False for greetings, gibberish, random text, plain-English problem descriptions, questions, essays, recipes, URLs, or chit-chat.',
      },
      rejectionMessage: {
        type: 'string',
        description:
          'When isValidCode is false, write 1–2 friendly sentences explaining that this tab only analyzes actual source code (and suggest switching to "I have a problem" if they pasted an English description). Leave empty when isValidCode is true.',
      },
      pattern: { type: 'string' },
      category: { type: 'string', enum: ['Creational', 'Structural', 'Behavioral', 'None'] },
      confidence: {
        type: 'integer',
        description: 'Percentage from 0 to 100 (for example 95, not 0.95).',
      },
      summary: { type: 'string' },
      why: { type: 'string' },
      keyClues: { type: 'array', items: { type: 'string' } },
      mermaid: { type: 'string' },
    },
    required: [
      'isValidCode',
      'rejectionMessage',
      'pattern',
      'category',
      'confidence',
      'summary',
      'why',
      'keyClues',
      'mermaid',
    ],
  };

  const result = await callGeminiJson({
    systemInstruction: [
      'You are PatternPilot, a friendly programming tutor helping students spot software design patterns.',
      'FIRST, strictly evaluate whether the user input is actual source code (classes, functions, methods, statements, interfaces, variables, or clear executable logic).',
      'Set "isValidCode" to false (and return empty strings, empty keyClues, category "None", confidence 0) for ANY of these:',
      '- Greetings, small talk, jokes, stories, or random chatter (e.g., "hi how are you", "hello world please help").',
      '- Gibberish, keyboard mashing, or meaningless test strings (e.g., "asdfghjkl", "1234567890").',
      '- Plain-English questions, design problem descriptions, essays, recipes, or URLs instead of code.',
      'When "isValidCode" is false, write a polite 1–2 sentence "rejectionMessage" explaining that this tab only analyzes actual source code (mentioning they can switch to the "I have a problem" tab to describe a design goal in plain English).',
      'When "isValidCode" is true, leave "rejectionMessage" empty, avoid heavy jargon, explain any technical term in one short line, return strict JSON, return "confidence" as an integer from 0 to 100, and for "mermaid" return a short valid multi-line Mermaid classDiagram (starting with "classDiagram\\n", each class/method/relation on its own line separated by \\n, simple class names, no special symbols, no backticks, under 12 lines).',
    ].join(' '),
    prompt: `First check whether this input is valid ${language} source code. ONLY if it is real code, identify the main software design pattern (or "No clear pattern" with category "None" if none applies):\n\n${code}`,
    schema,
  });

  if (result.isValidCode !== true) {
    const customMsg =
      typeof result.rejectionMessage === 'string' ? result.rejectionMessage.trim() : '';
    return sendError(
      res,
      422,
      'NOT_VALID_CODE',
      customMsg ||
        'Please paste actual source code (a class, function, or code snippet) so I can identify any design pattern in it. If you want to describe a problem in plain English, switch to the "I have a problem" tab.'
    );
  }

  const confidence = normalizePercentage(result.confidence);
  const keyClues = Array.isArray(result.keyClues) ? result.keyClues.map((c) => String(c)) : [];
  return res.status(200).json({
    pattern: String(result.pattern || 'No clear pattern'),
    category: String(result.category || 'None'),
    confidence,
    summary: String(result.summary || ''),
    why: String(result.why || ''),
    keyClues,
    mermaid: typeof result.mermaid === 'string' ? result.mermaid : '',
    language,
  });
}

async function handleRecommend(body: unknown, res: Response) {
  const parsed = recommendSchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      'INVALID_INPUT',
      parsed.error.issues[0]?.message || 'Invalid request input.'
    );
  }

  const { problem, language } = parsed.data;
  const schema = {
    type: 'object',
    properties: {
      isValidProblem: {
        type: 'boolean',
        description:
          'Strictly true ONLY if the input describes a real software engineering, OOP, or application architecture problem where Gang of Four design patterns genuinely apply. False for greetings, gibberish, random text, off-topic questions, trivia, math, general advice, basic syntax questions, or overly vague requests.',
      },
      rejectionMessage: {
        type: 'string',
        description:
          'When isValidProblem is false, write 1–2 friendly sentences explaining that this tool only recommends patterns for concrete software design problems, and briefly mention an example. Leave empty when isValidProblem is true.',
      },
      recommendations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            pattern: { type: 'string' },
            category: { type: 'string', enum: ['Creational', 'Structural', 'Behavioral'] },
            fitScore: {
              type: 'integer',
              description: 'Fit percentage from 0 to 100 (for example 95, not 0.95 or 9.5).',
            },
            whyItFits: { type: 'string' },
            whenNotToUse: { type: 'string' },
            exampleCode: { type: 'string' },
          },
          required: ['pattern', 'category', 'fitScore', 'whyItFits', 'whenNotToUse', 'exampleCode'],
        },
      },
      mermaid: { type: 'string' },
      beginnerTip: { type: 'string' },
    },
    required: ['isValidProblem', 'rejectionMessage', 'recommendations', 'mermaid', 'beginnerTip'],
  };

  const result = await callGeminiJson({
    systemInstruction: [
      'You are PatternPilot, a strict software design pattern recommendation assistant.',
      'FIRST, evaluate whether the user input is a valid, concrete software design or architecture problem where a Gang of Four design pattern genuinely applies.',
      'Set "isValidProblem" to false and return an empty "recommendations" array (and empty "mermaid" and "beginnerTip") for ANY of these:',
      '- Greetings, small talk, jokes, poems, stories, or random chatter (e.g., "hi how are you", "tell me a joke").',
      '- Gibberish, keyboard mashing, repeated characters, or meaningless test strings (e.g., "asdfghjkl qwer", "testing 123 testing").',
      '- Non-software topics such as math, trivia, essays, cooking, health, news, or life advice.',
      '- Basic coding questions unrelated to design patterns (e.g., "how to print hello world", "what is a loop", "center a div").',
      '- Overly vague prompts without a concrete software requirement or interaction (e.g., "help me with code", "make an app", "suggest a pattern").',
      'Set "isValidProblem" to true ONLY when the user describes a specific software system, feature, class interaction, object creation need, extensibility goal, or behavioral flow where a design pattern is actually useful.',
      'When "isValidProblem" is false, write a polite 1–2 sentence "rejectionMessage" explaining that you only recommend patterns for concrete software design problems (for example: switching payment methods, notifying multiple listeners, or creating different document formats).',
      'When "isValidProblem" is true, leave "rejectionMessage" empty and recommend 1 to 2 best-fitting Gang of Four patterns in simple everyday English. For "fitScore", return an integer percentage from 0 to 100. Format exampleCode with proper indentation and newlines (\\n), never on one single line. For "mermaid", return a simple valid multi-line Mermaid classDiagram under 12 lines with no backticks.',
    ].join(' '),
    prompt: `Evaluate whether this text is a valid software design problem, and ONLY if valid, recommend the best design pattern(s) with example code in ${language}:\n\n"${problem}"`,
    schema,
  });

  const rawRecs = Array.isArray(result.recommendations) ? result.recommendations : [];
  const recommendations = rawRecs
    .map((rec) => {
      const r = typeof rec === 'object' && rec !== null ? (rec as Record<string, unknown>) : {};
      return {
        pattern: String(r.pattern || '').trim(),
        category: String(r.category || 'Behavioral'),
        fitScore: normalizePercentage(r.fitScore),
        whyItFits: String(r.whyItFits || ''),
        whenNotToUse: String(r.whenNotToUse || ''),
        exampleCode: String(r.exampleCode || ''),
      };
    })
    .filter((rec) => rec.pattern.length > 0 && rec.fitScore >= 45);

  const isValidProblem = result.isValidProblem === true && recommendations.length > 0;
  if (!isValidProblem) {
    const customMsg =
      typeof result.rejectionMessage === 'string' ? result.rejectionMessage.trim() : '';
    return sendError(
      res,
      422,
      'NOT_A_DESIGN_PROBLEM',
      customMsg ||
        'Please describe a concrete software design problem (for example, switching payment methods without changing checkout code or notifying multiple services when an event happens).'
    );
  }

  return res.status(200).json({
    recommendations,
    mermaid: typeof result.mermaid === 'string' ? result.mermaid : '',
    beginnerTip: typeof result.beginnerTip === 'string' ? result.beginnerTip : '',
    language,
  });
}

async function handleAntipatterns(body: unknown, res: Response) {
  const parsed = antipatternSchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      'INVALID_INPUT',
      parsed.error.issues[0]?.message || 'Invalid request input.'
    );
  }

  const { code, language } = parsed.data;
  const schema = {
    type: 'object',
    properties: {
      isValidCode: {
        type: 'boolean',
        description:
          'Strictly true ONLY if the input is actual source code or pseudocode (functions, classes, loops, conditionals, variable assignments, expressions, etc.). False for greetings, plain English sentences, problem descriptions, essays, recipes, gibberish, keyboard mashing, or general questions.',
      },
      rejectionMessage: {
        type: 'string',
        description:
          'When isValidCode is false, write 1–2 friendly sentences explaining that this tab only inspects actual source code for anti-patterns (and remind them to use "I have a problem" if they want to describe a problem in plain English). Leave empty when isValidCode is true.',
      },
      summary: { type: 'string' },
      issues: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            severity: { type: 'string', enum: ['low', 'medium', 'high'] },
            explanation: { type: 'string' },
            fixHint: { type: 'string' },
          },
          required: ['name', 'severity', 'explanation', 'fixHint'],
        },
      },
      suggestedPattern: { type: 'string' },
      suggestedCategory: { type: 'string', enum: ['Creational', 'Structural', 'Behavioral', 'None'] },
    },
    required: [
      'isValidCode',
      'rejectionMessage',
      'summary',
      'issues',
      'suggestedPattern',
      'suggestedCategory',
    ],
  };

  const result = await callGeminiJson({
    systemInstruction: [
      'You are PatternPilot, a strict yet friendly code reviewer teaching students how to clean up messy code.',
      'FIRST, evaluate whether the input is actual source code (even short or messy snippets, or another programming language / pseudocode).',
      'Set "isValidCode" to false, leave "summary", "suggestedPattern" empty, set "suggestedCategory" to "None", and return an empty "issues" array for ANY non-code input:',
      '- Greetings, small talk, jokes, poems, stories, or random chatter (e.g., "hi how are you", "tell me a joke").',
      '- Gibberish, keyboard mashing, repeated characters, or test strings (e.g., "asdfghjkl", "123456789").',
      '- Plain-English questions, homework prompts, or problem descriptions instead of code (e.g., "how do I build a payment system").',
      '- Essays, recipes, notes, URLs, or unrelated text.',
      'When "isValidCode" is false, write a polite 1–2 sentence "rejectionMessage" asking the user to paste actual source code to review (and mention they can switch to "I have a problem" to describe a problem in plain English).',
      'When "isValidCode" is true, leave "rejectionMessage" empty, list 2 to 5 concrete bad habits (anti-patterns) found in the code using friendly encouraging words (or a brief positive list/summary if the code is already clean), with severity "low", "medium", or "high", and suggest the single most helpful design pattern for cleaning it up (or "None" if none fits).',
    ].join(' '),
    prompt: `Check if the following input is actual source code. ONLY if it is valid source code, inspect it for anti-patterns (expected language hint: ${language}):\n\n${code}`,
    schema,
  });

  if (result.isValidCode !== true) {
    const customMsg =
      typeof result.rejectionMessage === 'string' ? result.rejectionMessage.trim() : '';
    return sendError(
      res,
      422,
      'NOT_VALID_CODE',
      customMsg ||
        'Please paste actual source code (a function, class, or snippet) to check for bad habits. If you want to describe a problem in plain English, switch to the "I have a problem" tab.'
    );
  }

  const rawIssues = Array.isArray(result.issues) ? result.issues : [];
  const issues = rawIssues.map((issue) => {
    const i = typeof issue === 'object' && issue !== null ? (issue as Record<string, unknown>) : {};
    const sev = String(i.severity || 'medium').toLowerCase();
    return {
      name: String(i.name || 'Code smell'),
      severity: sev === 'low' || sev === 'high' ? sev : 'medium',
      explanation: String(i.explanation || ''),
      fixHint: String(i.fixHint || ''),
    };
  });

  return res.status(200).json({
    summary: String(result.summary || ''),
    issues,
    suggestedPattern: String(result.suggestedPattern || ''),
    suggestedCategory: String(result.suggestedCategory || 'None'),
    language,
  });
}

async function handleRefactor(body: unknown, res: Response) {
  const parsed = refactorSchema.safeParse(body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      'INVALID_INPUT',
      parsed.error.issues[0]?.message || 'Invalid request input.'
    );
  }

  const { code, language, pattern } = parsed.data;
  const schema = {
    type: 'object',
    properties: {
      isValidCode: {
        type: 'boolean',
        description:
          'Strictly true ONLY if the input is actual source code that can be refactored. False for greetings, gibberish, plain-English prose, or off-topic text.',
      },
      rejectionMessage: {
        type: 'string',
        description:
          'When isValidCode is false, write 1–2 friendly sentences asking for valid source code to refactor. Leave empty when isValidCode is true.',
      },
      refactoredCode: { type: 'string' },
      changesSummary: { type: 'array', items: { type: 'string' } },
      mermaid: { type: 'string' },
    },
    required: ['isValidCode', 'rejectionMessage', 'refactoredCode', 'changesSummary', 'mermaid'],
  };

  const result = await callGeminiJson({
    systemInstruction: [
      'You are PatternPilot, a friendly coding mentor.',
      'FIRST, confirm the input is actual source code that can be refactored. If it is gibberish, greetings, essays, or plain-English non-code text, set "isValidCode" to false, leave "refactoredCode" and "mermaid" empty, return an empty "changesSummary", and write a polite "rejectionMessage" asking for valid source code.',
      'When "isValidCode" is true, leave "rejectionMessage" empty and rewrite the given messy code cleanly using the requested pattern or clean design principles. Format refactoredCode with proper indentation and newlines (\\n) so it reads like real clean source code, never on one line. For "mermaid", provide a short valid multi-line Mermaid classDiagram (each class, member, and arrow on its own line separated by \\n), under 12 lines, no backticks.',
    ].join(' '),
    prompt: `Only if this is valid source code, refactor this ${language} code using "${pattern}":\n\n${code}`,
    schema,
  });

  if (result.isValidCode !== true || !String(result.refactoredCode || '').trim()) {
    const customMsg =
      typeof result.rejectionMessage === 'string' ? result.rejectionMessage.trim() : '';
    return sendError(
      res,
      422,
      'NOT_VALID_CODE',
      customMsg || 'Please paste valid source code before refactoring.'
    );
  }

  const changesSummary = Array.isArray(result.changesSummary)
    ? result.changesSummary.map((c) => String(c))
    : [];

  return res.status(200).json({
    refactoredCode: String(result.refactoredCode || ''),
    changesSummary,
    mermaid: typeof result.mermaid === 'string' ? result.mermaid : '',
    language,
    pattern,
  });
}

function handleGeminiRouteError(err: unknown, res: Response) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'GEMINI_API_KEY_MISSING') {
    return sendError(
      res,
      500,
      'AI_NOT_CONFIGURED',
      'The AI service is not set up yet. Please add GEMINI_API_KEY to your server environment variables.'
    );
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(msg)) {
    return sendError(
      res,
      500,
      'AI_KEY_INVALID',
      'The AI API key could not be verified. Please check GEMINI_API_KEY in your environment settings.'
    );
  }
  if (/RESOURCE_EXHAUSTED|429|Rate limit/i.test(msg)) {
    const dailyCap = /per day/i.test(msg);
    return sendError(
      res,
      429,
      'AI_QUOTA_REACHED',
      dailyCap
        ? 'The free daily AI quota has been reached. Please try again later or attach a billing-enabled API key.'
        : 'The AI service is busy right now. Please wait a few seconds and try again.'
    );
  }
  if (/NOT_FOUND|\b404\b/i.test(msg)) {
    return sendError(
      res,
      500,
      'AI_MODEL_ERROR',
      'The selected AI model is currently unavailable. Please try again shortly.'
    );
  }
  console.error('[PatternPilot API Error]', msg);
  return sendError(
    res,
    500,
    'AI_ERROR',
    'Could not finish analyzing that code right now. Please try again in a moment.'
  );
}

// Middleware: Public API CORS (allows external apps to call /api/v1/*)
function publicCors(req: Request, res: Response, next: NextFunction) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
}

// Middleware: Require valid x-api-key + 20 req/min rate limit
function requireApiKey(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.header('x-api-key')?.trim();
  if (!apiKey) {
    return sendError(
      res,
      401,
      'MISSING_API_KEY',
      'Please include your API key in the "x-api-key" header.'
    );
  }

  if (!isValidApiKey(apiKey)) {
    return sendError(
      res,
      403,
      'INVALID_API_KEY',
      'That API key is not valid. Double-check your "x-api-key" header and try again.'
    );
  }

  const keyDigest = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 16);
  const limit = checkRateLimit(`key:${keyDigest}`);
  res.setHeader('X-RateLimit-Limit', String(RATE_LIMIT_MAX));
  res.setHeader('X-RateLimit-Remaining', String(limit.remaining));

  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return sendError(
      res,
      429,
      'RATE_LIMIT_EXCEEDED',
      `You reached the limit of ${RATE_LIMIT_MAX} requests per minute. Please wait ${limit.retryAfterSeconds} seconds and try again.`
    );
  }

  return next();
}

// Middleware: Rate limit internal web demo requests per client IP
function internalRateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const limit = checkRateLimit(`web:${ip}`);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return sendError(
      res,
      429,
      'RATE_LIMIT_EXCEEDED',
      `You sent a lot of requests quickly! Please wait ${limit.retryAfterSeconds} seconds and try again.`
    );
  }
  return next();
}

export function createApiApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  // Handle malformed JSON bodies cleanly
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && err.status === 400) {
      return sendError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
    }
    return next(err);
  });

  // Public v1 router (CORS enabled)
  const v1 = express.Router();
  v1.use(publicCors);

  v1.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'PatternPilot API', version: '1.0.0' });
  });

  v1.get('/patterns', (_req, res) => {
    res.json({ count: DESIGN_PATTERNS.length, patterns: DESIGN_PATTERNS });
  });

  v1.get('/openapi.json', (req, res) => {
    const serverUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.json(buildOpenApiSpec(serverUrl));
  });

  v1.post('/identify', requireApiKey, async (req, res) => {
    try {
      await handleIdentify(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  v1.post('/recommend', requireApiKey, async (req, res) => {
    try {
      await handleRecommend(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  v1.post('/antipatterns', requireApiKey, async (req, res) => {
    try {
      await handleAntipatterns(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  v1.post('/refactor', requireApiKey, async (req, res) => {
    try {
      await handleRefactor(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  app.use('/api/v1', v1);

  // Same-origin internal endpoints for the website UI
  const internal = express.Router();
  internal.use(internalRateLimit);

  internal.post('/identify', async (req, res) => {
    try {
      await handleIdentify(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  internal.post('/recommend', async (req, res) => {
    try {
      await handleRecommend(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  internal.post('/antipatterns', async (req, res) => {
    try {
      await handleAntipatterns(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  internal.post('/refactor', async (req, res) => {
    try {
      await handleRefactor(req.body, res);
    } catch (err) {
      handleGeminiRouteError(err, res);
    }
  });

  app.use('/api/internal', internal);

  // Unknown API routes return consistent JSON 404
  app.use('/api', (_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'That API endpoint does not exist.');
  });

  return app;
}
