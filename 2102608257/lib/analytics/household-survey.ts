import { z } from "zod";
import type { EnergyRecommendation } from "@/lib/analytics/recommendations";
import { roundDecimal } from "@/lib/billing/money";

export const HOUSEHOLD_SIZES = ["1", "2", "3-4", "5+"] as const;
export type HouseholdSize = (typeof HOUSEHOLD_SIZES)[number];

export const HOME_TYPES = [
  "apartment",
  "independent_house",
  "shared_flat",
  "office_studio",
] as const;
export type HomeType = (typeof HOME_TYPES)[number];

export const APPLIANCE_IDS = [
  "ac",
  "water_heater",
  "refrigerator",
  "washing_machine",
  "ev_charger",
  "desktop_workstation",
  "electric_cooking",
  "water_pump",
] as const;
export type ApplianceId = (typeof APPLIANCE_IDS)[number];

export const PEAK_WINDOWS = [
  "morning",
  "afternoon",
  "evening",
  "all_day",
] as const;
export type PeakUsageWindow = (typeof PEAK_WINDOWS)[number];

export const householdSurveySchema = z.object({
  householdSize: z.enum(HOUSEHOLD_SIZES).nullable().default(null),
  homeType: z.enum(HOME_TYPES).nullable().default(null),
  appliances: z.array(z.enum(APPLIANCE_IDS)).max(8).default([]),
  peakUsageWindow: z.enum(PEAK_WINDOWS).nullable().default(null),
  skipped: z.boolean().default(false),
  updatedAt: z.string().optional(),
});

export type HouseholdSurveyData = z.infer<typeof householdSurveySchema>;

export const EMPTY_HOUSEHOLD_SURVEY: HouseholdSurveyData = {
  householdSize: null,
  homeType: null,
  appliances: [],
  peakUsageWindow: null,
  skipped: false,
};

export const HOUSEHOLD_SIZE_OPTIONS: ReadonlyArray<{
  value: HouseholdSize;
  label: string;
  midpoint: number;
}> = [
  { value: "1", label: "1 person", midpoint: 1 },
  { value: "2", label: "2 people", midpoint: 2 },
  { value: "3-4", label: "3–4 people", midpoint: 3.5 },
  { value: "5+", label: "5+ people", midpoint: 5.5 },
];

export const HOME_TYPE_OPTIONS: ReadonlyArray<{
  value: HomeType;
  label: string;
}> = [
  { value: "apartment", label: "Apartment" },
  { value: "independent_house", label: "Independent House" },
  { value: "shared_flat", label: "Shared Flat" },
  { value: "office_studio", label: "Home Office / Studio" },
];

export const APPLIANCE_OPTIONS: ReadonlyArray<{
  id: ApplianceId;
  label: string;
  shortTip: string;
  title: string;
}> = [
  {
    id: "ac",
    label: "Air Conditioner",
    title: "Optimize cooling setpoints & fan circulation",
    shortTip:
      "Set AC cooling to 24–26°C, run a ceiling fan alongside it so the room feels 2–3°C cooler, and clean filters monthly to avoid compressor strain.",
  },
  {
    id: "water_heater",
    label: "Water Heater / Geyser",
    title: "Put your water heater on a timer & 50–55°C cap",
    shortTip:
      "Lower the geyser thermostat to 50–55°C and turn it on 15–20 minutes before use (or via a smart timer) rather than keeping tank water hot all day.",
  },
  {
    id: "refrigerator",
    label: "Refrigerator",
    title: "Check fridge temperature & rear coil clearance",
    shortTip:
      "Keep the fridge at 3–5°C and freezer at -18°C, leave 5–10 cm of airflow behind the unit, and inspect door gaskets for cool-air leaks.",
  },
  {
    id: "washing_machine",
    label: "Washing Machine",
    title: "Batch full laundry loads on cold-water cycles",
    shortTip:
      "Heating wash water accounts for most laundry electricity. Running full loads on cold or eco cycles cuts per-load energy use significantly.",
  },
  {
    id: "ev_charger",
    label: "EV / E-Bike Charger",
    title: "Schedule EV charging during off-peak hours",
    shortTip:
      "If your utility offers time-of-day tariffs or cooler night ambient temperatures, schedule charging overnight and avoid topping up to 100% daily unless needed.",
  },
  {
    id: "desktop_workstation",
    label: "Home Office / PC",
    title: "Eliminate always-on workstation standby draw",
    shortTip:
      "Enable aggressive monitor/PC sleep timers (10–15 min) and use a switched power strip for monitors, docks, and speakers after work hours.",
  },
  {
    id: "electric_cooking",
    label: "Induction / Oven",
    title: "Match cookware size & use residual heat",
    shortTip:
      "Cover pots with lids on induction cooktops to boil faster, match pan diameter to the coil, and switch off heating 2–3 minutes early to finish with residual heat.",
  },
  {
    id: "water_pump",
    label: "Water Pump / Motor",
    title: "Prevent pump dry-runs & overflow cycling",
    shortTip:
      "Install or verify an automatic tank float switch so the motor never overflows or short-cycles, and inspect foot valves if runtimes feel longer than usual.",
  },
];

