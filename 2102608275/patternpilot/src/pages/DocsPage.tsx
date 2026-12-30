import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink } from 'lucide-react';
import { CodeBlock } from '../components/CodeBlock';
import { ApiPlayground } from '../components/ApiPlayground';
import { AnimatedHeading, Reveal } from '../components/MotionPrimitives';

type SnippetLang = 'curl' | 'javascript' | 'python';

interface EndpointDoc {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  title: string;
  description: string;
  authRequired: boolean;
  headers: string[];
  bodyExample?: string;
  responseExample: string;
  errors: { status: number; code: string; meaning: string }[];
}

const ENDPOINTS: EndpointDoc[] = [
  {
    id: 'health',
    method: 'GET',
    path: '/api/v1/health',
    title: 'Health Check',
    description: 'Confirms that the PatternPilot API server is up and responding.',
    authRequired: false,
    headers: ['None required'],
    responseExample: `{
  "status": "ok",
  "service": "PatternPilot API",
  "version": "1.0.0"
}`,
    errors: [],
  },
  {
    id: 'patterns',
    method: 'GET',
    path: '/api/v1/patterns',
    title: 'List Patterns',
    description: 'Returns all 23 classic Gang of Four design patterns with plain-English explanations and analogies.',
    authRequired: false,
    headers: ['None required'],
    responseExample: `{
  "count": 23,
  "patterns": [
    {
      "id": "singleton",
      "name": "Singleton",
      "category": "Creational",
      "oneLiner": "Makes sure a class only ever has one shared instance."
    }
  ]
}`,
    errors: [],
  },
  {
    id: 'identify',
    method: 'POST',
    path: '/api/v1/identify',
    title: 'Identify Pattern',
    description: 'Analyzes a code snippet (up to 6,000 characters) and returns the matching design pattern, confidence score, explanation, and Mermaid diagram.',
    authRequired: true,
    headers: ['Content-Type: application/json', 'x-api-key: YOUR_API_KEY'],
    bodyExample: JSON.stringify(
      {
        code: 'class Config:\n    _inst = None\n    def __new__(cls):\n        if not cls._inst:\n            cls._inst = super().__new__(cls)\n        return cls._inst',
        language: 'Python',
      },
      null,
      2
    ),
    responseExample: `{
  "pattern": "Singleton",
  "category": "Creational",
  "confidence": 96,
  "summary": "This class always returns the exact same object.",
  "why": "It saves the first created instance in _inst and reuses it on future calls.",
  "keyClues": ["Stores a shared _inst class variable", "Overrides __new__ to reuse it"],
  "mermaid": "classDiagram\\n  class Config { -_inst +__new__() }",
  "language": "Python"
}`,
    errors: [
      { status: 400, code: 'INVALID_INPUT', meaning: 'Code is missing, too long (> 6000 chars), or language is unsupported.' },
      { status: 401, code: 'MISSING_API_KEY', meaning: 'The x-api-key header was not sent.' },
      { status: 403, code: 'INVALID_API_KEY', meaning: 'The provided x-api-key does not match API_KEYS.' },
      { status: 422, code: 'NOT_VALID_CODE', meaning: 'Input is not valid source code to analyze.' },
      { status: 429, code: 'RATE_LIMIT_EXCEEDED', meaning: 'More than 20 requests sent in one minute for this key.' },
      { status: 500, code: 'AI_ERROR', meaning: 'The AI call failed or returned invalid JSON after retrying.' },
    ],
  },
  {
    id: 'recommend',
    method: 'POST',
    path: '/api/v1/recommend',
    title: 'Recommend Pattern',
    description: 'Takes a plain-English problem description and returns 1–2 fitting patterns with example code and when NOT to use them.',
    authRequired: true,
    headers: ['Content-Type: application/json', 'x-api-key: YOUR_API_KEY'],
    bodyExample: JSON.stringify(
      {
        problem: 'Notify email, SMS, and push services whenever a new order arrives.',
        language: 'JavaScript',
      },
      null,
      2
    ),
    responseExample: `{
  "recommendations": [
    {
      "pattern": "Observer",
      "category": "Behavioral",
      "fitScore": 95,
      "whyItFits": "Each alert channel can subscribe and react automatically.",
      "whenNotToUse": "Avoid when there is only one fixed listener.",
      "exampleCode": "class OrderFeed { ... }"
    }
  ],
  "beginnerTip": "Remember to let listeners unsubscribe when done.",
  "language": "JavaScript"
}`,
    errors: [
      { status: 400, code: 'INVALID_INPUT', meaning: 'Problem text is too short or language is unsupported.' },
      { status: 401, code: 'MISSING_API_KEY', meaning: 'Missing x-api-key header.' },
      { status: 403, code: 'INVALID_API_KEY', meaning: 'Invalid x-api-key header.' },
      { status: 422, code: 'NOT_A_DESIGN_PROBLEM', meaning: 'Input is off-topic, gibberish, or not a software design problem.' },
      { status: 429, code: 'RATE_LIMIT_EXCEEDED', meaning: 'Rate limit reached (20 req/min).' },
    ],
  },
  {
    id: 'antipatterns',
    method: 'POST',
    path: '/api/v1/antipatterns',
    title: 'Detect Anti-Patterns',
    description: 'Reviews code for bad habits and returns severity levels (low, medium, high) plus a suggested pattern for cleanup.',
    authRequired: true,
    headers: ['Content-Type: application/json', 'x-api-key: YOUR_API_KEY'],
    bodyExample: JSON.stringify(
      {
        code: 'function handle(a,b,c){ if(a){ if(b){ if(c){ return 1; } } } return 0; }',
        language: 'JavaScript',
      },
      null,
      2
    ),
    responseExample: `{
  "summary": "Deeply nested if statements make the function harder to follow.",
  "issues": [
    {
      "name": "Arrow Anti-Pattern",
      "severity": "medium",
      "explanation": "Nested conditions push logic far to the right.",
      "fixHint": "Use early returns to keep logic flat."
    }
  ],
  "suggestedPattern": "Chain of Responsibility",
  "suggestedCategory": "Behavioral"
}`,
    errors: [
      { status: 400, code: 'INVALID_INPUT', meaning: 'Code or language failed validation.' },
      { status: 401, code: 'MISSING_API_KEY', meaning: 'Missing x-api-key header.' },
      { status: 403, code: 'INVALID_API_KEY', meaning: 'Invalid x-api-key header.' },
      { status: 422, code: 'NOT_VALID_CODE', meaning: 'Input is not valid source code to review.' },
      { status: 429, code: 'RATE_LIMIT_EXCEEDED', meaning: 'Rate limit reached (20 req/min).' },
    ],
  },
  {
    id: 'refactor',
    method: 'POST',
    path: '/api/v1/refactor',
    title: 'Refactor Code',
    description: 'Rewrites messy code using the pattern you choose and explains the improvements made.',
    authRequired: true,
    headers: ['Content-Type: application/json', 'x-api-key: YOUR_API_KEY'],
    bodyExample: JSON.stringify(
      {
        code: 'function calc(type, price) { if (type === "vip") return price * 0.8; return price; }',
        language: 'JavaScript',
        pattern: 'Strategy',
      },
      null,
      2
    ),
    responseExample: `{
  "refactoredCode": "const strategies = { vip: (p) => p * 0.8, regular: (p) => p };",
  "changesSummary": ["Replaced branching logic with a lookup map of pricing strategies."],
  "mermaid": "classDiagram\\n  class PricingContext",
  "language": "JavaScript",
  "pattern": "Strategy"
}`,
    errors: [
      { status: 400, code: 'INVALID_INPUT', meaning: 'Code, language, or pattern name is invalid.' },
      { status: 401, code: 'MISSING_API_KEY', meaning: 'Missing x-api-key header.' },
      { status: 403, code: 'INVALID_API_KEY', meaning: 'Invalid x-api-key header.' },
      { status: 422, code: 'NOT_VALID_CODE', meaning: 'Input is not valid source code to refactor.' },
      { status: 429, code: 'RATE_LIMIT_EXCEEDED', meaning: 'Rate limit reached (20 req/min).' },
    ],
  },
];

