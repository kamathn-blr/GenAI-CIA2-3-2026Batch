"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { GenerationResult } from "@/lib/contracts";
import RobotStory from "@/components/robot-story";
import RobotWorkbench from "@/components/robot-workbench";
import type { RobotInteraction } from "@/components/robot-crew";

type TabName = "script" | "explanation" | "safety" | "how-to";
type SpeechResultItem = { 0: { transcript: string }; isFinal: boolean };
type SpeechResults = { length: number; [index: number]: SpeechResultItem };
type SpeechResultEvent = Event & { resultIndex: number; results: SpeechResults };
type SpeechErrorEvent = Event & { error: string };
type SpeechRecognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognizer;
type SpeechWindow = Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };
type RecentScript = { id: string; savedAt: number; task: string; shell: string; distro: string; experience: string; result: GenerationResult };
function resultInteraction(result: GenerationResult): RobotInteraction {
  return result.needsClarification || result.riskLevel === "medium" || result.riskLevel === "high" || result.safetyNotes.length > 0 || result.flaggedBehaviors.length > 0 ? "warning" : "success";
}
const recentStorageKey = "shellsmith.recent.v2";
const refinementExamples = [
  "Add clear error handling and explain what happens if a command fails.",
  "Add short comments so I can understand each step.",
  "Show a dry-run preview before making any file changes.",
];

