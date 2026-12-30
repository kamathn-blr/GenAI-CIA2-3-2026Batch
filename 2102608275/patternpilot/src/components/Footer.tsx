import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface FooterProps {
  onNavigate: (path: string) => void;
}

const FOOTER_GROUPS = [
  {
    heading: 'Workbench',
    links: [
      { label: 'Identify pattern', path: '/app' },
      { label: 'Recommend by problem', path: '/app?tab=recommend' },
      { label: 'Spot anti-patterns', path: '/app?tab=antipatterns' },
      { label: 'Refactor blueprint', path: '/app?tab=refactor' },
    ],
  },
  {
    heading: 'Catalog',
    links: [
      { label: 'All 23 patterns', path: '/patterns' },
      { label: 'Compare hub', path: '/patterns?view=compare' },
      { label: 'Creational', path: '/patterns?category=Creational' },
      { label: 'Behavioral', path: '/patterns?category=Behavioral' },
    ],
  },
  {
    heading: 'Developers',
    links: [
      { label: 'REST API docs', path: '/docs' },
      { label: 'OpenAPI JSON', path: '/api/v1/openapi.json', external: true },
      { label: 'Sign in', path: '/login' },
    ],
  },
];

export function Footer({ onNavigate }: FooterProps) {
  const { theme, toggleTheme } = useTheme();

  const go = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  const setThemeMode = (target: 'light' | 'dark') => {
    if (theme !== target) toggleTheme();
  };

  return (
    <footer className="border-t hairline-rule bg-[var(--surface-canvas)] dark:bg-[#010314]">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-6">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand column */}
          <div className="lg:col-span-5">
            <a
              href="/"
              onClick={(e) => go(e, '/')}
              className="inline-flex items-center gap-2.5 text-[16px] font-semibold tracking-[-0.025em] text-[#0c0e1f] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:text-white"
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0c0e1f] text-white dark:bg-white dark:text-[#010314]"
                aria-hidden="true"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="square"
                >
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                  <path d="M14 17.5h7" />
                  <path d="M17.5 14v7" />
                </svg>
              </span>
              <span>PatternPilot</span>
            </a>

            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-[#565872] dark:text-[#7f82a0]">
              Design pattern analysis, comparison guides, and code blueprints across Python, Java, JavaScript, and C++.
            </p>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.heading}>
                <p className="text-[12px] font-medium tracking-tight text-[#0c0e1f] dark:text-[#e2e3f4]">
                  {group.heading}
                </p>
                <ul className="mt-3.5 space-y-2.5 text-[13px] text-[#565872] dark:text-[#7f82a0]">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      {link.external ? (
                        <a
                          href={link.path}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="transition-colors hover:text-[#0c0e1f] dark:hover:text-white"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <a
                          href={link.path}
                          onClick={(e) => go(e, link.path)}
                          className="transition-colors hover:text-[#0c0e1f] dark:hover:text-white"
                        >
                          {link.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 flex flex-col gap-4 border-t hairline-rule pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-[#565872] dark:text-[#6f7292]">
            PatternPilot · 23 GoF patterns · Built for learners and engineers
          </p>

          <div
            role="group"
            aria-label="Theme mode"
            className="inline-flex w-fit items-center rounded-full border hairline-rule bg-[var(--surface-subtle)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setThemeMode('light')}
              aria-label="Light mode"
              aria-pressed={theme === 'light'}
              className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-[#0c0e1f] shadow-xs'
                  : 'text-[#565872] hover:text-[#0c0e1f] dark:text-[#7f82a0] dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setThemeMode('dark')}
              aria-label="Dark mode"
              aria-pressed={theme === 'dark'}
              className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#1a1f45] text-white shadow-xs'
                  : 'text-[#565872] hover:text-[#0c0e1f] dark:text-[#7f82a0] dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
