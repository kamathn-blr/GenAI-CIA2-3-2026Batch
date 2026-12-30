import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  MinusCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type SeverityLevel = "low" | "medium" | "high";

const SEVERITY_CONFIG: Record<
  SeverityLevel,
  {
    label: string;
    variant: "info" | "warning" | "critical";
    icon: React.ReactNode;
  }
> = {
  low: {
    label: "Low severity",
    variant: "info",
    icon: <Info className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  medium: {
    label: "Medium severity",
    variant: "warning",
    icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  high: {
    label: "High severity",
    variant: "critical",
    icon: <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />,
  },
};

/**
 * Displays severity with both an icon and explicit text label alongside color.
 */
export function SeverityBadge({ severity }: { severity: SeverityLevel }) {
  const cfg = SEVERITY_CONFIG[severity];
  return (
    <Badge variant={cfg.variant}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </Badge>
  );
}

export type StatusKind =
  | "verified"
  | "needs_review"
  | "open"
  | "acknowledged"
  | "dismissed";

const STATUS_CONFIG: Record<
  StatusKind,
  {
    label: string;
    variant: "success" | "warning" | "info" | "neutral";
    icon: React.ReactNode;
  }
> = {
  verified: {
    label: "Verified",
    variant: "success",
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  needs_review: {
    label: "Needs review",
    variant: "warning",
    icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  open: {
    label: "Open",
    variant: "warning",
    icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  acknowledged: {
    label: "Acknowledged",
    variant: "info",
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  dismissed: {
    label: "Dismissed",
    variant: "neutral",
    icon: <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />,
  },
};

export function StatusBadge({ status }: { status: StatusKind }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <Badge variant={cfg.variant}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </Badge>
  );
}
