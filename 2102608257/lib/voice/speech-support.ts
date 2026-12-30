export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

export interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
  onend: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
  onerror:
    | ((
        this: SpeechRecognitionInstance,
        ev: SpeechRecognitionErrorEventLike,
      ) => void)
    | null;
  onresult:
    | ((
        this: SpeechRecognitionInstance,
        ev: SpeechRecognitionEventLike,
      ) => void)
    | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export interface VoiceCapabilities {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
}

/**
 * Safely retrieves the browser's SpeechRecognition constructor, if supported.
 */
export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Checks whether browser Speech Synthesis is supported.
 */
export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return (
    "speechSynthesis" in window &&
    typeof window.speechSynthesis?.speak === "function" &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

/**
 * Feature-detects speech recognition and synthesis safely without requesting permissions.
 */
export function detectVoiceCapabilities(): VoiceCapabilities {
  return {
    recognitionSupported: getSpeechRecognitionConstructor() !== null,
    synthesisSupported: isSpeechSynthesisSupported(),
  };
}

/**
 * Maps Web Speech API error codes to clear, actionable user-facing messages.
 */
export function mapSpeechErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied. Allow microphone access in your browser settings or type your question below.";
    case "no-speech":
      return "No speech was detected. Try speaking closer to your microphone or type your question.";
    case "audio-capture":
      return "No microphone was found on this device. You can continue using text chat.";
    case "network":
      return "Speech recognition encountered a network error. Please try again or use text chat.";
    case "aborted":
      return "Voice input stopped.";
    default:
      return "Voice input could not complete. Text chat remains available.";
  }
}

/**
 * Cleans lightweight Markdown syntax so spoken playback sounds natural.
 */
export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .trim();
}

const NUMBER_PATTERN = "\\d+(?:,\\d{2,3})*(?:\\.\\d+)?";

const CURRENCY_SPECS: ReadonlyArray<{
  code: string;
  singular: string;
  plural: string;
}> = [
  { code: "INR", singular: "indian rupee", plural: "indian rupees" },
  { code: "USD", singular: "US dollar", plural: "US dollars" },
  { code: "EUR", singular: "euro", plural: "euros" },
  { code: "GBP", singular: "British pound", plural: "British pounds" },
];

const ENERGY_UNITS: Record<string, { singular: string; plural: string }> = {
  kwh: { singular: "kilo watt hour", plural: "kilo watt hours" },
  mwh: { singular: "mega watt hour", plural: "mega watt hours" },
  kw: { singular: "kilo watt", plural: "kilo watts" },
};

function isSingularQuantity(rawNumber: string): boolean {
  return rawNumber.trim() === "1";
}

function formatCurrencyValue(
  rawNumber: string,
  singular: string,
  plural: string,
): string {
  return `${rawNumber} ${isSingularQuantity(rawNumber) ? singular : plural}`;
}

function stripExtendedMarkdownForSpeech(text: string): string {
  return (
    text
      // Fenced code blocks -> inner content
      .replace(/```[^\n`]*\n([\s\S]*?)```/g, "$1")
      // Inline code -> inner text (must run before unit/currency expansions)
      .replace(/`([^`\n]+)`/g, "$1")
      // Markdown links & images -> visible label text
      .replace(/!?\[([^\]]+)\]\((?:[^()\n]+|\([^)\n]*\))*\)/g, "$1")
      // Markdown headings -> sentence ending with punctuation
      .replace(
        /^\s*#{1,6}\s+(.+?)(?:\s+#+)?\s*$/gm,
        (_match, heading: string) => {
          const cleaned = heading.trim();
          return /[.!?:]$/.test(cleaned) ? cleaned : `${cleaned}.`;
        },
      )
      // Blockquotes
      .replace(/^\s*>\s+/gm, "")
      // Single-marker italics without disturbing math (3 * 4) or snake_case
      .replace(
        /(^|[\s(])\*([^\s*\n](?:[^*\n]*[^\s*\n])?)\*(?=[\s.,!?;:)]|$)/g,
        "$1$2",
      )
      .replace(
        /(^|[\s(])_([^\s_\n](?:[^_\n]*[^\s_\n])?)_(?=[\s.,!?;:)]|$)/g,
        "$1$2",
      )
      // Prevent stripMarkdownForSpeech from doubling periods after sentence-ending headings/paragraphs
      .replace(/([.!?:])[ \t]*\n{2,}/g, "$1\n")
  );
}

