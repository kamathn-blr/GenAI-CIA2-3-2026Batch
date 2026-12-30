import React from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';

export const PREMIUM_EASE = [0.22, 1, 0.36, 1] as const;

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-[#5b3df5] dark:bg-[#9b88ff]"
    />
  );
}

interface RevealProps {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  immediate?: boolean;
}

export function Reveal({
  children,
  delay = 0,
  y = 18,
  className = '',
  immediate = false,
}: RevealProps) {
  if (immediate) {
    return (
      <motion.div
        initial={{ opacity: 0, y }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.58, delay, ease: PREMIUM_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.58, delay, ease: PREMIUM_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface MaskedWordProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  inView?: boolean;
}

export function MaskedWord({
  children,
  delay = 0,
  className = '',
  inView = false,
}: MaskedWordProps) {
  const wrapperClass =
    'inline-block overflow-hidden align-bottom pt-[0.08em] -mt-[0.08em] pb-[0.22em] -mb-[0.22em] pr-[0.04em] -mr-[0.04em]';

  if (inView) {
    return (
      <span className={wrapperClass}>
        <motion.span
          initial={{ y: '106%', opacity: 0 }}
          whileInView={{ y: '0%', opacity: 1 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.65, delay, ease: PREMIUM_EASE }}
          className={`inline-block pb-[0.14em] -mb-[0.14em] ${className}`}
        >
          {children}
        </motion.span>
      </span>
    );
  }

  return (
    <span className={wrapperClass}>
      <motion.span
        initial={{ y: '106%', opacity: 0 }}
        animate={{ y: '0%', opacity: 1 }}
        transition={{ duration: 0.65, delay, ease: PREMIUM_EASE }}
        className={`inline-block pb-[0.14em] -mb-[0.14em] ${className}`}
      >
        {children}
      </motion.span>
    </span>
  );
}

interface AnimatedHeadingProps {
  text: string;
  className?: string;
  as?: 'h1' | 'h2';
  delay?: number;
}

export function AnimatedHeading({
  text,
  className = '',
  as = 'h1',
  delay = 0,
}: AnimatedHeadingProps) {
  const words = text.split(' ');
  const content = words.map((word, index) => (
    <React.Fragment key={`${word}-${index}`}>
      <MaskedWord delay={delay + index * 0.05} inView={as === 'h2'}>
        {word}
      </MaskedWord>
      {index < words.length - 1 ? ' ' : null}
    </React.Fragment>
  ));

  if (as === 'h2') {
    return <h2 className={className}>{content}</h2>;
  }

  return <h1 className={className}>{content}</h1>;
}
