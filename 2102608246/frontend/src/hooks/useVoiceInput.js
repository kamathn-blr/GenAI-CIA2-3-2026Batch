import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Lightweight Web Speech API hook for hands-free voice input.
 * Gracefully reports `supported: false` on browsers without SpeechRecognition.
 */
export function useVoiceInput({ onResult, lang = 'en-IN' } = {}) {
  const recognitionRef = useRef(null);
  const onResultRef = useRef(onResult);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const supported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    setListening(false);
  }, []);

  const toggle = useCallback(() => {
    if (!supported) return;
    if (listening) {
      stop();
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) onResultRef.current?.(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  }, [supported, listening, lang, stop]);

  useEffect(() => () => stop(), [stop]);

  return { supported, listening, toggle, stop };
}
