import { describe, expect, it } from "vitest";
import {
  calculateTariffCost,
  roundHalfUp,
  type TariffCalculationSpec,
} from "@/lib/tariffs/tariff-calculator";
import { tariffProfileInputSchema } from "@/lib/validation/tariffs";

const SAMPLE_PROGRESSIVE_TARIFF: TariffCalculationSpec = {
  name: "Home Progressive",
  currency: "INR",
  fixed_charge: 100,
  additional_charge_flat: 25,
  additional_charge_percent: 5,
  slab_mode: "progressive",
  slabs: [
    { min_kwh: 0, max_kwh: 100, rate_per_kwh: 4.0 },
    { min_kwh: 100, max_kwh: 300, rate_per_kwh: 6.5 },
    { min_kwh: 300, max_kwh: null, rate_per_kwh: 8.0 },
  ],
};

describe("tariff validation and boundary rules", () => {
  it("validates contiguous slabs starting at 0 with open-ended final slab", () => {
    expect(
      tariffProfileInputSchema.safeParse({
        ...SAMPLE_PROGRESSIVE_TARIFF,
        slabs: [
          { min_kwh: 0, max_kwh: 100, rate_per_kwh: 4 },
          { min_kwh: 100, max_kwh: null, rate_per_kwh: 6 },
        ],
      }).success,
    ).toBe(true);

    // Non-zero start rejected
    expect(
      tariffProfileInputSchema.safeParse({
        ...SAMPLE_PROGRESSIVE_TARIFF,
        slabs: [{ min_kwh: 10, max_kwh: null, rate_per_kwh: 5 }],
      }).success,
    ).toBe(false);

    // Gap rejected
    expect(
      tariffProfileInputSchema.safeParse({
        ...SAMPLE_PROGRESSIVE_TARIFF,
        slabs: [
          { min_kwh: 0, max_kwh: 100, rate_per_kwh: 4 },
          { min_kwh: 120, max_kwh: null, rate_per_kwh: 6 },
        ],
      }).success,
    ).toBe(false);

    // Closed final slab rejected
    expect(
      tariffProfileInputSchema.safeParse({
        ...SAMPLE_PROGRESSIVE_TARIFF,
        slabs: [{ min_kwh: 0, max_kwh: 500, rate_per_kwh: 4 }],
      }).success,
    ).toBe(false);
  });

  it("calculates progressive slabs, boundaries, zero usage, and half-up rounding accurately", () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01);

    // Zero usage: energy = 0, fixed 100 + flat 25 = 125, 5% of 125 = 6.25 -> 131.25
    const zero = calculateTariffCost(SAMPLE_PROGRESSIVE_TARIFF, 0);
    expect(zero.energyCharge).toBe(0);
    expect(zero.subtotalBeforePercent).toBe(125);
    expect(zero.percentageCharge).toBe(6.25);
    expect(zero.estimatedTotal).toBe(131.25);

    // Exact boundary 100 kWh: 100 * 4 = 400 + 125 = 525, + 5% (26.25) = 551.25
    const at100 = calculateTariffCost(SAMPLE_PROGRESSIVE_TARIFF, 100);
    expect(at100.energyCharge).toBe(400);
    expect(at100.estimatedTotal).toBe(551.25);

    // 350 kWh: (100 * 4) + (200 * 6.5) + (50 * 8) = 400 + 1300 + 400 = 2100
    // + 125 = 2225, + 5% (111.25) = 2336.25
    const at350 = calculateTariffCost(SAMPLE_PROGRESSIVE_TARIFF, 350);
    expect(at350.energyCharge).toBe(2100);
    expect(at350.slabBreakdown.map((b) => b.unitsAppliedKwh)).toEqual([
      100, 200, 50,
    ]);
    expect(at350.percentageCharge).toBe(111.25);
    expect(at350.estimatedTotal).toBe(2336.25);
  });

  it("calculates flat slab mode with inclusive upper bound tier selection", () => {
    const flatTariff: TariffCalculationSpec = {
      ...SAMPLE_PROGRESSIVE_TARIFF,
      name: "Flat Tier",
      slab_mode: "flat",
      fixed_charge: 50,
      additional_charge_flat: 0,
      additional_charge_percent: 0,
    };

    // Exactly 100 kWh stays in tier 1 (4.00/kWh -> 400 + 50 = 450)
    const at100 = calculateTariffCost(flatTariff, 100);
    expect(at100.energyCharge).toBe(400);
    expect(at100.estimatedTotal).toBe(450);

    // 100.001 kWh moves all units into tier 2 (6.50/kWh)
    const above100 = calculateTariffCost(flatTariff, 101);
    expect(above100.energyCharge).toBe(656.5);
    expect(above100.estimatedTotal).toBe(706.5);
    expect(above100.slabBreakdown.map((b) => b.unitsAppliedKwh)).toEqual([
      0, 101, 0,
    ]);

    // 350 kWh moves all units into tier 3 (8.00/kWh -> 2800 + 50 = 2850)
    const at350 = calculateTariffCost(flatTariff, 350);
    expect(at350.energyCharge).toBe(2800);
    expect(at350.estimatedTotal).toBe(2850);
  });
});
