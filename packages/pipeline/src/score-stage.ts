/**
 * Score stage (PRD §4.2): for each `reported` trend, the agent scores the four
 * dimensions and five risk categories; the scoring engine (packages/shared)
 * computes `total_score` (weighted sum with settings weights), `risk_score`
 * (max), potential bucket, risk flag and fast-track. Persists everything and
 * advances `reported → scored`.
 */

import { logger } from "@trendy/logging";
import {
  advanceTrendStatus,
  bucketPotential,
  computeRiskScore,
  computeTotalScore,
  type DimensionScores,
  type Evaluation,
  isFastTrack,
  type RiskScores,
  type ScoringOutput,
  type ScoringWeights,
  type Trend,
  validateScoringOutput,
} from "@trendy/shared";
import { buildScorePrompt } from "./prompts.js";
import { formatZodError, runStageWithRetry } from "./retry.js";
import type { StageExecutor, StageRunResult, TrendyStore } from "./types.js";

export interface ScoreStageOptions {
  store: TrendyStore;
  executor: StageExecutor;
  trendIds?: string[];
  limit?: number;
}

export async function runScoreStage(options: ScoreStageOptions): Promise<StageRunResult> {
  const { store, executor } = options;
  const started = Date.now();

  const weights: ScoringWeights = await store.getScoringWeights();
  const candidates = await store.listTrendsByStatus("reported");
  const targets = (
    options.trendIds
      ? candidates.filter((t) => t.id && options.trendIds!.includes(t.id))
      : candidates
  ).slice(0, options.limit);

  const failed: string[] = [];
  let succeeded = 0;

  for (const trend of targets) {
    const signals = await store.listSignalsByTrend(trend.id ?? "");
    const prompt = buildScorePrompt(trend, signals, weights);
    const result = await runStageWithRetry(
      executor,
      "score",
      trend,
      prompt,
      ["scoring"],
      (data) => {
        const parsed = validateScoringOutput(data);
        return parsed.success
          ? { success: true }
          : { success: false, error: formatZodError(parsed.error) };
      },
    );

    if (!result.ok) {
      failed.push(trend.id ?? trend.slug);
      logger.warn({ trend: trend.slug, error: result.error }, "score stage failed for trend");
      continue;
    }

    const doc = result.data as ScoringOutput;
    const payload = buildScorePayload(doc, weights);
    const next = advanceTrendStatus(trend.status, "scored");
    await store.updateTrend(trend.id!, { ...payload, status: next });
    succeeded++;
  }

  const agentRun = await store.createAgentRun({
    stage: "score",
    status: failed.length === 0 ? "ok" : "failed",
    output: { trends_processed: targets.length, trends_scored: succeeded, failed, weights },
    error: failed.length > 0 ? `${failed.length} of ${targets.length} trends failed` : undefined,
    duration_ms: Date.now() - started,
  });

  logger.info({ processed: targets.length, succeeded, failed }, "score stage complete");
  return {
    ok: failed.length === 0,
    stage: "score",
    processed: targets.length,
    succeeded,
    failed,
    agentRunId: agentRun.id,
  };
}

/**
 * Combine agent judgment (dimension/risk scores + rationales) with the
 * deterministic scoring engine: weighted total, max risk, potential bucket,
 * risk flag and fast-track (PRD §4.2).
 */
export function buildScorePayload(doc: ScoringOutput, weights: ScoringWeights): Partial<Trend> {
  const dims: DimensionScores = {
    velocity: doc.evaluation.velocity.score,
    sensitivity: doc.evaluation.sensitivity.score,
    competition: doc.evaluation.competition.score,
    sustainability: doc.evaluation.sustainability.score,
  };
  const total = computeTotalScore(dims, weights);

  const risks: RiskScores = {
    copyright: doc.risk_evaluation.copyright.score,
    political: doc.risk_evaluation.political.score,
    adult: doc.risk_evaluation.adult.score,
    health: doc.risk_evaluation.health.score,
    sensitivity: doc.risk_evaluation.sensitivity.score,
  };
  const riskScore = computeRiskScore(risks);

  // Engine-owned fields override agent output for consistency (lifecycle stays
  // agent judgment; potential/flag derive from the computed scores).
  const evaluation: Evaluation = {
    ...doc.evaluation,
    lifecycle: doc.evaluation.lifecycle,
    potential: bucketPotential(total),
  };

  return {
    score_velocity: dims.velocity,
    score_sensitivity: dims.sensitivity,
    score_competition: dims.competition,
    score_sustainability: dims.sustainability,
    total_score: total,
    evaluation,
    risk_copyright: risks.copyright,
    risk_political: risks.political,
    risk_adult: risks.adult,
    risk_health: risks.health,
    risk_sensitivity: risks.sensitivity,
    risk_score: riskScore,
    risk_evaluation: { ...doc.risk_evaluation, flag: riskScore >= 7 },
    risk_factors: doc.risk_factors,
    fast_track: isFastTrack(evaluation),
  };
}
