import { useRef, useState } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { PREMIUM_EASE } from './MotionPrimitives';

interface HeroBlueprintStageProps {
  imageY: MotionValue<number>;
  imageScale: MotionValue<number>;
}

/**
 * Architectural hero plate with restrained mouse-reactive tilt,
 * razor-thin cobalt border trace, hairline registration marks,
 * and monochrome caption strip.
 */
export function HeroBlueprintStage({ imageY, imageScale }: HeroBlueprintStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  const normX = useMotionValue(0);
  const normY = useMotionValue(0);
  const pxX = useMotionValue(280);
  const pxY = useMotionValue(175);

  const springCfg = { stiffness: 180, damping: 24, mass: 0.6 };
  const smoothX = useSpring(normX, springCfg);
  const smoothY = useSpring(normY, springCfg);
  const smoothPxX = useSpring(pxX, { stiffness: 220, damping: 28 });
  const smoothPxY = useSpring(pxY, { stiffness: 220, damping: 28 });

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-4.5, 4.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [4, -4]);
  const artShiftX = useTransform(smoothX, [-0.5, 0.5], [-5, 5]);
  const artShiftY = useTransform(smoothY, [-0.5, 0.5], [-4, 4]);

  const surfaceGlare = useMotionTemplate`radial-gradient(320px circle at ${smoothPxX}px ${smoothPxY}px, rgba(59, 130, 246, 0.14), transparent 70%)`;
  const borderTrace = useMotionTemplate`radial-gradient(260px circle at ${smoothPxX}px ${smoothPxY}px, rgba(59, 130, 246, 0.72), rgba(255, 255, 255, 0.25) 42%, transparent 75%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    normX.set(x / rect.width - 0.5);
    normY.set(y / rect.height - 0.5);
    pxX.set(x);
    pxY.set(y);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.68, delay: 0.12, ease: PREMIUM_EASE }}
      className="relative lg:col-span-6 [perspective:1200px]"
    >
      <motion.div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => {
          setHovered(false);
          normX.set(0);
          normY.set(0);
        }}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className="group relative rounded-xl p-px shadow-[0_24px_64px_-24px_rgba(0,0,0,0.16)] will-change-transform dark:shadow-[0_24px_64px_-24px_rgba(0,0,0,0.8)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-xl border hairline-rule"
        />

        <motion.div
          aria-hidden="true"
          animate={{ opacity: hovered ? 1 : 0 }}
          transition={{ duration: 0.22 }}
          style={{ background: borderTrace }}
          className="pointer-events-none absolute inset-0 rounded-xl"
        />

        <div className="relative overflow-hidden rounded-[11px] bg-[var(--surface-elevated)]">
          <div className="relative overflow-hidden bg-neutral-100 dark:bg-black">
            <motion.div style={{ x: artShiftX, y: artShiftY }} className="will-change-transform">
              <motion.img
                style={{ y: imageY, scale: imageScale }}
                src="/src/assets/images/hero_pattern_blueprint_1797783681922.jpg"
                alt="Isometric illustration of interlocking geometric blocks representing reusable software design patterns"
                referrerPolicy="no-referrer"
                className="aspect-[16/10] w-full scale-[1.05] object-cover transition-[filter] duration-500 will-change-transform dark:brightness-[0.82] dark:contrast-[1.12] dark:saturate-[0.75]"
              />
            </motion.div>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 dark:opacity-100"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 48%, transparent 50%, rgba(0, 0, 0, 0.42) 100%)',
              }}
            />

            <motion.div
              aria-hidden="true"
              animate={{ opacity: hovered ? 1 : 0 }}
              transition={{ duration: 0.25 }}
              style={{ background: surfaceGlare }}
              className="pointer-events-none absolute inset-0 mix-blend-multiply dark:mix-blend-screen"
            />

            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-3 h-3 w-3 border-l border-t border-neutral-500/40 transition-colors duration-200 group-hover:border-blue-500"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-3 h-3 w-3 border-r border-t border-neutral-500/40 transition-colors duration-200 group-hover:border-blue-500"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-3 h-3 w-3 border-b border-l border-neutral-500/40 transition-colors duration-200 group-hover:border-blue-500"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 right-3 h-3 w-3 border-b border-r border-neutral-500/40 transition-colors duration-200 group-hover:border-blue-500"
            />
          </div>

          <div className="relative flex items-center justify-between border-t hairline-rule bg-[var(--surface-elevated)] px-5 py-3 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="font-mono tabular-nums text-neutral-900 dark:text-neutral-200">
              23 GoF patterns
            </span>
            <span className="font-mono">Python · Java · JS · C++</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