function highlightLine(line: string) {
  const pieces = line.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*|\$\{?[A-Za-z_][A-Za-z0-9_]*\}?|--?[A-Za-z][A-Za-z0-9-]*|\b(?:if|then|else|elif|fi|for|while|do|done|case|esac|in|function|select|until)\b)/g);
  return pieces.map((piece, index) => {
    let className = "";
    if (/^("|')/.test(piece)) className = "syntax-string";
    else if (piece.startsWith("#")) className = "syntax-comment";
    else if (/^\$/.test(piece)) className = "syntax-variable";
    else if (/^--?/.test(piece)) className = "syntax-flag";
    else if (/^(if|then|else|elif|fi|for|while|do|done|case|esac|in|function|select|until)$/.test(piece)) className = "syntax-keyword";
    return className ? <span className={className} key={index}>{piece}</span> : piece;
  });
}

function Icon({ name, size = 15 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "terminal") return <svg {...common}><path d="m4 17 5-5-5-5M12 19h8" /></svg>;
  if (name === "shield") return <svg {...common}><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></svg>;
  if (name === "copy") return <svg {...common}><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>;
  if (name === "download") return <svg {...common}><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M5 17v3h14v-3"/></svg>;
  if (name === "arrow") return <svg {...common}><path d="M7 17 17 7M7 7h10v10"/></svg>;
  if (name === "spark") return <svg {...common}><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14Z"/></svg>;
  if (name === "alert") return <svg {...common}><path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>;
  if (name === "mic") return <svg {...common}><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>;
  if (name === "mic-off") return <svg {...common}><path d="M9 9v3a3 3 0 0 0 5.1 2.1M15 9V5a3 3 0 0 0-5.8-1M5 10v2a7 7 0 0 0 12 4.9M19 10v2a6.9 6.9 0 0 1-.8 3.2M12 19v3m-4 0h8M3 3l18 18"/></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>;
}

export default function Generator() {
  const [task, setTask] = useState("");
  const [shell, setShell] = useState("bash");
  const [distro, setDistro] = useState("Portable Linux");
  const [experience, setExperience] = useState("beginner");
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [activeTab, setActiveTab] = useState<TabName>("script");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [recent, setRecent] = useState<RecentScript[]>([]);
  const [recentReady, setRecentReady] = useState(false);
  const [refinement, setRefinement] = useState("");
  const [robotInteraction, setRobotInteraction] = useState<RobotInteraction>("idle");
  const recognitionRef = useRef<SpeechRecognizer | null>(null);

  useEffect(() => {
    fetch("/api/v1/health", { cache: "no-store" }).then((response) => response.json()).then((body) => setConfigured(Boolean(body.generationConfigured))).catch(() => setConfigured(false));
  }, []);

  useEffect(() => () => recognitionRef.current?.stop(), []);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(recentStorageKey);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) setRecent(parsed.filter((item): item is RecentScript => Boolean(item && typeof item === "object" && typeof item.id === "string" && typeof item.task === "string" && item.result && typeof item.result.script === "string")).slice(0, 5));
      }
    } catch { /* Ignore unavailable or malformed local history. */ }
    setRecentReady(true);
  }, []);
  useEffect(() => {
    if (!recentReady || !result) return;
    const saved: RecentScript = { id: result.requestId, savedAt: Date.now(), task, shell, distro, experience, result };
    setRecent((current) => {
      const next = [saved, ...current.filter((item) => item.id !== saved.id)].slice(0, 5);
      try { localStorage.setItem(recentStorageKey, JSON.stringify(next)); } catch { /* History is optional when storage is unavailable. */ }
      return next;
    });
  }, [result, recentReady]);

  const riskLabel = useMemo(() => {
    if (!result) return "";
    return result.riskLevel === "needs-clarification" ? "Clarification needed" : `${result.riskLevel[0].toUpperCase()}${result.riskLevel.slice(1)} risk`;
  }, [result]);
  const scriptExtension = shell === "sh" ? "sh" : shell;
  const runCommand = `${shell} shellsmith-script.${scriptExtension}`;

  async function generate() {
    if (!task.trim() || busy) return;
    setBusy(true); setRobotInteraction("loading"); setError(""); setCopied(false); setResult(null); setRefinement(""); setActiveTab("script");
    try {
      const response = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task, shell, distro, experience }) });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error?.message || "Could not generate a script. Please try again.");
      const generated = body.data as GenerationResult;
      setResult(generated);
      setRobotInteraction(resultInteraction(generated));
    } catch (cause) {
      setRobotInteraction("error");
      setError(cause instanceof Error ? cause.message : "Could not reach the generator. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  async function refineScript() {
    if (!result?.script || !refinement.trim() || busy) return;
    setBusy(true); setRobotInteraction("loading"); setError(""); setCopied(false);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task, shell, distro, experience, previousScript: result.script, refinementInstruction: refinement.trim() }),
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error?.message || "Could not refine the script. Please try again.");
      const generated = body.data as GenerationResult;
      setResult(generated);
      setRobotInteraction(resultInteraction(generated));
      setRefinement("");
      setActiveTab("script");
    } catch (cause) {
      setRobotInteraction("error");
      setError(cause instanceof Error ? cause.message : "Could not reach the generator. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  async function copyScript() {
    if (!result?.script) return;
    try {
      await navigator.clipboard.writeText(result.script);
      setCopied(true); window.setTimeout(() => setCopied(false), 1800);
    } catch { setRobotInteraction("error"); setError("Clipboard access was blocked. Select the script and copy it manually."); }
  }

  function downloadScript() {
    if (!result?.script) return;
    const blob = new Blob([result.script.endsWith("\n") ? result.script : `${result.script}\n`], { type: "text/x-shellscript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const extension = shell === "sh" ? "sh" : shell;
    const link = document.createElement("a"); link.href = url; link.download = `shellsmith-script.${extension}`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function submitOnShortcut(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); void generate(); }
  }

  function restoreRecent(item: RecentScript) {
    setTask(item.task); setShell(item.shell); setDistro(item.distro); setExperience(item.experience);
    setResult(item.result); setRobotInteraction(resultInteraction(item.result)); setActiveTab("script"); setError(""); setCopied(false);
  }

  function clearRecent() {
    setRecent([]);
    try { localStorage.removeItem(recentStorageKey); } catch { /* Ignore unavailable storage. */ }
  }

  function toggleVoiceInput() {
    if (listening) { recognitionRef.current?.stop(); return; }
    const SpeechRecognition = (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setRobotInteraction("error");
      setVoiceMessage("Voice input is not supported by this browser. Type your request instead, or try a recent version of Chrome.");
      return;
    }
    const recognition = new SpeechRecognition();
    const startingText = task.trim();
    let receivedSpeech = false;
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const spoken = Array.from({ length: event.results.length }, (_, index) => event.results[index][0].transcript).join(" ").trim();
      setTask([startingText, spoken].filter(Boolean).join(startingText ? " " : ""));
      if (spoken) { receivedSpeech = true; setRobotInteraction("typing"); }
    };
    recognition.onerror = (event) => {
      const message = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Microphone access was blocked. Allow microphone access for this site in your browser settings, then try again."
        : event.error === "no-speech"
          ? "No speech was detected. Try again and speak after the listening indicator appears."
          : `Voice input stopped (${event.error}). You can still type your task.`;
      setVoiceMessage(message);
      setListening(false);
      setRobotInteraction("error");
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      setRobotInteraction((current) => current === "listening" ? (startingText || receivedSpeech ? "typing" : "idle") : current);
      setVoiceMessage((current) => current === "Listening… speak your Linux task." ? "Voice input finished. Review the transcript, then generate your script." : current);
    };
    recognitionRef.current = recognition;
    setVoiceMessage("Listening… speak your Linux task.");
    setRobotInteraction("listening");
    setListening(true);
    try { recognition.start(); } catch {
      recognitionRef.current = null;
      setListening(false);
      setRobotInteraction("error");
      setVoiceMessage("Could not start voice input. Check microphone permission and try again.");
    }
  }

  return <div className="app-shell">
    <header className="topbar">
      <Link className="brand" href="/" aria-label="ShellSmith home"><span className="brand-mark"><Icon name="terminal" size={17}/></span><span>shellsmith<em> / AI utility</em></span></Link>
      <div className="top-actions"><div className="status" aria-live="polite"><span className={`dot ${configured ? "ready" : ""}`}/>{configured === null ? "CHECKING API" : configured ? "GEMINI READY" : "API KEY NEEDED"}</div><Link className="docs-link" href="/docs">API docs <Icon name="arrow" size={12}/></Link></div>
    </header>

    <main>
      <RobotStory interaction={robotInteraction} />
      <div id="workspace" className="shellsmith-workspace">
      <section className="hero"><div className="eyebrow"><span/>Natural language to Linux shell<span/></div><h1>Linux tasks, <strong>translated.</strong></h1><p>Describe what you need. Get a readable shell script with line-by-line explanations and safety notes, ready for you to review.</p><div className="flow-steps" aria-label="How ShellSmith works"><span><b>01</b> Describe the task</span><i aria-hidden="true"/><span><b>02</b> Choose your shell</span><i aria-hidden="true"/><span><b>03</b> Review the script</span></div></section>
      <RobotWorkbench interaction={robotInteraction} task={task} />

      <div className="robot-mobile-dock" aria-hidden="true"><span>Echo · understands your task</span><span>Forge · builds your script</span></div>
      <section className="workbench" aria-label="Shell script generator">
        <div className="workbench-head"><div className="workbench-label"><span className="label-icon"><Icon name="terminal" size={15}/></span>Describe your task</div><div className="head-tools"><button className={`voice-btn ${listening ? "listening" : ""}`} type="button" onClick={toggleVoiceInput} disabled={busy} aria-pressed={listening}><Icon name={listening ? "mic-off" : "mic"} size={13}/>{listening ? "Stop listening" : "Speak request"}</button><div className="secure-note"><Icon name="shield" size={12}/> Scripts are never run here</div></div></div>
        <div className="input-wrap"><label htmlFor="task" className="visually-hidden">Describe the Linux task for your shell script</label><textarea id="task" className="task-input" maxLength={6000} placeholder="e.g. Find files larger than 100 MB in my home folder and list them from largest to smallest..." value={task} onChange={(event) => { setTask(event.target.value); setRobotInteraction(event.target.value.trim() ? "typing" : "idle"); if (!listening) setVoiceMessage(""); }} onKeyDown={submitOnShortcut}/><div className="input-meta"><span>Type or speak. Review the request before generating.</span><span className="input-meta-actions"><span>{task.length.toLocaleString()} / 6,000</span>{task && <button className="text-action" type="button" onClick={() => { setTask(""); setRobotInteraction("idle"); setError(""); }} aria-label="Clear task">Clear</button>}</span></div>{voiceMessage && <div className={`voice-feedback ${listening ? "listening" : ""}`} role="status"><span className="voice-dot"/>{voiceMessage}</div>}</div>
        <div className="options-row"><div className="field"><label htmlFor="shell">Shell</label><select id="shell" value={shell} onChange={(event) => setShell(event.target.value)}><option value="bash">Bash</option><option value="sh">POSIX sh</option><option value="zsh">Zsh</option><option value="fish">Fish</option></select></div><div className="field"><label htmlFor="distro">Linux target</label><select id="distro" value={distro} onChange={(event) => setDistro(event.target.value)}><option>Portable Linux</option><option>Ubuntu / Debian</option><option>Fedora / RHEL</option><option>Arch Linux</option></select></div><div className="field"><label htmlFor="experience">Explain for</label><select id="experience" value={experience} onChange={(event) => setExperience(event.target.value)}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></div><button className="generate-btn" type="button" onClick={() => void generate()} disabled={!task.trim() || busy}>{busy ? <><span className="spinner"/>Generating...</> : <>Generate script <Icon name="arrow" size={13}/></>}</button></div>
      </section>

      {recent.length > 0 && <section className="recent-section" aria-label="Recent scripts"><div className="recent-heading"><div><strong>Recent scripts</strong><span>Saved only in this browser</span></div><button type="button" className="recent-clear" onClick={clearRecent}>Clear history</button></div><div className="recent-list">{recent.map((item) => <button className="recent-item" type="button" key={item.id} onClick={() => restoreRecent(item)}><span className="recent-task">{item.task}</span><span className="recent-meta">{item.shell} · {new Date(item.savedAt).toLocaleDateString()}</span></button>)}</div></section>}
      {error && <div className="error-banner" role="alert">{error}</div>}

      <section className="result-card" aria-label="Generated result" aria-live="polite">
        <div className="result-top"><div className="tabs" role="tablist" aria-label="Generated result sections">{([ ["script", "Script"], ["explanation", "Explanation"], ["safety", "Safety review"], ["how-to", "How to use"] ] as const).map(([id, label]) => <button type="button" key={id} className={`tab ${activeTab === id ? "active" : ""}`} role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)}>{label}</button>)}</div><div className="result-top-right"><span className={`result-state ${result ? "ready" : "waiting"}`}>{result ? result.needsClarification ? "Needs clarification" : "Ready to review" : "Your result"}</span><div className="result-actions"><button className="small-btn" type="button" onClick={() => void copyScript()} disabled={!result?.script || result.needsClarification} aria-label="Copy generated script"><Icon name="copy" size={12}/><span>{copied ? "Copied" : "Copy"}</span></button><button className="small-btn" type="button" onClick={downloadScript} disabled={!result?.script || result.needsClarification} aria-label={`Download ${shell} script file`}><Icon name="download" size={12}/><span>Download .{shell === "sh" ? "sh" : shell}</span></button></div></div></div>
        {activeTab === "how-to" ? <div className="how-to-panel" role="tabpanel" aria-label="How to use your generated script">
          <div className="how-to-intro"><span className="how-to-kicker">FROM GENERATED CODE TO YOUR TERMINAL</span><h2>How to use your script</h2><p>ShellSmith creates the script for you, but it does not run it. Review the code first, then run it in your Linux terminal when you’re ready.</p></div>
          <ol className="how-to-steps">
            <li><span className="how-to-number">01</span><div><h3>Get the code</h3><p>Use <strong>Copy</strong> to paste it into a file, or choose <strong>Download .{scriptExtension}</strong> to save the script.</p></div></li>
            <li><span className="how-to-number">02</span><div><h3>Review it before running</h3><p>Read the full script, its explanation, and the Safety review. Make sure the selected shell matches the shell you plan to use.</p></div></li>
            <li><span className="how-to-number">03</span><div><h3>Run it from your Linux terminal</h3><p>Open a terminal, move to the folder where the downloaded file is saved, then run:</p><code className="how-to-command">{runCommand}</code><p className="how-to-note">This runs the script as a whole. You can also review and run commands one at a time if you want to check each step as it goes.</p></div></li>
          </ol>
          <div className="how-to-tip"><Icon name="info" size={14}/><span>If a command is unclear or the script would change important files, pause and inspect it before running. ShellSmith does not execute or test scripts on your computer.</span></div>
        </div> : !result ? <div className="result-empty"><div className="empty-inner"><div className="empty-mark">{busy ? <span className="spinner"/> : <Icon name="spark" size={16}/>}</div><div className="empty-title">{busy ? "Building your script" : "Your script will appear here"}</div><div className="empty-copy">{busy ? "Gemini is translating your task and reviewing the commands." : "Write a task above to get started. Review every generated command before using it."}</div></div></div> : <>
          {activeTab === "script" && <><div className="code-area" aria-label="Generated Bash script">{result.script ? result.script.split("\n").map((line, index) => <div className="line" key={`${index}-${line}`}><span className="line-no">{index + 1}</span><span className="script-text">{line ? highlightLine(line) : " "}</span></div>) : <span className="code-placeholder">No executable script was generated for this request.</span>}</div>{result.assumptions.length > 0 && <div className="notice"><Icon name="info" size={13}/><span><strong>Assumptions:</strong> {result.assumptions.join(" · ")}</span></div>}</>}
          {activeTab === "explanation" && <div className="explanation"><p>{result.explanation}</p>{result.needsClarification && result.clarificationQuestion && <><h3>Before generating</h3><p>{result.clarificationQuestion}</p></>}{result.lineExplanations.filter((item) => result.script.split("\n")[item.line - 1]?.trim()).length > 0 && <><h3>Line-by-line guide</h3><ol className="line-guide">{result.lineExplanations.filter((item) => result.script.split("\n")[item.line - 1]?.trim()).map((item) => <li key={item.line}><span className="guide-number">{item.line}</span><span><code>{result.script.split("\n")[item.line - 1]}</code><span className="guide-copy">{item.explanation}</span></span></li>)}</ol></>}{result.environmentNotes.length > 0 && <><h3>Environment compatibility</h3><ul>{result.environmentNotes.map((item, i) => <li key={i}>{item}</li>)}</ul></>}{result.assumptions.length > 0 && <><h3>Assumptions</h3><ul>{result.assumptions.map((item, i) => <li key={i}>{item}</li>)}</ul></>}</div>}
          {activeTab === "safety" && <div className={`risk-box ${result.riskLevel}`}><Icon name={result.riskLevel === "low" ? "shield" : "alert"} size={15}/><div><strong>{riskLabel}</strong><div>{result.safetyNotes.length ? result.safetyNotes.join(" ") : "No known high-impact command pattern was detected by the basic review. Inspect the whole script before using it."}{result.riskFindings.length > 0 && <ol className="safety-findings">{result.riskFindings.map((finding, i) => <li key={`${finding.line}-${i}`}><span className="finding-line">Line {finding.line} · {finding.severity}</span><code>{finding.command}</code><span>{finding.reason}</span></li>)}</ol>}{result.flaggedBehaviors.length > 0 && <ul>{result.flaggedBehaviors.map((item, i) => <li key={i}>{item}</li>)}</ul>}</div></div></div>}
          <div className="notice"><Icon name="alert" size={13}/><span><strong>Review before use.</strong> This script has not been executed or tested. The automated safety review can miss risks.</span></div>
        </>}
      </section>
      {result && !result.needsClarification && <section className="refine-panel" aria-label="Refine generated script">
        <div className="refine-heading"><div><strong>Refine this script</strong><span>Ask for a change; ShellSmith will return a complete updated script.</span></div><span className="refine-context">Current script included as context</span></div>
        <label htmlFor="refinement" className="visually-hidden">Describe how to change this script</label>
        <textarea id="refinement" className="refine-input" maxLength={1500} placeholder="e.g. Add clear error messages if the backup copy fails..." value={refinement} onChange={(event) => setRefinement(event.target.value)} onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); void refineScript(); } }} disabled={busy}/>
        <div className="refine-suggestions"><span>Try:</span>{refinementExamples.map((suggestion) => <button type="button" key={suggestion} onClick={() => setRefinement(suggestion)} disabled={busy}>{suggestion}</button>)}</div>
        <div className="refine-actions"><span>Review the updated script and safety notes before using it. · {refinement.length} / 1,500</span><button className="generate-btn" type="button" onClick={() => void refineScript()} disabled={!refinement.trim() || busy}>{busy ? <><span className="spinner"/>Updating...</> : <>Update script <Icon name="arrow" size={13}/></>}</button></div>
      </section>}
      <div className="success-note" aria-live="polite">{copied ? "Script copied to clipboard." : ""}</div>
      <footer className="footer"><span>Made for careful command-line work.</span><div className="footer-right"><span>NO AUTO-EXECUTION</span><Link href="/docs">API reference</Link><a href="/api/v1/health" target="_blank" rel="noreferrer">Service status ↗</a></div></footer>
      </div>
    </main>
  </div>;
}
