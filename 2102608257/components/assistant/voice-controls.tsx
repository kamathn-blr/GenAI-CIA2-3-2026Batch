"use client";

import * as React from "react";
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type VoiceListeningState =
  | "idle"
  | "listening"
  | "processing"
  | "error";

export interface VoiceControlsProps {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  listeningState: VoiceListeningState;
  speaking: boolean;
  autoSpeak: boolean;
  voiceError: string | null;
  disabled?: boolean;
  onToggleListening: () => void;
  onToggleAutoSpeak: () => void;
  onStopSpeaking: () => void;
}

/**
 * Accessible voice input & playback controls with explicit state feedback
 * and graceful fallback when browser APIs are unsupported or denied.
 */
export function VoiceControls({
  recognitionSupported,
  synthesisSupported,
  listeningState,
  speaking,
  autoSpeak,
  voiceError,
  disabled = false,
  onToggleListening,
  onToggleAutoSpeak,
  onStopSpeaking,
}: VoiceControlsProps) {
  const isListening = listeningState === "listening";
  const isProcessing = listeningState === "processing";

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {recognitionSupported ? (
          <Button
            type="button"
            variant={isListening ? "destructive" : "outline"}
            size="sm"
            disabled={disabled || isProcessing}
            aria-pressed={isListening}
            onClick={onToggleListening}
          >
            {isListening ? (
              <>
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop listening
              </>
            ) : isProcessing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Processing speech...
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                Start voice input
              </>
            )}
          </Button>
        ) : (
          <Badge variant="neutral">
            <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voice input unsupported in this browser — text chat ready</span>
          </Badge>
        )}

        {synthesisSupported ? (
          <>
            <Button
              type="button"
              variant={autoSpeak ? "secondary" : "outline"}
              size="sm"
              aria-pressed={autoSpeak}
              onClick={onToggleAutoSpeak}
            >
              {autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {autoSpeak ? "Spoken replies: On" : "Spoken replies: Off"}
            </Button>

            {speaking ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onStopSpeaking}
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop speaking
              </Button>
            ) : null}
          </>
        ) : null}

        {isListening ? (
          <Badge variant="info" role="status">
            Listening — speak now, edit transcript before sending
          </Badge>
        ) : null}

        {speaking ? (
          <Badge variant="info" role="status">
            Speaking response aloud...
          </Badge>
        ) : null}
      </div>

      {voiceError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 px-3 py-2 text-xs text-[var(--ww-text)]"
        >
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fbbf24]"
            aria-hidden="true"
          />
          <span>{voiceError}</span>
        </div>
      ) : null}
    </div>
  );
}
