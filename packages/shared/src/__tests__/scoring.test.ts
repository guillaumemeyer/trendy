import { describe, expect, test } from "bun:test";
import {
  breakEvenUnits,
  bucketLifecycle,
  bucketPotential,
  computeRiskScore,
  computeTotalScore,
  DEFAULT_SCORING_WEIGHTS,
  evaluateUnitEconomics,
  isFastTrack,
  riskFlag,
  stripeFee,
  UNIT_ECONOMICS,
} from "../scoring.js";

describe("computeTotalScore (weighted sum, PRD §4.2)", () => {
  test("returns the weighted sum clamped to 0–10", () => {
    const dims = { velocity: 8, sensitivity: 6, competition: 4, sustainability: 7 };
    const expected =
      8 * DEFAULT_SCORING_WEIGHTS.velocity +
      6 * DEFAULT_SCORING_WEIGHTS.sensitivity +
      4 * DEFAULT_SCORING_WEIGHTS.competition +
      7 * DEFAULT_SCORING_WEIGHTS.sustainability;
    expect(computeTotalScore(dims)).toBe(Math.round(expected * 100) / 100);
  });

  test("weights are customizable from settings", () => {
    const dims = { velocity: 10, sensitivity: 0, competition: 0, sustainability: 0 };
    expect(
      computeTotalScore(dims, { velocity: 1, sensitivity: 0, competition: 0, sustainability: 0 }),
    ).toBe(10);
    expect(
      computeTotalScore(dims, {
        velocity: 0.5,
        sensitivity: 0.5,
        competition: 0,
        sustainability: 0,
      }),
    ).toBe(5);
  });

  test("clamps to 10 when all dimensions are maxed", () => {
    const dims = { velocity: 10, sensitivity: 10, competition: 10, sustainability: 10 };
    expect(computeTotalScore(dims)).toBe(10);
  });

  test("is zero when all dimensions are zero", () => {
    const dims = { velocity: 0, sensitivity: 0, competition: 0, sustainability: 0 };
    expect(computeTotalScore(dims)).toBe(0);
  });
});

describe("computeRiskScore (risk = max of categories, PRD §4.2)", () => {
  test("returns the max of the five per-category scores", () => {
    const risks = { copyright: 2, political: 9, adult: 1, health: 3, sensitivity: 5 };
    expect(computeRiskScore(risks)).toBe(9);
  });

  test("zero when all categories are zero", () => {
    const risks = { copyright: 0, political: 0, adult: 0, health: 0, sensitivity: 0 };
    expect(computeRiskScore(risks)).toBe(0);
  });

  test("risk flag flips at the threshold", () => {
    const low = { copyright: 6, political: 6, adult: 6, health: 6, sensitivity: 6 };
    const high = { copyright: 7, political: 0, adult: 0, health: 0, sensitivity: 0 };
    expect(riskFlag(low)).toBe(false);
    expect(riskFlag(high)).toBe(true);
  });
});

describe("lifecycle & potential buckets (PRD §4.2 AC4)", () => {
  test("volume direction maps to lifecycle buckets", () => {
    expect(bucketLifecycle(12)).toBe("ascending");
    expect(bucketLifecycle(0)).toBe("peaking");
    expect(bucketLifecycle(-20)).toBe("declining");
    expect(bucketLifecycle(5)).toBe("peaking");
    expect(bucketLifecycle(-5)).toBe("peaking");
  });

  test("total score maps to potential buckets", () => {
    expect(bucketPotential(8.2)).toBe("hi_po");
    expect(bucketPotential(8)).toBe("hi_po");
    expect(bucketPotential(6.5)).toBe("standard");
    expect(bucketPotential(6)).toBe("standard");
    expect(bucketPotential(5.9)).toBe("challenge");
  });

  test("ascending trends are fast-tracked for M2 build order", () => {
    expect(isFastTrack({ lifecycle: "ascending" })).toBe(true);
    expect(isFastTrack({ lifecycle: "peaking" })).toBe(false);
    expect(isFastTrack({ lifecycle: "declining" })).toBe(false);
  });
});

describe("unit economics guardrails (PRD §1.2)", () => {
  test("valid pricing passes all guardrails", () => {
    const result = evaluateUnitEconomics({ price: 34.99, productCost: 12, shippingCost: 5 });
    expect(result.valid).toBe(true);
    expect(result.netMargin).toBeGreaterThanOrEqual(UNIT_ECONOMICS.minNetMargin);
    expect(result.violations).toEqual([]);
  });

  test("price below $29.99 is rejected", () => {
    const result = evaluateUnitEconomics({ price: 24.99, productCost: 10, shippingCost: 5 });
    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.includes("min"))).toBe(true);
  });

  test("product+shipping above $18 is rejected", () => {
    const result = evaluateUnitEconomics({ price: 49.99, productCost: 20, shippingCost: 5 });
    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.includes("product+shipping"))).toBe(true);
  });

  test("stripe fee is 2.9% + 30¢", () => {
    expect(stripeFee(100)).toBeCloseTo(3.2, 5);
    expect(stripeFee(0)).toBeCloseTo(0.3, 5);
  });

  test("break-even ≈ 3 units per store at typical build cost", () => {
    // build cost $15–35/store; e.g. $18 margin/unit → 2 units; $9 → 4.
    expect(breakEvenUnits(27, 9)).toBe(3);
    expect(breakEvenUnits(18, 9)).toBe(2);
    expect(breakEvenUnits(100, 0)).toBe(Number.POSITIVE_INFINITY);
  });
});
