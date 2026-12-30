import type { SupportedLanguage } from '../../shared/patterns';

function langFence(language: string): string {
  const map: Record<string, string> = {
    Python: 'python',
    Java: 'java',
    JavaScript: 'javascript',
    'C++': 'cpp',
  };
  return map[language] || '';
}

function formatMermaidBlock(mermaid?: string): string {
  const cleaned = (mermaid || '')
    .trim()
    .replace(/^```(?:mermaid)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/\\n/g, '\n')
    .trim();
  if (!cleaned) return '';
  return `\n## UML Diagram\n\n\`\`\`mermaid\n${cleaned}\n\`\`\`\n`;
}

export function buildIdentifyMarkdown(params: {
  language: SupportedLanguage;
  code: string;
  pattern: string;
  category: string;
  confidence: number;
  summary: string;
  why: string;
  keyClues: string[];
  mermaid?: string;
}): string {
  const clues = params.keyClues.length
    ? params.keyClues.map((c) => `- ${c}`).join('\n')
    : '- None listed';
  const fence = langFence(params.language);

  return [
    `# PatternPilot Study Note — ${params.pattern}`,
    '',
    `- **Mode:** Identify Pattern`,
    `- **Category:** ${params.category}`,
    `- **Language:** ${params.language}`,
    `- **Confidence:** ${params.confidence}%`,
    '',
    '## Summary',
    '',
    params.summary || 'No summary provided.',
    '',
    '## Why It Matches',
    '',
    params.why || 'No explanation provided.',
    '',
    '## Key Clues',
    '',
    clues,
    formatMermaidBlock(params.mermaid).trimEnd(),
    '',
    '## Analyzed Code',
    '',
    `\`\`\`${fence}`,
    params.code.trim(),
    '```',
    '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function buildRecommendMarkdown(params: {
  language: SupportedLanguage;
  problem: string;
  recommendations: Array<{
    pattern: string;
    category: string;
    fitScore: number;
    whyItFits: string;
    whenNotToUse: string;
    exampleCode: string;
  }>;
  beginnerTip?: string;
  mermaid?: string;
}): string {
  const fence = langFence(params.language);
  const top = params.recommendations[0]?.pattern || 'Design Pattern';

  const recsSection = params.recommendations
    .map((rec, i) => {
      const codeBlock = rec.exampleCode?.trim()
        ? `\n### Example (${params.language})\n\n\`\`\`${fence}\n${rec.exampleCode.trim()}\n\`\`\`\n`
        : '';
      return [
        `## ${i + 1}. ${rec.pattern} (${rec.category} · ${Math.round(rec.fitScore)}% fit)`,
        '',
        `**Why it fits:** ${rec.whyItFits}`,
        '',
        `**When not to use:** ${rec.whenNotToUse}`,
        codeBlock.trimEnd(),
      ].join('\n');
    })
    .join('\n\n');

  return [
    `# PatternPilot Study Note — ${top}`,
    '',
    `- **Mode:** Pattern Recommendation`,
    `- **Target Language:** ${params.language}`,
    '',
    '## Problem Statement',
    '',
    `> ${params.problem.trim().replace(/\n+/g, '\n> ')}`,
    '',
    recsSection,
    params.beginnerTip ? `\n## Beginner Tip\n\n${params.beginnerTip}` : '',
    formatMermaidBlock(params.mermaid).trimEnd(),
    '',
  ]
    .filter((part) => part !== '')
    .join('\n');
}

export function buildAntiPatternsMarkdown(params: {
  language: SupportedLanguage;
  code: string;
  summary: string;
  suggestedPattern?: string;
  suggestedCategory?: string;
  issues: Array<{
    name: string;
    severity: string;
    explanation: string;
    fixHint: string;
  }>;
}): string {
  const fence = langFence(params.language);
  const issuesList = params.issues.length
    ? params.issues
        .map(
          (issue) =>
            `### ${issue.name} (${issue.severity.toUpperCase()} severity)\n\n${issue.explanation}\n\n- **Fix hint:** ${issue.fixHint}`
        )
        .join('\n\n')
    : 'No major anti-patterns reported.';

  return [
    `# PatternPilot Code Review — ${params.language}`,
    '',
    `- **Mode:** Anti-Pattern Review`,
    params.suggestedPattern && params.suggestedPattern !== 'None'
      ? `- **Suggested Pattern:** ${params.suggestedPattern}${params.suggestedCategory ? ` (${params.suggestedCategory})` : ''}`
      : '',
    '',
    '## Summary',
    '',
    params.summary || 'No summary provided.',
    '',
    '## Issues Found',
    '',
    issuesList,
    '',
    '## Original Code',
    '',
    `\`\`\`${fence}`,
    params.code.trim(),
    '```',
    '',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

export function buildRefactorMarkdown(params: {
  language: SupportedLanguage;
  pattern: string;
  originalCode: string;
  refactoredCode: string;
  changesSummary: string[];
  mermaid?: string;
}): string {
  const fence = langFence(params.language);
  const changes = params.changesSummary.length
    ? params.changesSummary.map((c) => `- ${c}`).join('\n')
    : '- Refactored into a cleaner structure.';

  return [
    `# PatternPilot Refactor — ${params.pattern}`,
    '',
    `- **Mode:** Refactor`,
    `- **Language:** ${params.language}`,
    `- **Applied Pattern:** ${params.pattern}`,
    '',
    '## Key Changes',
    '',
    changes,
    formatMermaidBlock(params.mermaid).trimEnd(),
    '',
    '## Before',
    '',
    `\`\`\`${fence}`,
    params.originalCode.trim(),
    '```',
    '',
    '## After',
    '',
    `\`\`\`${fence}`,
    params.refactoredCode.trim(),
    '```',
    '',
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}
