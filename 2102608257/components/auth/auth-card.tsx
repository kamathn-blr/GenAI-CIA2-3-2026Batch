import Link from "next/link";
import { AlertCircle, Zap } from "lucide-react";

export interface AuthCardProps {
  title: string;
  description: string;
  configured: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthCard({
  title,
  description,
  configured,
  children,
  footer,
}: AuthCardProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--background)] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link
            href="/"
            className="mb-4 flex items-center gap-2.5 rounded-lg px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-accent)]">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-[var(--ww-text)]">
              WattWise
            </span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ww-text)]">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ww-text-muted)]">
            {description}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-6 shadow-sm">
          {!configured ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-lg border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 p-3.5 text-xs text-[var(--ww-text)]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ww-warning)]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-medium">
                  Authentication configuration required
                </p>
                <p className="text-[var(--ww-text-muted)]">
                  Set{" "}
                  <code className="text-[var(--ww-text)]">
                    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
                  </code>
                  ,{" "}
                  <code className="text-[var(--ww-text)]">CLERK_SECRET_KEY</code>
                  ,{" "}
                  <code className="text-[var(--ww-text)]">
                    NEXT_PUBLIC_SUPABASE_URL
                  </code>
                  , and{" "}
                  <code className="text-[var(--ww-text)]">
                    NEXT_PUBLIC_SUPABASE_ANON_KEY
                  </code>{" "}
                  in <code className="text-[var(--ww-text)]">.env.local</code>{" "}
                  (and Vercel Environment Variables for production) to enable
                  authentication.
                </p>
              </div>
            </div>
          ) : null}

          {children}
        </div>

        {footer ? (
          <div className="text-center text-sm text-[var(--ww-text-muted)]">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
