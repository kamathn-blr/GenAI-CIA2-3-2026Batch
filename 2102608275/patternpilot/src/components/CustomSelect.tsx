import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { PREMIUM_EASE } from './MotionPrimitives';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  meta?: string;
}

interface CustomSelectProps<T extends string = string> {
  id?: string;
  value: T | '';
  onChange: (value: T) => void;
  options: CustomSelectOption<T>[];
  placeholder?: string;
  ariaLabel?: string;
  leadingIcon?: ReactNode;
  size?: 'sm' | 'md';
  align?: 'left' | 'right' | 'responsive';
  className?: string;
  menuClassName?: string;
}

export function CustomSelect<T extends string = string>({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  leadingIcon,
  size = 'md',
  align = 'right',
  className = '',
  menuClassName = '',
}: CustomSelectProps<T>) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!open) return;

    const currentIdx = optionsRef.current.findIndex((opt) => opt.value === valueRef.current);
    setActiveIndex(currentIdx >= 0 ? currentIdx : 0);

    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && containerRef.current && !containerRef.current.contains(next)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    const containerEl = containerRef.current;
    containerEl?.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      containerEl?.removeEventListener('focusout', onFocusOut);
    };
  }, [open]);

  const handleSelect = (nextValue: T) => {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setActiveIndex((prev) => {
        if (options.length === 0) return -1;
        if (e.key === 'ArrowDown') return (prev + 1) % options.length;
        return (prev - 1 + options.length) % options.length;
      });
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (open && activeIndex >= 0 && options[activeIndex]) {
        e.preventDefault();
        handleSelect(options[activeIndex].value);
      }
    }
  };

  const sizeClasses =
    size === 'sm'
      ? 'h-9 rounded-lg px-3 gap-2 text-[13px]'
      : 'h-10 rounded-xl pl-3.5 pr-3 gap-2.5 text-sm';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`group inline-flex w-full items-center justify-between border font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]/40 ${sizeClasses} ${
          open
            ? 'border-[#6d4aff]/55 bg-[var(--surface-elevated)] text-neutral-900 shadow-sm dark:border-[#9e8aff]/55 dark:bg-[#0e1230] dark:text-white'
            : 'border-neutral-200/95 bg-[var(--surface-elevated)] text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50/80 dark:border-white/10 dark:bg-[#06081a] dark:text-neutral-100 dark:hover:border-white/20 dark:hover:bg-[#111536]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {leadingIcon && (
            <span className="shrink-0 text-neutral-400 transition-colors group-hover:text-[#5b3df5] dark:text-neutral-500 dark:group-hover:text-[#b4a6ff]">
              {leadingIcon}
            </span>
          )}
          <span
            className={`truncate ${
              selectedOption
                ? 'text-neutral-900 dark:text-neutral-100'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform duration-200 ease-out group-hover:text-neutral-700 dark:text-neutral-500 dark:group-hover:text-neutral-200 ${
            open ? 'rotate-180 text-[#5b3df5] dark:text-[#a796ff]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listboxId}
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: PREMIUM_EASE }}
            className={`absolute top-[calc(100%+8px)] z-50 min-w-full max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-xl border border-neutral-200/90 bg-white/95 p-1.5 backdrop-blur-xl shadow-[0_18px_40px_-14px_rgba(14,16,21,0.18)] dark:border-white/10 dark:bg-[#080a1f]/95 dark:shadow-[0_24px_56px_-12px_rgba(0,0,0,0.75)] ${
              align === 'left'
                ? 'left-0'
                : align === 'responsive'
                  ? 'left-0 sm:left-auto sm:right-0'
                  : 'right-0'
            } ${menuClassName}`}
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;
              const isHighlighted = index === activeIndex;
              return (
                <li key={option.value} role="none">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelect(option.value)}
                    className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-100 cursor-pointer ${
                      isSelected
                        ? 'bg-[#f2efff] text-[#1d1450] dark:bg-[#8b73ff]/16 dark:text-white'
                        : isHighlighted
                          ? 'bg-neutral-100/85 text-neutral-900 dark:bg-white/[0.06] dark:text-white'
                          : 'text-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-[13px] font-medium leading-snug">
                          {option.label}
                        </span>
                        {option.meta && (
                          <span className="shrink-0 font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
                            {option.meta}
                          </span>
                        )}
                      </div>
                      {option.description && (
                        <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {option.description}
                        </p>
                      )}
                    </div>

                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                      {isSelected && (
                        <Check
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-[#5b3df5] dark:text-[#a796ff]"
                        />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
