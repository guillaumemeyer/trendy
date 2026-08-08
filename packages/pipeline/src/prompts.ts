/**
 * Stage prompt builders (PRD §4.1–§4.3). Each prompt embeds the trend context
 * and demands STRICT JSON matching the zod schema the stage validates against.
 * Evidence rules come from the skill contracts (anti-slop, no fabricated
 * citations).
 */

import type { ScoringWeights, Signal, Trend } from "@trendy/shared";

function formatSignals(signals: Signal[]): string {
  if (signals.length === 0) return "(no signals linked)";
  return signals
    .map(
      (s) =>
        `- [${s.source}] "${s.title}"${s.url ? ` (${s.url})` : ""}${s.volume ? ` vol=${s.volume}` : ""} @ ${s.detected_at}`,
    )
    .join("\n");
}

// ─── Report (trendy-detection skill) ─────────────────────────────────────────

export function buildReportPrompt(trend: Trend, signals: Signal[]): string {
  return [
    "You are the Trendy trend researcher. Produce a Trend Report for the candidate trend below.",
    "",
    `Trend title: ${trend.title}`,
    `Slug: ${trend.slug}`,
    `Source: ${trend.source}`,
    `Geography: ${trend.geography}${trend.geography_detail ? ` (${trend.geography_detail})` : ""}`,
    "",
    "Observed signals:",
    formatSignals(signals),
    "",
    "Return STRICT JSON only, exactly this shape (no prose, no markdown):",
    '{ "category": string, "tags": string[3..8], "signal": string, "issue": string, "interpretability": string, "rationale": string, "sustainability": string, "vibe": string, "flags": { "copyright": boolean, "political": boolean, "adult": boolean, "health": boolean, "sensitivity": boolean } }',
    "",
    "Evidence rules: every claim in signal/rationale must trace to the observed signals above with dates. Never recommend riding crisis/tragedy topics — set flags.sensitivity=true and let the operator decide.",
  ].join("\n");
}

// ─── Score (scoring skill) ───────────────────────────────────────────────────

export function buildScorePrompt(trend: Trend, signals: Signal[], weights: ScoringWeights): string {
  return [
    "You are the Trendy scoring engine. Score the trend below on four dimensions (0–10) and five risk categories (0–10).",
    "",
    `Trend title: ${trend.title}`,
    `Report: ${JSON.stringify(trend.report)}`,
    "",
    "Observed signals:",
    formatSignals(signals),
    "",
    `Current settings.scoring.weights: ${JSON.stringify(weights)} (the weighted total_score is computed elsewhere — do not return it)`,
    "",
    "Return STRICT JSON only, exactly this shape:",
    '{ "evaluation": { "velocity": { "score": 0..10, "rationale": string }, "sensitivity": { "score": 0..10, "rationale": string }, "competition": { "score": 0..10, "rationale": string }, "sustainability": { "score": 0..10, "rationale": string }, "lifecycle": "ascending"|"peaking"|"declining", "rationale": string }, "risk_evaluation": { "copyright": { "score": 0..10, "rationale": string }, "political": { "score": 0..10, "rationale": string }, "adult": { "score": 0..10, "rationale": string }, "health": { "score": 0..10, "rationale": string }, "sensitivity": { "score": 0..10, "rationale": string }, "flag": boolean }, "risk_factors": [ { "category": "copyright"|"political"|"adult"|"health"|"sensitivity", "factor": string, "rationale": string } ] }',
    "",
    "Rules: risk_evaluation.flag = true when any category score >= 7. risk_factors: exactly one entry per category with score >= 5. Lifecycle comes from the recent volume direction of the signals.",
  ].join("\n");
}

// ─── Analyze (marketing-analysis skill) ──────────────────────────────────────

export function buildAnalyzePrompt(trend: Trend): string {
  return [
    "You are the Trendy go-to-market strategist. Produce a marketing analysis for the scored trend below.",
    "",
    `Trend title: ${trend.title}`,
    `Report: ${JSON.stringify(trend.report)}`,
    `Evaluation: ${JSON.stringify(trend.evaluation)}`,
    `Total score: ${trend.total_score} | Risk score: ${trend.risk_score}`,
    "",
    "Return STRICT JSON only, exactly this shape:",
    '{ "geo_targets": string[], "channel_targets": string[], "personas": [ { "name": string, "description": string, "pain_points": string[] } ], "avg_income": string, "market": { "tam": string, "sam": string, "som": string, "method": string, "sources": string[] }, "gtm_recommendations": string[] }',
    "",
    "If no web-search key is available, mark market.sources accordingly — never fabricate citation-style sources.",
  ].join("\n");
}
