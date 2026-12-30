import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface HelpTooltipProps {
  label: string;
  explanation: string;
}

export function HelpTooltip({ label, explanation }: HelpTooltipProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [align, setAlign] = useState<'center' | 'left' | 'right'>('center');
  const open = hovered || focused || pinned;
  const id = useId();
  const wrapperRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;

    const updateAlign = () => {
      const el = wrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const tooltipHalfWidth = 128; // w-60 (240px) + small viewport gutter
      if (rect.left + rect.width / 2 < tooltipHalfWidth) {
        setAlign('left');
      } else if (window.innerWidth - (rect.left + rect.width / 2) < tooltipHalfWidth) {
        setAlign('right');
      } else {
        setAlign('center');
      }
    };

    updateAlign();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    };
    window.addEventListener('resize', updateAlign);
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('resize', updateAlign);
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const positionClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        aria-label={`What does ${label} mean?`}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setPinned((prev) => !prev)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-neutral-400 transition-colors hover:text-[#5b3df5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:text-neutral-500 dark:hover:text-[#c8bcff]"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            id={id}
            role="tooltip"
            initial={{ opacity: 0, y: 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute bottom-full z-40 mb-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 text-left text-xs font-normal leading-relaxed text-[#565872] shadow-xl backdrop-blur-xl dark:border-white/[0.12] dark:bg-[#0c102d]/95 dark:text-[#b4b6cc] ${positionClass}`}
          >
            <strong className="mb-0.5 block font-semibold text-[#0c0e1f] dark:text-white">
              {label}
            </strong>
            {explanation}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
