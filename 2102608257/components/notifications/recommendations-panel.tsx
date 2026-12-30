"use client";

import * as React from "react";
import { Lightbulb } from "lucide-react";
import { HouseholdSurveyCard } from "@/components/notifications/household-survey-card";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EMPTY_HOUSEHOLD_SURVEY,
  generateSurveyRecommendations,
  householdSurveySchema,
  type HouseholdSurveyData,
} from "@/lib/analytics/household-survey";
import type { EnergyRecommendation } from "@/lib/analytics/recommendations";

const SURVEY_STORAGE_PREFIX = "wattwise.household_survey.v1";

function getStorageKey(scope?: string | null): string {
  return scope ? `${SURVEY_STORAGE_PREFIX}.${scope}` : SURVEY_STORAGE_PREFIX;
}

const surveyListeners = new Set<() => void>();
const surveySnapshotCache = new Map<
  string,
  { raw: string | null; parsed: HouseholdSurveyData }
>();

function subscribeSurveyStore(callback: () => void): () => void {
  surveyListeners.add(callback);
  const onStorage = () => callback();
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    surveyListeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function emitSurveyChange() {
  surveyListeners.forEach((listener) => listener());
}

function readStoredSurvey(storageKey: string): HouseholdSurveyData {
  if (typeof window === "undefined") return EMPTY_HOUSEHOLD_SURVEY;
  try {
    const raw = window.localStorage.getItem(storageKey);
    const cached = surveySnapshotCache.get(storageKey);
    if (cached && cached.raw === raw) {
      return cached.parsed;
    }
    if (!raw) {
      surveySnapshotCache.set(storageKey, {
        raw: null,
        parsed: EMPTY_HOUSEHOLD_SURVEY,
      });
      return EMPTY_HOUSEHOLD_SURVEY;
    }
    const parsed = householdSurveySchema.safeParse(JSON.parse(raw));
    const value = parsed.success ? parsed.data : EMPTY_HOUSEHOLD_SURVEY;
    surveySnapshotCache.set(storageKey, { raw, parsed: value });
    return value;
  } catch {
    return EMPTY_HOUSEHOLD_SURVEY;
  }
}

function writeStoredSurvey(storageKey: string, data: HouseholdSurveyData) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(data);
    window.localStorage.setItem(storageKey, raw);
    surveySnapshotCache.set(storageKey, { raw, parsed: data });
    emitSurveyChange();
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function RecommendationsPanel({
  recommendations,
  dailyAvgKwh = null,
  surveyStorageScope = null,
}: {
  recommendations: readonly EnergyRecommendation[];
  dailyAvgKwh?: number | null;
  surveyStorageScope?: string | null;
}) {
  const storageKey = React.useMemo(
    () => getStorageKey(surveyStorageScope),
    [surveyStorageScope],
  );
  const survey = React.useSyncExternalStore(
    subscribeSurveyStore,
    () => readStoredSurvey(storageKey),
    () => EMPTY_HOUSEHOLD_SURVEY,
  );

  const surveyRecommendations = React.useMemo(
    () => generateSurveyRecommendations(survey, dailyAvgKwh),
    [survey, dailyAvgKwh],
  );

  const combinedRecommendations = React.useMemo(
    () => [...surveyRecommendations, ...recommendations],
    [surveyRecommendations, recommendations],
  );

  const handleSaveSurvey = (next: HouseholdSurveyData) => {
    writeStoredSurvey(storageKey, next);
  };

  const handleSkipSurvey = () => {
    const next: HouseholdSurveyData = {
      ...survey,
      skipped: true,
      updatedAt: new Date().toISOString(),
    };
    writeStoredSurvey(storageKey, next);
  };

  const handleClearSurvey = () => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(storageKey);
        surveySnapshotCache.delete(storageKey);
        emitSurveyChange();
      } catch {
        // Ignore storage errors
      }
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb
            className="h-4 w-4 text-[var(--ww-accent-secondary)]"
            aria-hidden="true"
          />
          Recommendations
        </CardTitle>
        <CardDescription>
          Whole-home recommendations grounded in your verified bills, configured
          tariffs, and optional household survey (without appliance-level sensor
          claims).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <HouseholdSurveyCard
          value={survey}
          onSave={handleSaveSurvey}
          onSkip={handleSkipSurvey}
          onClear={handleClearSurvey}
        />

        <div className="space-y-3">
          {combinedRecommendations.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--ww-bg)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--ww-text)]">
                  {rec.title}
                </h3>
                <Badge
                  variant={
                    rec.category === "data_informed"
                      ? "info"
                      : rec.category === "survey_tailored"
                        ? "success"
                        : "neutral"
                  }
                >
                  {rec.category === "data_informed"
                    ? "Data-informed"
                    : rec.category === "survey_tailored"
                      ? "Survey-tailored"
                      : "General guidance"}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ww-text-muted)]">
                {rec.description}
              </p>
              <p className="mt-2 text-[11px] text-[var(--ww-text-muted)]">
                Basis: {rec.basis}
              </p>
              {rec.savingsEstimate ? (
                <p className="mt-1.5 rounded-lg border border-[var(--ww-accent)]/30 bg-[var(--ww-surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--ww-text)]">
                  Estimated savings (if baseline restored): ~
                  {rec.savingsEstimate.estimatedKwhSaved} kWh / 30 days ·{" "}
                  {rec.savingsEstimate.assumptions}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