function expandCurrenciesForSpeech(text: string): string {
  let out = text;

  // Symbol currencies (using function replacers so "$1" is never treated as a backreference)
  out = out.replace(
    new RegExp(
      `(^|[^A-Za-z0-9_])(?:[Ii][Nn][Rr]\\s+)?₹\\s*(${NUMBER_PATTERN})(?:\\s*[Ii][Nn][Rr]\\b)?`,
      "g",
    ),
    (_match, prefix: string, num: string) =>
      `${prefix}${formatCurrencyValue(num, "indian rupee", "indian rupees")}`,
  );

  out = out.replace(
    new RegExp(
      `(^|[^A-Za-z0-9_])(?:[Ii][Nn][Rr]\\s+)?[Rr][Ss]\\.?\\s*(${NUMBER_PATTERN})(?:\\s*[Ii][Nn][Rr]\\b)?`,
      "g",
    ),
    (_match, prefix: string, num: string) =>
      `${prefix}${formatCurrencyValue(num, "indian rupee", "indian rupees")}`,
  );
  out = out.replace(
    new RegExp(
      `(^|[^A-Za-z0-9_])(${NUMBER_PATTERN})\\s*[Rr][Ss]\\.?(?!\\w)(?:\\s*[Ii][Nn][Rr]\\b)?`,
      "g",
    ),
    (_match, prefix: string, num: string) =>
      `${prefix}${formatCurrencyValue(num, "indian rupee", "indian rupees")}`,
  );

  // Require uppercase US$ or USD $ so ordinary lowercase "cost us $50" keeps "us"
  out = out.replace(
    new RegExp(
      `(^|[^A-Za-z0-9_])(?:[Uu][Ss][Dd]\\s+|US)?\\$\\s*(${NUMBER_PATTERN})(?:\\s*[Uu][Ss][Dd]\\b)?`,
      "g",
    ),
    (_match, prefix: string, num: string) =>
      `${prefix}${formatCurrencyValue(num, "US dollar", "US dollars")}`,
  );

  out = out.replace(
    new RegExp(
      `(^|[^A-Za-z0-9_])(?:[Ee][Uu][Rr]\\s+)?€\\s*(${NUMBER_PATTERN})(?:\\s*[Ee][Uu][Rr]\\b)?`,
      "g",
    ),
    (_match, prefix: string, num: string) =>
      `${prefix}${formatCurrencyValue(num, "euro", "euros")}`,
  );

  out = out.replace(
    new RegExp(
      `(^|[^A-Za-z0-9_])(?:[Gg][Bb][Pp]\\s+)?£\\s*(${NUMBER_PATTERN})(?:\\s*[Gg][Bb][Pp]\\b)?`,
      "g",
    ),
    (_match, prefix: string, num: string) =>
      `${prefix}${formatCurrencyValue(num, "British pound", "British pounds")}`,
  );

  // ISO currency codes: prefix (INR 1,250), suffix (1,250 INR), then standalone (INR)
  for (const { code, singular, plural } of CURRENCY_SPECS) {
    out = out.replace(
      new RegExp(`\\b${code}\\s*(${NUMBER_PATTERN})\\b`, "gi"),
      (_match, num: string) => formatCurrencyValue(num, singular, plural),
    );
    out = out.replace(
      new RegExp(`(^|[^A-Za-z0-9_])(${NUMBER_PATTERN})\\s*${code}\\b`, "gi"),
      (_match, prefix: string, num: string) =>
        `${prefix}${formatCurrencyValue(num, singular, plural)}`,
    );
    out = out.replace(new RegExp(`\\b${code}\\b`, "gi"), () => plural);
  }

  // Standalone currency symbols without numeric values
  out = out
    .replace(/₹/g, () => "indian rupees")
    .replace(/(^|[^A-Za-z0-9_])[Rr][Ss]\.(?!\w)/g, "$1indian rupees")
    .replace(/€/g, () => "euros")
    .replace(/£/g, () => "British pounds");

  return out;
}

/**
 * Normalizes markdown, energy units, currencies, rates, and assistant shorthand
 * into clear, human-understandable phrases for Web Speech synthesis.
 */
export function formatTextForSpeech(text: string): string {
  if (!text.trim()) {
    return "";
  }

  let out = stripMarkdownForSpeech(stripExtendedMarkdownForSpeech(text));
  if (!out) {
    return "";
  }

  out = expandCurrenciesForSpeech(out);

  // Expand MoM before "%" replacement so "12% mom" also expands without touching "my mom"
  out = out
    .replace(
      new RegExp(`(${NUMBER_PATTERN}\\s*%)\\s*mom\\b`, "gi"),
      "$1 month over month",
    )
    .replace(/\b(?:MoM|MOM)\b/g, "month over month")
    .replace(/\byoy\b/gi, "year over year")
    .replace(/\bco[2₂]\b/gi, "carbon dioxide")
    .replace(/\be\.g\.?(?!\w)/gi, "for example")
    .replace(/\bapprox\.?(?!\w)/gi, "approximately")
    .replace(/\bvs\.?(?!\w)/gi, "versus");

  // Percentage values after numbers
  out = out.replace(new RegExp(`(${NUMBER_PATTERN})\\s*%`, "g"), "$1 percent");

  // Rate denominators per energy unit (e.g. "8 indian rupees/kWh")
  out = out.replace(/\s*\/\s*(kwh|mwh|kw)\b/gi, (_match, unit: string) => {
    const entry = ENERGY_UNITS[unit.toLowerCase()];
    return ` per ${entry.singular}`;
  });

  // Energy quantities and bare units ("1 kWh", "kWh", "300kWh", "5 kW", "2 MWh")
  out = out.replace(
    new RegExp(
      `(^|[^A-Za-z0-9_])(?:(${NUMBER_PATTERN})\\s*)?(kwh|mwh|kw)\\b`,
      "gi",
    ),
    (_match, prefix: string, num: string | undefined, unit: string) => {
      const entry = ENERGY_UNITS[unit.toLowerCase()];
      if (!num) {
        return `${prefix}${entry.singular}`;
      }
      const label = isSingularQuantity(num) ? entry.singular : entry.plural;
      return `${prefix}${num} ${label}`;
    },
  );

  // Rate period suffixes ("/day", "/month", "/week", "/year", "/yr")
  out = out.replace(
    /\s*\/\s*(day|month|week|year|yr)\b/gi,
    (_match, period: string) => {
      const normalized =
        period.toLowerCase() === "yr" ? "year" : period.toLowerCase();
      return ` per ${normalized}`;
    },
  );

  return out.replace(/[ \t]{2,}/g, " ").trim();
}
