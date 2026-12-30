import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RecommendationsPanel } from "@/components/notifications/recommendations-panel";
import {
  EMPTY_HOUSEHOLD_SURVEY,
  generateSurveyRecommendations,
} from "@/lib/analytics/household-survey";
import type { EnergyRecommendation } from "@/lib/analytics/recommendations";

const BASE_RECOMMENDATIONS: EnergyRecommendation[] = [
  {
    id: "rec-general-1",
    category: "general",
    title: "Add at least 3 verified bills to strengthen baselines",
    description: "More verified bills improve trend comparisons.",
    basis: "Currently 1 verified bill recorded.",
    savingsEstimate: null,
  },
];

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("Optional Household & Appliance Energy Survey", () => {
  it("generates tailored recommendations only when survey answers exist", () => {
    expect(generateSurveyRecommendations(EMPTY_HOUSEHOLD_SURVEY, 14)).toEqual(
      [],
    );

    const recs = generateSurveyRecommendations(
      {
        householdSize: "3-4",
        homeType: "apartment",
        appliances: ["ac", "water_heater"],
        peakUsageWindow: "evening",
        skipped: false,
      },
      14,
    );

    expect(recs.length).toBe(4);
    expect(recs.every((r) => r.category === "survey_tailored")).toBe(true);
    expect(recs[0]?.description).toContain("4 kWh/person/day");
    expect(recs.some((r) => r.id === "rec-survey-appliance-ac")).toBe(true);
    expect(recs.some((r) => r.id === "rec-survey-appliance-water_heater")).toBe(
      true,
    );
  });

  it("is non-mandatory (can be skipped) and updates RecommendationsPanel live when completed", () => {
    render(
      <RecommendationsPanel
        recommendations={BASE_RECOMMENDATIONS}
        dailyAvgKwh={14}
        surveyStorageScope="user-test-1"
      />,
    );

    expect(screen.getByText("Optional")).toBeInTheDocument();
    expect(
      screen.getByText("Add at least 3 verified bills to strengthen baselines"),
    ).toBeInTheDocument();

    // User can skip the survey without blocking recommendations
    fireEvent.click(screen.getByRole("button", { name: /^Skip$/i }));
    expect(
      screen.getByText(/Optional household survey skipped/i),
    ).toBeInTheDocument();

    // User can still reopen it later and fill out household size + appliances
    fireEvent.click(
      screen.getByRole("button", { name: /Personalize advice/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /3–4 people/i }));
    fireEvent.click(screen.getByRole("button", { name: /Air Conditioner/i }));
    fireEvent.click(
      screen.getByRole("button", { name: /Water Heater \/ Geyser/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Save & update advice/i }),
    );

    expect(screen.getByText("Tailored active")).toBeInTheDocument();
    expect(
      screen.getByText("Optimize cooling setpoints & fan circulation"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Put your water heater on a timer & 50–55°C cap"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Survey-tailored").length).toBeGreaterThanOrEqual(
      3,
    );

    // Clearing answers removes survey-tailored items
    fireEvent.click(screen.getByRole("button", { name: /Edit survey/i }));
    fireEvent.click(screen.getByRole("button", { name: /Clear answers/i }));
    expect(
      screen.queryByText("Optimize cooling setpoints & fan circulation"),
    ).not.toBeInTheDocument();
  });
});
