"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Home,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  APPLIANCE_OPTIONS,
  EMPTY_HOUSEHOLD_SURVEY,
  HOME_TYPE_OPTIONS,
  HOUSEHOLD_SIZE_OPTIONS,
  PEAK_WINDOW_OPTIONS,
  hasSurveyAnswers,
  type ApplianceId,
  type HouseholdSurveyData,
} from "@/lib/analytics/household-survey";
import { cn } from "@/lib/utils";

export interface HouseholdSurveyCardProps {
  value: HouseholdSurveyData;
  onSave: (next: HouseholdSurveyData) => void;
  onSkip: () => void;
  onClear: () => void;
}

export function HouseholdSurveyCard({
  value,
  onSave,
  onSkip,
  onClear,
}: HouseholdSurveyCardProps) {
  const answered = hasSurveyAnswers(value);
  const [expanded, setExpanded] = React.useState(false);
  const [draft, setDraft] = React.useState<HouseholdSurveyData>(value);
  const [prevValue, setPrevValue] = React.useState<HouseholdSurveyData>(value);

  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value);
  }

  const toggleAppliance = (id: ApplianceId) => {
    setDraft((prev) => {
      const exists = prev.appliances.includes(id);
      return {
        ...prev,
        appliances: exists
          ? prev.appliances.filter((item) => item !== id)
          : [...prev.appliances, id],
      };
    });
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    onSave({
      ...draft,
      skipped: false,
      updatedAt: new Date().toISOString(),
    });
    setExpanded(false);
  };

  if (value.skipped && !expanded) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--ww-surface-elevated)]/50 px-4 py-3 text-xs">
        <span className="text-[var(--ww-text-muted)]">
          Optional household survey skipped — showing general &amp; bill-based advice.
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setExpanded(true)}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Personalize advice
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--ww-surface-elevated)]/65 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ww-text)]">
              <Sparkles
                className="h-4 w-4 text-[var(--ww-accent)]"
                aria-hidden="true"
              />
              Personalize energy advice
            </span>
            <Badge variant="neutral">Optional</Badge>
            {answered ? (
              <Badge variant="success">Tailored active</Badge>
            ) : null}
          </div>
          <p className="text-xs text-[var(--ww-text-muted)]">
            {answered
              ? `Using your household profile (${
                  value.householdSize ? `${value.householdSize} residents` : "occupancy optional"
                }${
                  value.appliances.length > 0
                    ? ` · ${value.appliances.length} ${
                        value.appliances.length === 1 ? "appliance" : "appliances"
                      }`
                    : ""
                }).`
              : "Answer a few quick questions about how many people live at home and which appliances you use — skip anytime."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!answered && !expanded ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onSkip}
            >
              Skip
            </Button>
          ) : null}
          <Button
            type="button"
            variant={expanded ? "outline" : "secondary"}
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
          >
            <span>
              {expanded
                ? "Close"
                : answered
                  ? "Edit survey"
                  : "Take 30s survey"}
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {expanded ? (
        <form
          onSubmit={handleSave}
          className="ww-drawer-enter mt-4 space-y-4 border-t border-[var(--border)] pt-4"
        >
          {/* Question 1: Household size */}
          <fieldset className="space-y-2">
            <legend className="flex items-center gap-1.5 text-xs font-medium text-[var(--ww-text)]">
              <Users className="h-3.5 w-3.5 text-[var(--ww-accent)]" aria-hidden="true" />
              How many people live in your home?
            </legend>
            <div className="flex flex-wrap gap-2">
              {HOUSEHOLD_SIZE_OPTIONS.map((opt) => {
                const selected = draft.householdSize === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        householdSize: selected ? null : opt.value,
                      }))
                    }
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      selected
                        ? "border-[var(--ww-accent)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Question 2: Home type */}
          <fieldset className="space-y-2">
            <legend className="flex items-center gap-1.5 text-xs font-medium text-[var(--ww-text)]">
              <Home className="h-3.5 w-3.5 text-[var(--ww-accent)]" aria-hidden="true" />
              Home type (optional)
            </legend>
            <div className="flex flex-wrap gap-2">
              {HOME_TYPE_OPTIONS.map((opt) => {
                const selected = draft.homeType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        homeType: selected ? null : opt.value,
                      }))
                    }
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      selected
                        ? "border-[var(--ww-accent)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Question 3: Appliances used */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-[var(--ww-text)]">
              Which appliances do you use regularly? (Select any)
            </legend>
            <div className="flex flex-wrap gap-2">
              {APPLIANCE_OPTIONS.map((app) => {
                const selected = draft.appliances.includes(app.id);
                return (
                  <button
                    key={app.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleAppliance(app.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      selected
                        ? "border-[var(--ww-accent)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)]",
                    )}
                  >
                    {selected ? (
                      <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : null}
                    <span>{app.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Question 4: Peak usage window */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-[var(--ww-text)]">
              When is electricity usage highest? (optional)
            </legend>
            <div className="flex flex-wrap gap-2">
              {PEAK_WINDOW_OPTIONS.map((opt) => {
                const selected = draft.peakUsageWindow === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        peakUsageWindow: selected ? null : opt.value,
                      }))
                    }
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      selected
                        ? "border-[var(--ww-accent)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm">
                Save &amp; update advice
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onSkip();
                  setExpanded(false);
                }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Skip for now
              </Button>
            </div>
            {answered || hasSurveyAnswers(draft) ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraft(EMPTY_HOUSEHOLD_SURVEY);
                  onClear();
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Clear answers
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
