/**
 * Weighted creative concept scorer (PRD §2.2 / M2 asset evaluation).
 * The LLM supplies criterion scores 1–10; this package applies fixed weights
 * (default or preset) and returns a weighted overall score + keep decision.
 */

export const EVALUATION_CRITERIA = [
  "originality",
  "surprise",
  "idea_diversity",
  "brand_fit",
  "persuasiveness",
  "performance_potential",
  "style_polish",
] as const;

export type EvaluationCriterion = (typeof EVALUATION_CRITERIA)[number];

export type CriterionScores = Record<EvaluationCriterion, number>;

export type EvaluationWeights = Record<EvaluationCriterion, number>;

/** Default weights (sum to 1.0). */
export const DEFAULT_EVALUATION_WEIGHTS: EvaluationWeights = {
  originality: 0.2,
  surprise: 0.15,
  idea_diversity: 0.1,
  brand_fit: 0.15,
  persuasiveness: 0.15,
  performance_potential: 0.15,
  style_polish: 0.1,
};

export type EvaluationPreset = "default" | "viral" | "performance" | "brand";

export const EVALUATION_PRESETS: Record<EvaluationPreset, EvaluationWeights> = {
  default: DEFAULT_EVALUATION_WEIGHTS,
  viral: {
    originality: 0.28,
    surprise: 0.22,
    idea_diversity: 0.12,
    brand_fit: 0.1,
    persuasiveness: 0.1,
    performance_potential: 0.1,
    style_polish: 0.08,
  },
  performance: {
    originality: 0.1,
    surprise: 0.08,
    idea_diversity: 0.07,
    brand_fit: 0.15,
    persuasiveness: 0.25,
    performance_potential: 0.25,
    style_polish: 0.1,
  },
  brand: {
    originality: 0.1,
    surprise: 0.08,
    idea_diversity: 0.07,
    brand_fit: 0.3,
    persuasiveness: 0.12,
    performance_potential: 0.1,
    style_polish: 0.23,
  },
};

export type ScoreConceptInput = {
  scores: CriterionScores;
  weights?: EvaluationWeights;
  /** Drop the concept when weighted overall < this (default 6.0). */
  keepThreshold?: number;
};

export type ScoreConceptResult = {
  scores: CriterionScores;
  weights: EvaluationWeights;
  weighted_overall_score: number;
  keep: boolean;
};

function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.min(10, Math.max(1, n));
}

function normalizeWeights(weights: EvaluationWeights): EvaluationWeights {
  let sum = 0;
  for (const k of EVALUATION_CRITERIA) sum += weights[k];
  if (sum <= 0) return { ...DEFAULT_EVALUATION_WEIGHTS };
  if (Math.abs(sum - 1) < 1e-9) return weights;
  const out = { ...weights };
  for (const k of EVALUATION_CRITERIA) out[k] = weights[k] / sum;
  return out;
}

export function getEvaluationWeights(preset: EvaluationPreset = "default"): EvaluationWeights {
  return { ...EVALUATION_PRESETS[preset] };
}

/** Compute the weighted overall score from 1–10 criterion scores. */
export function scoreConcept(input: ScoreConceptInput): ScoreConceptResult {
  const weights = normalizeWeights(input.weights ?? DEFAULT_EVALUATION_WEIGHTS);
  const scores = {} as CriterionScores;
  let overall = 0;
  for (const k of EVALUATION_CRITERIA) {
    const s = clampScore(input.scores[k] ?? 1);
    scores[k] = s;
    overall += s * weights[k];
  }
  overall = Math.round(overall * 100) / 100;
  const threshold = input.keepThreshold ?? 6.0;
  return { scores, weights, weighted_overall_score: overall, keep: overall >= threshold };
}

export function rankConcepts(
  concepts: Array<{ id: string; scores: CriterionScores }>,
  weights?: EvaluationWeights,
): Array<{ id: string; result: ScoreConceptResult }> {
  return concepts
    .map((c) => ({ id: c.id, result: scoreConcept({ scores: c.scores, weights }) }))
    .sort((a, b) => b.result.weighted_overall_score - a.result.weighted_overall_score);
}
