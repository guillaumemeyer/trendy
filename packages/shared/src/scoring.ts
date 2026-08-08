import {
  type Evaluation,
  type Lifecycle,
  type PotentialBucket,
  type RiskCategory,
  type ScoringWeights,
} from "./schemas.js";

// ─── Dimension & risk score containers ───────────────────────────────────────

export interface DimensionScores {
  velocity: number;
  sensitivity: number;
  competition: number;
  sustainability: number;
}

export interface RiskScores {
  copyright: number;
  political: number;
  adult: number;
  health: number;
  sensitivity: number;
}

// ─── Global score: weighted sum (PRD §4.2) ───────────────────────────────────

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  velocity: 0.35,
  sensitivity: 0.25,
  competition: 0.2,
  sustainability: 0.2,
};

const clamp = (value: number, min = 0, max = 10): number =>
  Math.min(max, Math.max(min, value));

/**
 * Global score = weighted sum of the dimension scores, clamped to 0–10.
 * Weights come from `settings.scoring.weights` (editable) and must sum to 1.
 */
export function computeTotalScore(
  dimensions: DimensionScores,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
): number {
  const weighted =
    dimensions.velocity * weights.velocity +
    dimensions.sensitivity * weights.sensitivity +
    dimensions.competition * weights.competition +
    dimensions.sustainability * weights.sustainability;
  return Math.round(clamp(weighted) * 100) / 100;
}

/** Global risk score = max of the per-category risk scores (PRD §4.2). */
export function computeRiskScore(risks: RiskScores): number {
  return Math.max(
    risks.copyright,
    risks.political,
    risks.adult,
    risks.health,
    risks.sensitivity,
  );
}

export const RISK_CATEGORY_LIST: readonly RiskCategory[] = [
  "copyright",
  "political",
  "adult",
  "health",
  "sensitivity",
] as const;

export function riskFlag(risks: RiskScores, threshold = 7): boolean {
  return computeRiskScore(risks) >= threshold;
}

// ─── Lifecycle & potential buckets (PRD §4.2 AC4) ────────────────────────────

/**
 * Lifecycle bucket from the velocity direction of the underlying signals.
 * `volumeDirection` is a signed delta (e.g. percentage change in search
 * volume / news mentions): positive → ascending, ~0 → peaking, negative →
 * declining.
 */
export function bucketLifecycle(volumeDirection: number): Lifecycle {
  if (volumeDirection > 5) return "ascending";
  if (volumeDirection < -5) return "declining";
  return "peaking";
}

const POTENTIAL_THRESHOLDS = { hi_po: 8, standard: 6 } as const;

/** Potential bucket from the global score (PRD §4.2): hi_po ≥ 8, standard 6–8, challenge < 6. */
export function bucketPotential(totalScore: number): PotentialBucket {
  if (totalScore >= POTENTIAL_THRESHOLDS.hi_po) return "hi_po";
  if (totalScore >= POTENTIAL_THRESHOLDS.standard) return "standard";
  return "challenge";
}

/** Ascending lifecycle trends are flagged fast-track for M2 build order (PRD §4.2 AC4). */
export function isFastTrack(evaluation: Pick<Evaluation, "lifecycle">): boolean {
  return evaluation.lifecycle === "ascending";
}

// ─── Unit economics guardrails (PRD §1.2) ────────────────────────────────────

export const UNIT_ECONOMICS = {
  minPrice: 29.99,
  maxProductPlusShipping: 18,
  minNetMargin: 0.35,
  stripeFeeRate: 0.029,
  stripeFeeFixedCents: 0.3,
  breakEvenUnits: 3,
} as const;

export function stripeFee(amountUsd: number): number {
  return amountUsd * UNIT_ECONOMICS.stripeFeeRate + UNIT_ECONOMICS.stripeFeeFixedCents;
}

export interface UnitEconomicsInput {
  price: number;
  productCost: number;
  shippingCost: number;
}

export interface UnitEconomicsResult {
  netMargin: number;
  valid: boolean;
  violations: string[];
}

/**
 * Validates the PRD §1.2 guardrails:
 *   price ≥ $29.99 · product + shipping ≤ $18 · net margin ≥ ~35% after Stripe fees.
 */
export function evaluateUnitEconomics({
  price,
  productCost,
  shippingCost,
}: UnitEconomicsInput): UnitEconomicsResult {
  const violations: string[] = [];
  if (price < UNIT_ECONOMICS.minPrice) {
    violations.push(`price ${price} < min $${UNIT_ECONOMICS.minPrice}`);
  }
  const productPlusShipping = productCost + shippingCost;
  if (productPlusShipping > UNIT_ECONOMICS.maxProductPlusShipping) {
    violations.push(
      `product+shipping ${productPlusShipping} > $${UNIT_ECONOMICS.maxProductPlusShipping}`,
    );
  }
  const netMargin =
    (price - productCost - shippingCost - stripeFee(price)) / price;
  if (netMargin < UNIT_ECONOMICS.minNetMargin) {
    violations.push(`net margin ${netMargin.toFixed(3)} < ${UNIT_ECONOMICS.minNetMargin}`);
  }
  return {
    netMargin: Math.round(netMargin * 1000) / 1000,
    valid: violations.length === 0,
    violations,
  };
}

/** Break-even ≈ `UNIT_ECONOMICS.breakEvenUnits` units per store. */
export function breakEvenUnits(
  storeBuildCost: number,
  marginPerUnit: number,
): number {
  if (marginPerUnit <= 0) return Number.POSITIVE_INFINITY;
  return Math.ceil(storeBuildCost / marginPerUnit);
}
