/**
 * Rescore (PRD §4.2 AC2): after `settings.scoring.weights` changes, recompute
 * `total_score` for all `analyzed`+ trends with the new weights. Dimension
 * scores and risk are kept unchanged; potential bucket + evaluation rationale
 * are refreshed. Writes one `score` agent_runs row.
 */

import { bucketPotential, computeTotalScore, type ScoringWeights } from "@trendy/shared";
import type { RescoreResult, TrendyStore } from "./types.js";

export interface RescoreOptions {
  store: TrendyStore;
  /** Override weights (tests) — defaults to settings.scoring.weights. */
  weights?: ScoringWeights;
}

export async function rescoreTrends(options: RescoreOptions): Promise<RescoreResult> {
  const { store } = options;
  const weights = options.weights ?? (await store.getScoringWeights());

  const trends = await store.listTrendsByStatusIn(["analyzed", "ready", "approved"]);
  let rescored = 0;

  for (const trend of trends) {
    const dims = {
      velocity: trend.score_velocity ?? 0,
      sensitivity: trend.score_sensitivity ?? 0,
      competition: trend.score_competition ?? 0,
      sustainability: trend.score_sustainability ?? 0,
    };
    const total = computeTotalScore(dims, weights);

    const payload: Record<string, unknown> = { total_score: total };
    if (trend.evaluation) {
      payload.evaluation = {
        ...trend.evaluation,
        potential: bucketPotential(total),
        rationale: `${trend.evaluation.rationale} · rescored ${new Date().toISOString()} with weights ${JSON.stringify(weights)}`,
      };
    }
    await store.updateTrend(trend.id!, payload);
    rescored++;
  }

  await store.createAgentRun({
    stage: "score",
    status: "ok",
    output: { action: "rescore", rescored, weights },
    duration_ms: 0,
  });

  return { ok: true, rescored, weights };
}
