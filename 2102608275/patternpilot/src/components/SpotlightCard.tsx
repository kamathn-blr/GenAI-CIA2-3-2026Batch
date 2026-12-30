import React, { useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  tilt?: boolean;
  glowColor?: string;
}

/**
 * Interactive cursor-tracking specular spotlight card with optional micro-3D spring tilt.
 * Animates via MotionValues so pointer movement triggers zero React re-renders.
 */
export function SpotlightCard({
  children,
  className = '',
  tilt = false,
  glowColor = 'rgba(158, 138, 255, 0.16)',
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(-400);
  const mouseY = useMotionValue(-400);
  const opacity = useMotionValue(0);

  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);
  const rotateX = useSpring(rotateXRaw, { stiffness: 220, damping: 26, mass: 0.5 });
  const rotateY = useSpring(rotateYRaw, { stiffness: 220, damping: 26, mass: 0.5 });
  const smoothOpacity = useSpring(opacity, { stiffness: 260, damping: 32 });

  const surfaceGlow = useMotionTemplate`radial-gradient(420px circle at ${mouseX}px ${mouseY}px, ${glowColor}, transparent 68%)`;
  const borderGlow = useMotionTemplate`radial-gradient(280px circle at ${mouseX}px ${mouseY}px, rgba(220, 213, 255, 0.42), transparent 70%)`;

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    mouseX.set(x);
    mouseY.set(y);
    opacity.set(1);

    if (tilt && rect.width > 0 && rect.height > 0) {
      const nx = x / rect.width - 0.5;
      const ny = y / rect.height - 0.5;
      rotateYRaw.set(nx * 4.2);
      rotateXRaw.set(-ny * 3.6);
    }
  };

  const handleLeave = () => {
    opacity.set(0);
    rotateXRaw.set(0);
    rotateYRaw.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={
        tilt
          ? {
              transformPerspective: 1100,
              rotateX,
              rotateY,
            }
          : undefined
      }
      className={`group relative overflow-hidden ${className}`}
    >
      {/* Dynamic inner radial spotlight wash */}
      <motion.div
        aria-hidden="true"
        style={{ background: surfaceGlow, opacity: smoothOpacity }}
        className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit]"
      />
      {/* Dynamic 1px specular border illumination */}
      <motion.div
        aria-hidden="true"
        style={{
          background: borderGlow,
          opacity: smoothOpacity,
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
          padding: '1px',
        }}
        className="pointer-events-none absolute inset-0 z-[2] rounded-[inherit]"
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}
