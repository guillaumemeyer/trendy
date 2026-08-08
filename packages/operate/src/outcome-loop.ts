/**
 * Outcome loop (PRD §4.10): store KPIs (GA4 + orders + customers) feed back
 * into the trend's dimension scores / total_score — recalibrate the scoring
 * dimension weights from evidence of what converts. Pure function; the
 * back-office applies it (or surfaces it as a suggestion).
 */

import { DEFAULT_SCORING_WEIGHTS, type DimensionScores, type ScoringWeights } from "@trendy/shared";

export interface KpiEvidence {
  store: string;
  trend: string;
  /** Completed checkouts attributed to the store. */
  orders: number;
  revenue: number;
  /** GA4 `purchase` events (≈ conversions). */
  conversions: number;
  dimensions: DimensionScores;
}

export interface WeightRecalibration {
  weights: ScoringWeights;
  rationale: string;
  delta: Record<keyof DimensionScores, number>;
  evidence: { converting: number; nonConverting: number };
}

const DIMENSIONS = ["velocity", "sensitivity", "competition", "sustainability"] as const;

function avg(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Recalibrate dimension weights from KPI evidence:
 *   weight'_d = clamp(weight_d + LR · (convertingAvg_d − nonConvertingAvg_d), 0.05, 1)
 * then normalize to sum 1 (iterated clamp+renormalize so the ≥0.05 floor and
 * Σ=1 constraints both hold). A dimension that correlates with conversions
 * gains weight; one that doesn't loses it. Deterministic — unit tested.
 */
export function recalibrateWeights(
  evidence: KpiEvidence[],
  current: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
  learningRate = 0.25,
): WeightRecalibration {
  const converting = evidence.filter((e) => e.conversions > 0);
  const nonConverting = evidence.filter((e) => e.conversions <= 0);

  const delta = {} as Record<keyof DimensionScores, number>;
  const raw = {} as Record<keyof DimensionScores, number>;
  for (const dim of DIMENSIONS) {
    const convAvg = avg(converting.map((e) => e.dimensions[dim]));
    const nonAvg = avg(nonConverting.map((e) => e.dimensions[dim]));
    delta[dim] = round3((convAvg ?? current[dim]) - (nonAvg ?? current[dim]));
    raw[dim] = Math.max(0, current[dim] + learningRate * delta[dim]);
  }

  // Iterated clamp-to-floor + renormalize: converges to the unique weights
  // with every dimension ≥ 0.05 and Σ = 1, proportional to the raw shift.
  let weights = normalizeWeights(raw);
  for (let i = 0; i < 64; i++) {
    const clamped = {
      velocity: Math.max(MIN_WEIGHT, weights.velocity),
      sensitivity: Math.max(MIN_WEIGHT, weights.sensitivity),
      competition: Math.max(MIN_WEIGHT, weights.competition),
      sustainability: Math.max(MIN_WEIGHT, weights.sustainability),
    };
    const next = normalizeWeights(clamped);
    if (
      Math.abs(next.velocity - weights.velocity) < 1e-12 &&
      Math.abs(next.sensitivity - weights.sensitivity) < 1e-12 &&
      Math.abs(next.competition - weights.competition) < 1e-12 &&
      Math.abs(next.sustainability - weights.sustainability) < 1e-12
    ) {
      weights = next;
      break;
    }
    weights = next;
  }

  const rounded: ScoringWeights = {
    velocity: round3(weights.velocity),
    sensitivity: round3(weights.sensitivity),
    competition: round3(weights.competition),
    sustainability: round3(weights.sustainability),
  };
  // Re-normalize rounding drift onto the largest dimension.
  const drift = round3(
    1 - (rounded.velocity + rounded.sensitivity + rounded.competition + rounded.sustainability),
  );
  const largest = DIMENSIONS.reduce((a, b) => (rounded[a] >= rounded[b] ? a : b));
  rounded[largest] = round3(rounded[largest] + drift);

  const rationale =
    evidence.length === 0
      ? "No KPI evidence yet — weights unchanged."
      : `Recalibrated from ${converting.length} converting / ${nonConverting.length} non-converting stores: ${DIMENSIONS.map((d) => `${d} ${delta[d] >= 0 ? "+" : ""}${delta[d]}`).join(", ")}.`;

  return {
    weights: rounded,
    rationale,
    delta,
    evidence: { converting: converting.length, nonConverting: nonConverting.length },
  };
}

const MIN_WEIGHT = 0.05;

function normalizeWeights(w: ScoringWeights): ScoringWeights {
  const sum = w.velocity + w.sensitivity + w.competition + w.sustainability;
  if (sum <= 0) return { ...DEFAULT_SCORING_WEIGHTS };
  return {
    velocity: w.velocity / sum,
    sensitivity: w.sensitivity / sum,
    competition: w.competition / sum,
    sustainability: w.sustainability / sum,
  };
}
