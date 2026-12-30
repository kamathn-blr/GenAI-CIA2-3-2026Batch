import type { PatternCategory } from '../../shared/patterns';

export function getCategoryColorClasses(category: PatternCategory | 'None' | string) {
  switch (category) {
    case 'Creational':
      return {
        text: 'text-[#5b3df5] dark:text-[#c4b5fd]',
        dot: 'bg-[#6d4aff] dark:bg-[#8b73ff]',
        border: 'border-[#8b73ff]/30 dark:border-[#8b73ff]/35',
        softBg: 'bg-[#f3f0ff] dark:bg-[#6d4aff]/16',
        bar: 'bg-[#6d4aff] dark:bg-[#8b73ff]',
      };
    case 'Structural':
      return {
        text: 'text-cyan-700 dark:text-cyan-300',
        dot: 'bg-cyan-600 dark:bg-cyan-400',
        border: 'border-cyan-300/75 dark:border-cyan-400/35',
        softBg: 'bg-cyan-50 dark:bg-cyan-500/14',
        bar: 'bg-cyan-600 dark:bg-cyan-400',
      };
    case 'Behavioral':
      return {
        text: 'text-amber-700 dark:text-amber-300',
        dot: 'bg-amber-500 dark:bg-amber-400',
        border: 'border-amber-300/75 dark:border-amber-400/35',
        softBg: 'bg-amber-50 dark:bg-amber-500/14',
        bar: 'bg-amber-500 dark:bg-amber-400',
      };
    default:
      return {
        text: 'text-[#565872] dark:text-[#9c9eb8]',
        dot: 'bg-[#8c90ad]',
        border: 'border-black/10 dark:border-white/12',
        softBg: 'bg-[#f0eff8] dark:bg-white/[0.05]',
        bar: 'bg-[#8c90ad]',
      };
  }
}

export function CategoryLabel({ category }: { category: PatternCategory | 'None' | string }) {
  const styles = getCategoryColorClasses(category);
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${styles.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
      <span>{category}</span>
    </span>
  );
}