function buildRequestSnippet(endpoint: EndpointDoc, lang: SnippetLang, origin: string): string {
  const url = `${origin}${endpoint.path}`;
  if (lang === 'curl') {
    const lines = [`curl -X ${endpoint.method} "${url}"`];
    if (endpoint.authRequired) {
      lines.push(`  -H "x-api-key: YOUR_API_KEY"`);
    }
    if (endpoint.method === 'POST' && endpoint.bodyExample) {
      lines.push(`  -H "Content-Type: application/json"`);
      const safeBody = endpoint.bodyExample.replace(/\n\s*/g, ' ').replace(/'/g, "'\\''");
      lines.push(`  -d '${safeBody}'`);
    }
    return lines.join(' \\\n');
  }

  if (lang === 'javascript') {
    if (endpoint.method === 'GET') {
      return `const res = await fetch("${url}");\nconst data = await res.json();\nconsole.log(data);`;
    }
    return `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": "YOUR_API_KEY",
  },
  body: JSON.stringify(${endpoint.bodyExample}),
});

const data = await res.json();
console.log(data);`;
  }

  // python
  if (endpoint.method === 'GET') {
    return `import requests\n\nres = requests.get("${url}")\nprint(res.json())`;
  }
  const pyBody = (endpoint.bodyExample || '{}').replace(
    /"(?:\\.|[^"\\])*"|\b(true|false|null)\b/g,
    (match, literal?: string) => {
      if (!literal) return match;
      if (literal === 'true') return 'True';
      if (literal === 'false') return 'False';
      return 'None';
    }
  );
  return `import requests

res = requests.post(
    "${url}",
    headers={"x-api-key": "YOUR_API_KEY"},
    json=${pyBody},
)
print(res.json())`;
}

