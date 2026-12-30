"use client";

import * as React from "react";
import {
  AlertCircle,
  Bot,
  Info,
  Loader2,
  RefreshCw,
  Send,
  Square,
  Trash2,
  User,
  Volume2,
} from "lucide-react";
import { SafeAnswerText } from "@/components/assistant/safe-answer-text";
import {
  VoiceControls,
  type VoiceListeningState,
} from "@/components/assistant/voice-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TextDecode } from "@/components/ui/motion";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import type { ChatMessageItem } from "@/lib/ai/assistant-service";
import {
  formatTextForSpeech,
  getSpeechRecognitionConstructor,
  isSpeechSynthesisSupported,
  mapSpeechErrorMessage,
  type SpeechRecognitionInstance,
} from "@/lib/voice/speech-support";

const subscribeNoop = () => () => {};

const SUGGESTED_QUESTIONS = [
  "How has my daily electricity consumption changed across my verified bills?",
  "Explain my latest detected consumption anomaly and what evidence triggered it.",
  "Summarize my verified bills and total spending by currency.",
  "What practical steps can help reduce household electricity usage?",
] as const;

export interface AssistantWorkspaceProps {
  initialMessages: ChatMessageItem[];
  aiConfigured: boolean;
  initialPrompt?: string;
}

export function AssistantWorkspace({
  initialMessages,
  aiConfigured,
  initialPrompt = "",
}: AssistantWorkspaceProps) {
  const { pushToast } = useToast();
  const [messages, setMessages] =
    React.useState<ChatMessageItem[]>(initialMessages);
  const [question, setQuestion] = React.useState(initialPrompt);
  const [sending, setSending] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = React.useState<
    string | null
  >(null);

  // Voice state (client-side progressive enhancement; no raw audio persisted)
  const recognitionSupported = React.useSyncExternalStore(
    subscribeNoop,
    () => getSpeechRecognitionConstructor() !== null,
    () => false,
  );
  const synthesisSupported = React.useSyncExternalStore(
    subscribeNoop,
    () => isSpeechSynthesisSupported(),
    () => false,
  );
  const [listeningState, setListeningState] =
    React.useState<VoiceListeningState>("idle");
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = React.useState(false);
  const [speakingMessageId, setSpeakingMessageId] = React.useState<
    string | null
  >(null);

  const recognitionRef = React.useRef<SpeechRecognitionInstance | null>(null);
  const baseDraftRef = React.useRef<string>("");

  React.useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      if (isSpeechSynthesisSupported()) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeaking = React.useCallback(() => {
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  }, []);

  const speakText = React.useCallback(
    (messageId: string, rawText: string) => {
      if (!isSpeechSynthesisSupported()) return;
      const clean = formatTextForSpeech(rawText);
      if (!clean) return;

      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(clean);
      utterance.lang = "en-US";
      utterance.onstart = () => {
        setSpeakingMessageId(messageId);
      };
      utterance.onend = () => {
        setSpeakingMessageId((current) =>
          current === messageId ? null : current,
        );
      };
      utterance.onerror = () => {
        setSpeakingMessageId(null);
      };
      setSpeakingMessageId(messageId);
      window.speechSynthesis.speak(utterance);
    },
    [],
  );

  const stopListening = React.useCallback(() => {
    if (recognitionRef.current) {
      setListeningState("processing");
      try {
        recognitionRef.current.stop();
      } catch {
        setListeningState("idle");
      }
    }
  }, []);

  const startListening = React.useCallback(() => {
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setVoiceError("Voice input is not supported in this browser.");
      return;
    }

    stopSpeaking();
    setVoiceError(null);
    baseDraftRef.current = question.trim();

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang =
        typeof navigator !== "undefined" && navigator.language
          ? navigator.language
          : "en-US";

      recognition.onstart = () => {
        setListeningState("listening");
      };

      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i]?.[0]?.transcript ?? "";
          transcript += item;
        }
        const cleaned = transcript.trim();
        const prefix = baseDraftRef.current;
        setQuestion(prefix && cleaned ? `${prefix} ${cleaned}` : cleaned || prefix);
      };

      recognition.onerror = (event) => {
        if (event.error === "aborted") {
          setListeningState("idle");
          return;
        }
        setVoiceError(mapSpeechErrorMessage(event.error));
        setListeningState("error");
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setListeningState((prev) => (prev === "error" ? "error" : "idle"));
      };

      recognitionRef.current = recognition;
      setListeningState("listening");
      recognition.start();
    } catch {
      setVoiceError(
        "Unable to start microphone speech recognition. Continue with text chat.",
      );
      setListeningState("error");
    }
  }, [question, stopSpeaking]);

  function handleToggleListening() {
    if (listeningState === "listening") {
      stopListening();
    } else {
      startListening();
    }
  }

  async function submitQuestion(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    if (listeningState === "listening") {
      stopListening();
    }

    const optimisticUserId = `optimistic-u-${Date.now()}`;
    const optimisticNow = new Date().toISOString();
    const historyPayload = messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    // Optimistic UI: append the user's turn immediately before Groq replies
    setMessages((prev) => [
      ...prev,
      {
        id: optimisticUserId,
        role: "user",
        content: trimmed,
        caveats: [],
        referencedPeriods: [],
        createdAt: optimisticNow,
      },
    ]);
    setQuestion("");
    setError(null);
    setLastFailedQuestion(null);
    setVoiceError(null);
    setSending(true);

    try {
      const res = await fetch("/api/v1/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history: historyPayload,
        }),
      });

      const body = (await res.json()) as {
        reply?: {
          answer: string;
          caveats: string[];
          referencedPeriods: string[];
          model: string;
          provider: string;
        };
        userMessageId?: string;
        assistantMessageId?: string;
        error?: { message?: string };
      };

      if (!res.ok || !body.reply) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserId));
        setQuestion(trimmed);
        const msg =
          body.error?.message ??
          "Assistant request failed. Your question was preserved for retry.";
        setError(msg);
        setLastFailedQuestion(trimmed);
        return;
      }

      const now = new Date().toISOString();
      const assistantId = body.assistantMessageId ?? `a-${Date.now()}`;
      const resolvedUserId = body.userMessageId ?? optimisticUserId;
      const assistantTurn: ChatMessageItem = {
        id: assistantId,
        role: "assistant",
        content: body.reply.answer,
        caveats: body.reply.caveats,
        referencedPeriods: body.reply.referencedPeriods,
        model: body.reply.model,
        createdAt: now,
      };

      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === optimisticUserId ? { ...m, id: resolvedUserId } : m,
        ),
        assistantTurn,
      ]);

      if (autoSpeak && synthesisSupported) {
        speakText(assistantId, body.reply.answer);
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserId));
      setQuestion(trimmed);
      setError(
        "Network error while contacting the assistant. Your question was preserved — please retry.",
      );
      setLastFailedQuestion(trimmed);
    } finally {
      setSending(false);
    }
  }

  async function handleClearHistory() {
    stopSpeaking();
    const prevMessages = messages;
    setMessages([]);
    setClearing(true);
    try {
      const res = await fetch("/api/v1/assistant/chat", { method: "DELETE" });
      if (!res.ok) {
        setMessages(prevMessages);
        pushToast({
          title: "Could not clear history",
          tone: "error",
        });
        return;
      }
      pushToast({ title: "Conversation cleared", tone: "info" });
    } catch {
      setMessages(prevMessages);
      pushToast({ title: "Network error", tone: "error" });
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Informational notice */}
      <Card>
        <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] text-[var(--ww-accent)]">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[var(--ww-text)]">
                  Grounded text &amp; voice assistant
                </p>
                <Badge variant="info">Informational only</Badge>
              </div>
              <p className="text-xs text-[var(--ww-text-muted)]">
                Answers use only your authorized verified bills, analytics, and
                anomaly evidence via server-side Groq credentials. No raw audio
                is stored.
              </p>
            </div>
          </div>

          {messages.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={clearing || sending}
              onClick={() => void handleClearHistory()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {clearing ? "Clearing..." : "Clear history"}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {!aiConfigured ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 p-4 text-sm text-[var(--ww-text)]"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-medium">Groq server credentials not configured</p>
            <p className="text-xs text-[var(--ww-text-muted)]">
              Set <code className="text-[var(--ww-text)]">GROQ_API_KEY</code>{" "}
              and <code className="text-[var(--ww-text)]">GROQ_MODEL</code> in{" "}
              <code className="text-[var(--ww-text)]">.env.local</code> on the
              server to enable live AI responses.
            </p>
          </div>
        </div>
      ) : null}

      {/* Suggested Prompts */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Suggested questions</CardTitle>
          <CardDescription>
            Click a prompt to populate the editable input below.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((prompt) => (
            <Button
              key={prompt}
              type="button"
              variant="outline"
              size="sm"
              disabled={sending}
              onClick={() => {
                setQuestion(prompt);
              }}
              className="h-auto whitespace-normal py-1.5 text-left"
            >
              {prompt}
            </Button>
          ))}
        </CardContent>
      </Card>

      {/* Conversation Thread */}
      <Card>
        <CardHeader>
          <CardTitle>Conversation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {messages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--ww-text-muted)]">
              Ask a question by typing below or clicking &ldquo;Start voice
              input&rdquo; to transcribe speech before sending.
            </div>
          ) : (
            <div className="space-y-4" aria-label="Chat messages">
              {messages.map((msg) => {
                const isSpeakingThis = speakingMessageId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 rounded-xl border p-4 ${
                      msg.role === "user"
                        ? "border-[var(--border)] bg-[var(--ww-bg)]"
                        : "border-[var(--ww-accent)]/30 bg-[var(--ww-surface-elevated)]"
                    }`}
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-accent)]">
                      {msg.role === "user" ? (
                        <User className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Bot className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ww-text-muted)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--ww-text)]">
                            {msg.role === "user" ? (
                              "You"
                            ) : (
                              <TextDecode text="WattWise Assistant" />
                            )}
                          </span>
                          {msg.model ? (
                            <Badge variant="neutral">{msg.model}</Badge>
                          ) : null}
                        </div>

                        {msg.role === "assistant" && synthesisSupported ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={
                              isSpeakingThis
                                ? "Stop speaking response"
                                : "Read response aloud"
                            }
                            onClick={() =>
                              isSpeakingThis
                                ? stopSpeaking()
                                : speakText(msg.id, msg.content)
                            }
                          >
                            {isSpeakingThis ? (
                              <>
                                <Square
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Stop
                              </>
                            ) : (
                              <>
                                <Volume2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Listen
                              </>
                            )}
                          </Button>
                        ) : null}
                      </div>

                      {msg.role === "user" ? (
                        <p className="whitespace-pre-wrap text-sm text-[var(--ww-text)]">
                          {msg.content}
                        </p>
                      ) : (
                        <SafeAnswerText content={msg.content} />
                      )}

                      {msg.referencedPeriods.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] text-[var(--ww-text-muted)]">
                            Referenced periods:
                          </span>
                          {msg.referencedPeriods.map((period) => (
                            <Badge key={period} variant="info">
                              {period}
                            </Badge>
                          ))}
                        </div>
                      ) : null}

                      {msg.caveats.length > 0 ? (
                        <div className="rounded-lg border border-[var(--border)] bg-[var(--ww-bg)]/60 p-2.5 text-xs text-[var(--ww-text-muted)]">
                          <p className="font-medium text-[var(--ww-text)]">
                            Limitations &amp; uncertainty
                          </p>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4">
                            {msg.caveats.map((c, idx) => (
                              <li key={idx}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {sending ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--ww-bg)] p-4 text-sm text-[var(--ww-text-muted)]"
            >
              <Loader2
                className="h-4 w-4 animate-spin text-[var(--ww-accent)]"
                aria-hidden="true"
              />
              <span>Analyzing your verified energy records...</span>
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-[var(--ww-critical)]/40 bg-[var(--ww-critical)]/10 p-4 text-sm text-[var(--ww-text)] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#f87171]"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
              {lastFailedQuestion ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void submitQuestion(lastFailedQuestion)}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* Composer + Voice Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion(question);
            }}
            className="space-y-3 pt-2"
          >
            <VoiceControls
              recognitionSupported={recognitionSupported}
              synthesisSupported={synthesisSupported}
              listeningState={listeningState}
              speaking={speakingMessageId !== null}
              autoSpeak={autoSpeak}
              voiceError={voiceError}
              disabled={sending}
              onToggleListening={handleToggleListening}
              onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
              onStopSpeaking={stopSpeaking}
            />

            <label
              htmlFor="assistant-question-input"
              className="block text-sm font-medium text-[var(--ww-text)]"
            >
              {listeningState === "listening"
                ? "Transcript (editable before sending)"
                : "Ask a question"}
            </label>
            <Textarea
              id="assistant-question-input"
              name="question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submitQuestion(question);
                }
              }}
              disabled={sending}
              maxLength={1000}
              placeholder="Ask about your bills, daily kWh changes, or flagged anomalies..."
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={sending || question.trim().length === 0}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {sending ? "Sending..." : "Ask assistant"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
