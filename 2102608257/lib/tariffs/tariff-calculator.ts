import type { TariffSlabMode } from "@/types/database";

export interface TariffSlabSpec {
  min_kwh: number;
  max_kwh: number | null;
  rate_per_kwh: number;
}

export interface TariffCalculationSpec {
  name: string;
  currency: string;
  fixed_charge: number;
  additional_charge_flat: number;
  additional_charge_percent: number;
  slab_mode: TariffSlabMode;
  slabs: readonly TariffSlabSpec[];
}

export interface SlabCostBreakdown {
  slabIndex: number;
  minKwh: number;
  maxKwh: number | null;
  ratePerKwh: number;
  unitsAppliedKwh: number;
  slabEnergyCost: number;
}

export interface TariffCalculationResult {
  currency: string;
  slabMode: TariffSlabMode;
  inputKwh: number;
  energyCharge: number;
  fixedCharge: number;
  additionalFlatCharge: number;
  subtotalBeforePercent: number;
  additionalPercentRate: number;
  percentageCharge: number;
  estimatedTotal: number;
  roundingRule: string;
  slabBreakdown: SlabCostBreakdown[];
}

export const TARIFF_ROUNDING_RULE =
  "Half-up rounding to 2 decimal places (integer minor currency units) applied to energy subtotal, percentage charge, and total.";

/**
 * Decimal-safe half-up rounding to `decimals` places using scaled integer arithmetic.
 */
export function roundHalfUp(value: number, decimals: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Expected finite non-negative number");
  }
  const factor = 10 ** decimals;
  return Math.round(value * factor + 1e-9) / factor;
}

/**
 * Calculates an estimated electricity cost from a user-configured tariff profile.
 * - Progressive mode allocates incremental consumption across each slab bracket [min, max).
 * - Flat mode applies the single tier rate matching total consumption (inclusive upper bound) to all kWh.
 */
export function calculateTariffCost(
  tariff: TariffCalculationSpec,
  rawUnitsKwh: number,
): TariffCalculationResult {
  if (!Number.isFinite(rawUnitsKwh) || rawUnitsKwh < 0) {
    throw new Error("Consumption (kWh) must be zero or greater");
  }
  if (tariff.slabs.length === 0) {
    throw new Error("Tariff profile must contain at least one slab");
  }

  const inputKwh = roundHalfUp(rawUnitsKwh, 3);
  const sortedSlabs = [...tariff.slabs].sort((a, b) => a.min_kwh - b.min_kwh);
  const slabBreakdown: SlabCostBreakdown[] = [];

  let exactEnergySum = 0;

  if (tariff.slab_mode === "progressive") {
    for (let i = 0; i < sortedSlabs.length; i++) {
      const slab = sortedSlabs[i];
      let unitsInSlab = 0;
      if (inputKwh > slab.min_kwh) {
        const upper = slab.max_kwh === null ? inputKwh : Math.min(inputKwh, slab.max_kwh);
        unitsInSlab = roundHalfUp(Math.max(0, upper - slab.min_kwh), 3);
      }
      // Multiply integer milli-kWh * ten-thousandths rate to keep arithmetic exact before rounding
      const milliKwh = Math.round(unitsInSlab * 1000);
      const scaledRate = Math.round(slab.rate_per_kwh * 10000);
      const rawSlabCost = (milliKwh * scaledRate) / 10_000_000;
      const slabCostRounded = roundHalfUp(rawSlabCost, 2);
      exactEnergySum += rawSlabCost;

      slabBreakdown.push({
        slabIndex: i,
        minKwh: slab.min_kwh,
        maxKwh: slab.max_kwh,
        ratePerKwh: slab.rate_per_kwh,
        unitsAppliedKwh: unitsInSlab,
        slabEnergyCost: slabCostRounded,
      });
    }
  } else {
    // Flat slab mode: inclusive upper bound (e.g. 0..100 covers 100; >100..300 covers 101..300)
    let matchedIndex = sortedSlabs.findIndex((slab, idx) => {
      if (inputKwh === 0) {
        return idx === 0;
      }
      const aboveLower = inputKwh > slab.min_kwh;
      const withinUpper = slab.max_kwh === null || inputKwh <= slab.max_kwh;
      return aboveLower && withinUpper;
    });
    if (matchedIndex === -1) {
      matchedIndex = sortedSlabs.length - 1;
    }

    for (let i = 0; i < sortedSlabs.length; i++) {
      const slab = sortedSlabs[i];
      const isSelected = i === matchedIndex;
      const unitsApplied = isSelected ? inputKwh : 0;
      const milliKwh = Math.round(unitsApplied * 1000);
      const scaledRate = Math.round(slab.rate_per_kwh * 10000);
      const rawSlabCost = (milliKwh * scaledRate) / 10_000_000;
      const slabCostRounded = roundHalfUp(rawSlabCost, 2);
      exactEnergySum += rawSlabCost;

      slabBreakdown.push({
        slabIndex: i,
        minKwh: slab.min_kwh,
        maxKwh: slab.max_kwh,
        ratePerKwh: slab.rate_per_kwh,
        unitsAppliedKwh: unitsApplied,
        slabEnergyCost: slabCostRounded,
      });
    }
  }

  const energyCharge = roundHalfUp(exactEnergySum, 2);
  const fixedCharge = roundHalfUp(tariff.fixed_charge, 2);
  const additionalFlatCharge = roundHalfUp(tariff.additional_charge_flat, 2);
  const additionalPercentRate = roundHalfUp(tariff.additional_charge_percent, 3);

  const subtotalMinor =
    Math.round(energyCharge * 100) +
    Math.round(fixedCharge * 100) +
    Math.round(additionalFlatCharge * 100);
  const subtotalBeforePercent = subtotalMinor / 100;

  const percentageCharge = roundHalfUp(
    subtotalBeforePercent * (additionalPercentRate / 100),
    2,
  );
  const totalMinor = subtotalMinor + Math.round(percentageCharge * 100);
  const estimatedTotal = totalMinor / 100;

  return {
    currency: tariff.currency,
    slabMode: tariff.slab_mode,
    inputKwh,
    energyCharge,
    fixedCharge,
    additionalFlatCharge,
    subtotalBeforePercent,
    additionalPercentRate,
    percentageCharge,
    estimatedTotal,
    roundingRule: TARIFF_ROUNDING_RULE,
    slabBreakdown,
  };
}