function errorStatusBadgeClass(status: number): string {
  if (status === 401 || status === 429) {
    return 'border-amber-300/70 bg-amber-50 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-200';
  }
  if (status === 403 || status >= 500) {
    return 'border-rose-300/70 bg-rose-50 text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/12 dark:text-rose-200';
  }
  return 'border-sky-300/70 bg-sky-50 text-sky-800 dark:border-sky-400/35 dark:bg-sky-500/12 dark:text-sky-200';
}

export function DocsPage() {
  const [snippetLang, setSnippetLang] = useState<SnippetLang>('curl');
  const [activeSection, setActiveSection] = useState<string>('auth');
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app';

  useEffect(() => {
    const ids = ['auth', 'rate-limits', 'playground', ...ENDPOINTS.map((e) => e.id)];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: 0 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="ev-page-ambient">
      <div className="relative z-10 mx-auto max-w-6xl px-5 py-12 sm:px-6 lg:py-16">
      <div className="flex flex-col gap-10 lg:flex-row">
        {/* Left Sidebar */}
        <aside className="lg:w-56 lg:shrink-0">
          <div className="lg:sticky lg:top-24">
            <p className="text-xs font-medium tracking-wide text-[#565872] dark:text-[#7f82a0]">
              API Reference
            </p>
            <nav aria-label="API documentation sections" className="mt-3 flex flex-row flex-wrap gap-1.5 lg:flex-col lg:gap-0.5 lg:border-l lg:hairline-rule lg:pl-3">
              {[
                { id: 'auth', label: 'Authentication' },
                { id: 'rate-limits', label: 'Rate Limits' },
                { id: 'playground', label: 'Live Playground' },
                ...ENDPOINTS.map((e) => ({ id: e.id, label: e.title })),
              ].map((link) => {
                const isActive = activeSection === link.id;
                return (
                  <a
                    key={link.id}
                    href={`#${link.id}`}
                    onClick={() => setActiveSection(link.id)}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium transition-all duration-150 ${
                      isActive
                        ? 'bg-[#f2efff] text-[#4c2fe0] ring-1 ring-inset ring-[#6d4aff]/25 dark:bg-[#6d4aff]/20 dark:text-[#dcd5ff] dark:ring-[#8b73ff]/35'
                        : 'text-[#565872] hover:bg-black/[0.04] hover:text-[#0c0e1f] dark:text-[#a2a6c4] dark:hover:bg-white/[0.06] dark:hover:text-white'
                    }`}
                  >
                    {link.label}
                  </a>
                );
              })}
            </nav>

            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-1.5 rounded-full border hairline-rule bg-[var(--surface-elevated)] px-3.5 py-2 text-xs font-medium text-[#0c0e1f] transition-colors hover:border-[#8b73ff]/50 hover:text-[#5b3df5] dark:text-[#e2e3f4] dark:hover:border-[#8b73ff]/50 dark:hover:text-[#dcd5ff]"
            >
              <span>OpenAPI JSON</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </aside>

        {/* Main Content */}
        <div className="min-w-0 flex-1 space-y-12">
          <AnimatedHeading
            text="API Docs"
            className="font-display text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white"
          />

          {/* Auth */}
          <Reveal immediate delay={0.1}>
            <section id="auth" className="ev-panel-card scroll-mt-24 p-6 sm:p-7">
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#0c0e1f] dark:text-white">
              Authentication
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4f526d] dark:text-[#c7cae2]">
              Pass{' '}
              <code className="rounded-md border border-[#6d4aff]/20 bg-[#f2efff] px-1.5 py-0.5 font-mono text-xs font-medium text-[#5b3df5] dark:border-[#8b73ff]/35 dark:bg-[#6d4aff]/20 dark:text-[#d4caff]">
                x-api-key
              </code>{' '}
              on{' '}
              <code className="rounded-md border border-[#6d4aff]/20 bg-[#f2efff] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#5b3df5] dark:border-[#8b73ff]/35 dark:bg-[#6d4aff]/20 dark:text-[#d4caff]">
                POST
              </code>{' '}
              routes. Missing returns{' '}
              <code className="rounded-md border border-amber-300/70 bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-200">
                401
              </code>
              ; invalid returns{' '}
              <code className="rounded-md border border-rose-300/70 bg-rose-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/12 dark:text-rose-200">
                403
              </code>
              .
            </p>
            </section>
          </Reveal>

          {/* Rate Limits & Error Format */}
          <Reveal immediate delay={0.16}>
            <section id="rate-limits" className="ev-panel-card scroll-mt-24 p-6 sm:p-7">
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#0c0e1f] dark:text-white">
              Rate Limits & Errors
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4f526d] dark:text-[#c7cae2]">
              <strong className="font-semibold text-[#0c0e1f] dark:text-white">20 requests/minute</strong> per key (returns{' '}
              <code className="rounded-md border border-amber-300/70 bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-200">
                429
              </code>{' '}
              with{' '}
              <code className="rounded-md border border-sky-300/70 bg-sky-50 px-1.5 py-0.5 font-mono text-xs text-sky-800 dark:border-sky-400/35 dark:bg-sky-500/12 dark:text-sky-200">
                Retry-After
              </code>
              ).
            </p>
            <div className="mt-4">
              <CodeBlock
                label="Standard error format"
                language="json"
                code={`{
  "error": {
    "code": "INVALID_INPUT",
    "message": "Code must be 6000 characters or fewer."
  }
}`}
              />
            </div>
            </section>
          </Reveal>

          {/* Interactive Live API Playground */}
          <Reveal immediate delay={0.2}>
            <ApiPlayground
              endpoints={[
                ...ENDPOINTS.map((ep) => ({
                  id: ep.id,
                  method: ep.method,
                  path: ep.path,
                  title: ep.title,
                  authRequired: ep.authRequired,
                  bodyExample: ep.bodyExample,
                })),
                {
                  id: 'openapi',
                  method: 'GET' as const,
                  path: '/api/v1/openapi.json',
                  title: 'OpenAPI 3.1 Spec',
                  authRequired: false,
                },
              ]}
            />
          </Reveal>

          {/* Endpoints */}
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b hairline-rule pb-3">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-[#0c0e1f] dark:text-white">
                Endpoints
              </h2>
              <div className="inline-flex rounded-full border hairline-rule bg-[var(--surface-subtle)] p-0.5">
                {(['curl', 'javascript', 'python'] as SnippetLang[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setSnippetLang(lang)}
                    className={`relative rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      snippetLang === lang
                        ? 'text-[#0c0e1f] dark:text-white'
                        : 'text-[#6c6f8a] hover:text-[#0c0e1f] dark:text-[#7f82a0] dark:hover:text-white'
                    }`}
                  >
                    {snippetLang === lang && (
                      <motion.span
                        layoutId="docs-lang-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-white shadow-xs dark:bg-[#191f45]"
                      />
                    )}
                    <span className="relative z-10">
                      {lang === 'curl' ? 'cURL' : lang === 'javascript' ? 'JavaScript' : 'Python'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {ENDPOINTS.map((ep) => (
              <section
                key={ep.id}
                id={ep.id}
                className="ev-panel-card scroll-mt-24 p-6 sm:p-7"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tracking-wide ${
                      ep.method === 'GET'
                        ? 'border-sky-300/70 bg-sky-50 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/12 dark:text-sky-300'
                        : 'border-[#c8bcff] bg-[#f2efff] text-[#5b3df5] dark:border-[#8b73ff]/40 dark:bg-[#6d4aff]/20 dark:text-[#d4caff]'
                    }`}
                  >
                    {ep.method}
                  </span>
                  <code className="font-mono text-sm font-semibold text-neutral-900 dark:text-white">
                    {ep.path}
                  </code>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      ep.authRequired
                        ? 'text-[#6c52e0] dark:text-[#b7a9ff]'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        ep.authRequired
                          ? 'bg-[#6d4aff] dark:bg-[#a796ff]'
                          : 'bg-emerald-500 dark:bg-emerald-400'
                      }`}
                    />
                    {ep.authRequired ? 'API key required' : 'Public'}
                  </span>
                </div>

                <h3 className="mt-3 font-display text-lg font-bold text-neutral-900 dark:text-white">
                  {ep.title}
                </h3>
                <p className="mt-1 text-sm text-[#4f526d] dark:text-[#c7cae2]">{ep.description}</p>

                <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-[#2d3047] dark:text-[#dce0f5]">Headers:</span>
                  {ep.headers.map((header) => (
                    <code
                      key={header}
                      className="rounded-md border border-black/[0.06] bg-black/[0.03] px-2 py-0.5 font-mono text-[11px] text-[#4a4d66] dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#c4b5fd]"
                    >
                      {header}
                    </code>
                  ))}
                </div>

                <div className="mt-4 grid gap-4 xl:grid-cols-2">
                  <CodeBlock
                    label={`Example request (${snippetLang === 'curl' ? 'cURL' : snippetLang === 'javascript' ? 'JavaScript' : 'Python'})`}
                    language={snippetLang === 'curl' ? 'bash' : snippetLang}
                    code={buildRequestSnippet(ep, snippetLang, origin)}
                  />
                  <CodeBlock
                    label="Example response (200 OK)"
                    language="json"
                    code={ep.responseExample}
                  />
                </div>

                {ep.errors.length > 0 && (
                  <div className="mt-5 overflow-x-auto rounded-xl border border-black/[0.07] dark:border-white/[0.09]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-black/[0.07] bg-black/[0.02] text-[#565872] dark:border-white/[0.09] dark:bg-white/[0.03] dark:text-[#a8acc8]">
                          <th className="px-3.5 py-2.5 font-semibold">Status</th>
                          <th className="px-3.5 py-2.5 font-semibold">Code</th>
                          <th className="px-3.5 py-2.5 font-semibold">Meaning</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                        {ep.errors.map((err) => (
                          <tr
                            key={err.status}
                            className="transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.025]"
                          >
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 font-mono font-semibold tabular-nums ${errorStatusBadgeClass(err.status)}`}
                              >
                                {err.status}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 font-mono font-medium text-[#4c35c7] dark:text-[#c4b5fd] whitespace-nowrap">
                              {err.code}
                            </td>
                            <td className="px-3.5 py-2.5 text-[#4a4d66] dark:text-[#c4c7df]">
                              {err.meaning}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
