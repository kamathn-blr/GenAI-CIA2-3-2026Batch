import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, FileText } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { PREMIUM_EASE } from './MotionPrimitives';

interface CopyMarkdownButtonProps {
  getMarkdown: () => string;
  label?: string;
}

export function CopyMarkdownButton({
  getMarkdown,
  label = 'Copy Markdown',
}: CopyMarkdownButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getMarkdown());
      setCopied(true);
      showToast('Markdown study note copied!');
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      showToast('Could not copy Markdown automatically.', 'error');
    }
  };

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      onClick={() => void handleCopy()}
      aria-label={copied ? 'Copied Markdown note' : label}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] ${
        copied
          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/80 dark:bg-emerald-950/50 dark:text-emerald-300'
          : 'hairline-rule bg-[var(--surface-subtle)] text-neutral-700 hover:border-[#6d4aff]/60 hover:text-[#5b3df5] dark:text-neutral-300 dark:hover:border-[#6d4aff]/55 dark:hover:text-[#dcd5ff]'
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="copied"
            initial={{ opacity: 0, y: 3, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.94 }}
            transition={{ duration: 0.16, ease: PREMIUM_EASE }}
            className="inline-flex items-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copied note</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 3, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.94 }}
            transition={{ duration: 0.16, ease: PREMIUM_EASE }}
            className="inline-flex items-center gap-1.5"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
