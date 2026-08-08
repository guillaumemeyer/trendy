import { describe, expect, test } from "bun:test";
import {
  evaluateUnitEconomics,
  TrendSchema,
  validateMarketingAnalysis,
  validateTrendReport,
} from "../index.js";

describe("zod schema validation (PRD §8 — reject malformed Hermes output)", () => {
  test("a complete trend report validates", () => {
    const report = {
      category: "fashion",
      tags: ["gifting"],
      signal: "rising searches",
      issue: "christmas gifting",
      interpretability: "clear",
      rationale: "volume is up",
      sustainability: "seasonal",
      vibe: "festive",
      flags: {
        copyright: false,
        political: false,
        adult: false,
        health: false,
        sensitivity: false,
      },
    };
    expect(validateTrendReport(report).success).toBe(true);
  });

  test("a report missing flags is rejected", () => {
    const report = {
      category: "fashion",
      tags: ["gifting"],
      signal: "rising",
      issue: "issue",
      interpretability: "clear",
      rationale: "why",
      sustainability: "seasonal",
      vibe: "festive",
    };
    expect(validateTrendReport(report).success).toBe(false);
  });

  test("dimension scores outside 0–10 are rejected", () => {
    const trend = {
      title: "Christmas gifting",
      slug: "christmas-gifting",
      score_velocity: 11,
    };
    const parsed = TrendSchema.safeParse(trend);
    expect(parsed.success).toBe(false);
  });

  test("marketing analysis validates with complete market block", () => {
    const analysis = {
      geo_targets: ["US", "UK"],
      channel_targets: ["instagram"],
      personas: [{ name: "Gifter", description: "d", pain_points: ["p"] }],
      avg_income: "$60k",
      market: { tam: "1B", sam: "100M", som: "5M", method: "top-down", sources: ["x"] },
      gtm_recommendations: ["launch email"],
    };
    expect(validateMarketingAnalysis(analysis).success).toBe(true);
  });
});

describe("unit economics (PRD §1.2)", () => {
  test("35% margin floor with realistic numbers", () => {
    // $34.99 - $12 product - $5 shipping - Stripe fee (~$1.31) = ~$16.68 → ~47.7% margin.
    const result = evaluateUnitEconomics({ price: 34.99, productCost: 12, shippingCost: 5 });
    expect(result.valid).toBe(true);
    expect(result.netMargin).toBeGreaterThan(0.47);
  });
});
