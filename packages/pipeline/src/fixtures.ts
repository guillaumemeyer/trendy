/**
 * Bundled fixture documents for the report/score/analyze stages (PRD §8).
 *
 * Used by `FixtureStageExecutor` — the deterministic mocked-Hermes path when no
 * XAI key is configured and in tests. Each fixture is a valid zod document
 * (validated by the stage before persistence) and interpolates the trend title
 * so outputs are traceable, not generic.
 */

import type { MarketingAnalysis, ScoringOutput, Trend, TrendReport } from "@trendy/shared";

export function buildReportFixture(trend: Trend): TrendReport {
  return {
    category: "lifestyle",
    tags: [
      trend.title.split(" ").slice(0, 2).join(" ").toLowerCase() || "trend",
      "gifting",
      "home",
    ],
    signal: `Fixture signal for "${trend.title}": observed in Google News feed items and X trends volume over the last 7 days.`,
    issue: `Consumers are looking for products that express "${trend.title}" in an everyday, affordable way.`,
    interpretability: "High — a casual shopper immediately understands the product angle.",
    rationale: `Fixture rationale: repeated mentions of "${trend.title}" across multiple sources with rising volume indicate an emerging demand wave.`,
    sustainability: "Medium — expected to stay relevant across at least two seasons.",
    vibe: "cozy",
    flags: { copyright: false, political: false, adult: false, health: false, sensitivity: false },
  };
}

export function buildScoreFixture(trend: Trend): ScoringOutput {
  return {
    evaluation: {
      velocity: {
        score: 7,
        rationale: `Fast-growing interest in "${trend.title}" (ascending volume).`,
      },
      sensitivity: { score: 6, rationale: "Clear niche intent with strong shopper specificity." },
      competition: {
        score: 5,
        rationale: "Moderate headroom — some established players, no saturation.",
      },
      sustainability: { score: 6, rationale: "Durable appeal across seasons." },
      lifecycle: "ascending",
      potential: "standard",
      rationale: `Fixture scoring for "${trend.title}".`,
    },
    risk_evaluation: {
      copyright: { score: 2, rationale: "No identifiable IP exposure in the fixture." },
      political: { score: 1, rationale: "Not politically charged." },
      adult: { score: 1, rationale: "Not adult-oriented." },
      health: { score: 3, rationale: "No health claims involved." },
      sensitivity: {
        score: 6,
        rationale: "Trend may carry emotional nuance; operator should review.",
      },
      flag: false,
    },
    risk_factors: [
      {
        category: "sensitivity",
        factor: "Emotional nuance",
        rationale: "Score 6 — review before aggressive marketing.",
      },
    ],
  };
}

export function buildAnalyzeFixture(trend: Trend): MarketingAnalysis {
  return {
    geo_targets: ["US", "CA", "UK"],
    channel_targets: ["meta", "google", "pinterest", "organic"],
    personas: [
      {
        name: "Trend-forward shopper",
        description: `Early adopters who search for "${trend.title}" and buy on impulse.`,
        pain_points: ["Hard to find quality products for this trend", "Fear of buying too late"],
      },
    ],
    avg_income: "$60k–$90k",
    market: {
      tam: "Large — global interest in the category",
      sam: "US/CA/UK ecommerce segment",
      som: "Conservative first-year estimate",
      method: "Fixture estimate (LLM-only; no web-search key configured)",
      sources: ["fixture"],
    },
    gtm_recommendations: [
      "Launch with the top product angle for this trend",
      "Prioritize organic search + Pinterest for early demand",
    ],
  };
}
