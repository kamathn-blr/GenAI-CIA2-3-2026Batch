import * as React from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";

export interface ChartPanelProps {
  title: string;
  unitLabel: string;
  rangeLabel?: string;
  summary: string;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRetry?: () => void;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Accessible chart container enforcing visible unit/range metadata and a textual summary.
 */
export function ChartPanel({
  title,
  unitLabel,
  rangeLabel,
  summary,
  loading = false,
  error = null,
  empty = false,
  emptyTitle = "No verified data in this range",
  emptyDescription = "Add and verify electricity bills to display chart trends.",
  onRetry,
  actions,
  children,
  className,
}: ChartPanelProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{title}</CardTitle>
            <Badge variant="info">{unitLabel}</Badge>
            {rangeLabel ? <Badge variant="neutral">{rangeLabel}</Badge> : null}
          </div>
          <CardDescription>{summary}</CardDescription>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </CardHeader>
      <CardContent>
        {loading ? (
          <LoadingState label={`Loading ${title.toLowerCase()}...`} rows={4} />
        ) : error ? (
          <ErrorState description={error} onRetry={onRetry} />
        ) : empty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          <figure className="space-y-2">
            <div className="min-h-56 w-full">{children}</div>
            <figcaption className="sr-only">{summary}</figcaption>
          </figure>
        )}
      </CardContent>
    </Card>
  );
}
