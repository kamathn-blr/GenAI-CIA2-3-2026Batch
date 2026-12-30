import type { ApiKeyScope } from "@/lib/validation/api-keys";
import type { TariffSlabMode } from "@/types/database";

export interface SampleBillPreset {
  id: string;
  label: string;
  provider_name: string;
  billing_period_start: string;
  billing_period_end: string;
  units_consumed_kwh: number;
  total_amount: number;
  currency: string;
  previous_meter_reading: number;
  current_meter_reading: number;
  due_date: string;
  notes: string;
}

export const SAMPLE_BILL_PRESETS: readonly SampleBillPreset[] = [
  {
    id: "sample-baseline-sep",
    label: "Sample 1: Baseline (210 kWh)",
    provider_name: "BESCOM Demo Utility",
    billing_period_start: "2026-09-01",
    billing_period_end: "2026-09-30",
    units_consumed_kwh: 210,
    total_amount: 1620,
    currency: "INR",
    previous_meter_reading: 1205,
    current_meter_reading: 1415,
    due_date: "2026-10-15",
    notes: "Sample monthly baseline statement for review.",
  },
  {
    id: "sample-rise-oct",
    label: "Sample 2: Moderate Rise (238 kWh)",
    provider_name: "BESCOM Demo Utility",
    billing_period_start: "2026-10-01",
    billing_period_end: "2026-10-31",
    units_consumed_kwh: 238,
    total_amount: 1890,
    currency: "INR",
    previous_meter_reading: 1415,
    current_meter_reading: 1653,
    due_date: "2026-11-15",
    notes: "Sample seasonal variance period.",
  },
  {
    id: "sample-spike-nov",
    label: "Sample 3: High Spike (415 kWh)",
    provider_name: "BESCOM Demo Utility",
    billing_period_start: "2026-11-01",
    billing_period_end: "2026-11-30",
    units_consumed_kwh: 415,
    total_amount: 3620,
    currency: "INR",
    previous_meter_reading: 1653,
    current_meter_reading: 2068,
    due_date: "2026-12-15",
    notes: "Sample high-consumption period to demonstrate anomaly detection.",
  },
];

export const SAMPLE_DEMO_BILLS: readonly SampleBillPreset[] = [
  {
    id: "sample-baseline-aug",
    label: "Aug 2026 Baseline (205 kWh)",
    provider_name: "BESCOM Demo Utility",
    billing_period_start: "2026-08-01",
    billing_period_end: "2026-08-31",
    units_consumed_kwh: 205,
    total_amount: 1580,
    currency: "INR",
    previous_meter_reading: 1000,
    current_meter_reading: 1205,
    due_date: "2026-09-15",
    notes: "Sample verified baseline period (1 of 4).",
  },
  ...SAMPLE_BILL_PRESETS,
];

export interface SampleTariffPreset {
  id: string;
  label: string;
  name: string;
  currency: string;
  slab_mode: TariffSlabMode;
  fixed_charge: string;
  additional_charge_flat: string;
  additional_charge_percent: string;
  is_default: boolean;
  slabs: Array<{
    min_kwh: string;
    max_kwh: string;
    rate_per_kwh: string;
  }>;
}

export const SAMPLE_TARIFF_PRESETS: readonly SampleTariffPreset[] = [
  {
    id: "tariff-progressive-inr",
    label: "Sample 1: Progressive Slabs (INR)",
    name: "Sample Home Progressive Tariff (INR)",
    currency: "INR",
    slab_mode: "progressive",
    fixed_charge: "120",
    additional_charge_flat: "35",
    additional_charge_percent: "5",
    is_default: true,
    slabs: [
      { min_kwh: "0", max_kwh: "100", rate_per_kwh: "4.50" },
      { min_kwh: "100", max_kwh: "300", rate_per_kwh: "6.50" },
      { min_kwh: "300", max_kwh: "", rate_per_kwh: "8.50" },
    ],
  },
  {
    id: "tariff-flat-inr",
    label: "Sample 2: Flat Tier Plan (INR)",
    name: "Sample Flat Tier Utility Plan (INR)",
    currency: "INR",
    slab_mode: "flat",
    fixed_charge: "100",
    additional_charge_flat: "0",
    additional_charge_percent: "5",
    is_default: false,
    slabs: [
      { min_kwh: "0", max_kwh: "250", rate_per_kwh: "5.25" },
      { min_kwh: "250", max_kwh: "", rate_per_kwh: "7.75" },
    ],
  },
  {
    id: "tariff-tiered-usd",
    label: "Sample 3: Tiered Residential (USD)",
    name: "Sample USD Residential Plan",
    currency: "USD",
    slab_mode: "progressive",
    fixed_charge: "12",
    additional_charge_flat: "3",
    additional_charge_percent: "4",
    is_default: false,
    slabs: [
      { min_kwh: "0", max_kwh: "500", rate_per_kwh: "0.14" },
      { min_kwh: "500", max_kwh: "", rate_per_kwh: "0.19" },
    ],
  },
];

export interface SampleApiKeyPreset {
  id: string;
  label: string;
  name: string;
  expiry: "30" | "90" | "180" | "365" | "never";
  scopes: ApiKeyScope[];
}

export const SAMPLE_API_KEY_PRESETS: readonly SampleApiKeyPreset[] = [
  {
    id: "key-readonly",
    label: "Sample 1: Read-Only Monitor",
    name: "Dashboard Read-Only Script",
    expiry: "90",
    scopes: ["bills:read", "analytics:read", "anomalies:read", "forecast:read"],
  },
  {
    id: "key-importer",
    label: "Sample 2: Bill Importer",
    name: "Automated Bill Sync",
    expiry: "30",
    scopes: ["bills:read", "bills:write"],
  },
  {
    id: "key-reports",
    label: "Sample 3: Report & AI Runner",
    name: "Monthly PDF & AI Runner",
    expiry: "180",
    scopes: ["reports:read", "analytics:read", "assistant:chat"],
  },
];

export interface SampleProfilePreset {
  id: string;
  label: string;
  display_name: string;
  preferred_currency: string;
  timezone: string;
}

export const SAMPLE_PROFILE_PRESETS: readonly SampleProfilePreset[] = [
  {
    id: "profile-in",
    label: "Sample 1: India (INR · IST)",
    display_name: "Asha Rao",
    preferred_currency: "INR",
    timezone: "Asia/Kolkata",
  },
  {
    id: "profile-us",
    label: "Sample 2: US (USD · Eastern)",
    display_name: "Alex Morgan",
    preferred_currency: "USD",
    timezone: "America/New_York",
  },
  {
    id: "profile-uk",
    label: "Sample 3: UK (GBP · London)",
    display_name: "Sam Taylor",
    preferred_currency: "GBP",
    timezone: "Europe/London",
  },
];