export const PEAK_WINDOW_OPTIONS: ReadonlyArray<{
  value: PeakUsageWindow;
  label: string;
}> = [
  { value: "morning", label: "Morning (6 AM – 12 PM)" },
  { value: "afternoon", label: "Afternoon (12 PM – 5 PM)" },
  { value: "evening", label: "Evening (5 PM – 11 PM)" },
  { value: "all_day", label: "All day / WFH" },
];

export function hasSurveyAnswers(survey: HouseholdSurveyData | null | undefined): boolean {
  if (!survey) return false;
  return Boolean(
    survey.householdSize ||
      survey.homeType ||
      survey.appliances.length > 0 ||
      survey.peakUsageWindow,
  );
}

/**
 * Generates grounded, non-fabricated energy-saving advice tailored to the user's
 * optional household size, home type, selected appliances, and peak usage window.
 */
export function generateSurveyRecommendations(
  survey: HouseholdSurveyData | null | undefined,
  dailyAvgKwh?: number | null,
): EnergyRecommendation[] {
  if (!survey || !hasSurveyAnswers(survey)) {
    return [];
  }

  const recommendations: EnergyRecommendation[] = [];

  if (survey.householdSize) {
    const sizeMeta = HOUSEHOLD_SIZE_OPTIONS.find(
      (opt) => opt.value === survey.householdSize,
    );
    const perPersonDaily =
      dailyAvgKwh && dailyAvgKwh > 0 && sizeMeta
        ? roundDecimal(dailyAvgKwh / sizeMeta.midpoint, 2)
        : null;

    if (survey.householdSize === "1") {
      recommendations.push({
        id: "rec-survey-occupancy-1",
        category: "survey_tailored",
        title: "Target standby & always-on baseload for a 1-person home",
        description:
          perPersonDaily !== null
            ? `Your whole-home average is ~${perPersonDaily} kWh/day for 1 resident. In single-occupancy homes, always-on routers, refrigerators, and standby electronics make up a larger share of the bill — unplugging idle chargers and using smart power strips yields quick wins.`
            : "In a 1-person home, always-on appliances and standby electronics make up a large share of total kWh. Using switched power strips for entertainment and desk setups helps keep baseload low.",
        basis: "Optional household survey (1 resident).",
        savingsEstimate: null,
      });
    } else {
      recommendations.push({
        id: `rec-survey-occupancy-${survey.householdSize}`,
        category: "survey_tailored",
        title: `Coordinate shared cooling & laundry for ${sizeMeta?.label ?? survey.householdSize}`,
        description:
          perPersonDaily !== null
            ? `Across ${sizeMeta?.label ?? survey.householdSize}, your verified usage averages ~${perPersonDaily} kWh/person/day. Consolidating laundry into full loads, sharing cooled rooms during peak heat, and turning off unoccupied room lighting prevents overlapping high-draw cycles.`
            : `With ${sizeMeta?.label ?? survey.householdSize}, overlapping water heating, laundry, and cooling cycles drive spikes. Batching laundry and turning off unoccupied room ACs/lights keeps daily kWh predictable.`,
        basis: `Optional household survey (${sizeMeta?.label ?? survey.householdSize}).`,
        savingsEstimate: null,
      });
    }
  }

  for (const applianceId of survey.appliances.slice(0, 4)) {
    const meta = APPLIANCE_OPTIONS.find((item) => item.id === applianceId);
    if (!meta) continue;
    recommendations.push({
      id: `rec-survey-appliance-${meta.id}`,
      category: "survey_tailored",
      title: meta.title,
      description: meta.shortTip,
      basis: `Optional household survey (appliance: ${meta.label}).`,
      savingsEstimate: null,
    });
  }

  if (survey.peakUsageWindow) {
    const peakMeta = PEAK_WINDOW_OPTIONS.find(
      (p) => p.value === survey.peakUsageWindow,
    );
    const isPeakEveningOrAfternoon =
      survey.peakUsageWindow === "evening" ||
      survey.peakUsageWindow === "afternoon";

    recommendations.push({
      id: `rec-survey-peak-${survey.peakUsageWindow}`,
      category: "survey_tailored",
      title: isPeakEveningOrAfternoon
        ? "Shift flexible loads away from peak grid hours"
        : "Balance daytime & morning appliance schedules",
      description: isPeakEveningOrAfternoon
        ? `Because your highest usage falls in the ${survey.peakUsageWindow}, pre-cooling rooms slightly earlier or running dishwashers, washing machines, and EV chargers later at night reduces peak strain and lowers bills on time-of-day tariffs.`
        : "Staggering high-wattage appliances (geyser, washing machine, induction/oven) rather than running them simultaneously keeps peak demand smooth and avoids tripping upper tariff tiers.",
      basis: `Optional household survey (peak window: ${peakMeta?.label ?? survey.peakUsageWindow}).`,
      savingsEstimate: null,
    });
  }

  return recommendations;
}
