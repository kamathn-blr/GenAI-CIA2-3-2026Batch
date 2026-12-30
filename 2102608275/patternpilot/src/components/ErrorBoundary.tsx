import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PatternPilot ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--surface-canvas)] px-5 text-center text-[var(--ink-primary)]">
          <div className="max-w-md rounded-2xl border hairline-rule bg-[var(--surface-elevated)] p-8 shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-semibold tracking-[-0.025em] text-[#0c0e1f] dark:text-white">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#565872] dark:text-[#9c9eb8]">
              An unexpected error interrupted this screen. Refreshing usually fixes it.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0c0e1f] px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:bg-white dark:text-[#06081a]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload page</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
