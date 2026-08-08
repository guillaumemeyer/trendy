/**
 * Analyze stage (PRD §4.3): for each `scored` trend, produce the marketing
 * analysis via the marketing-analysis skill, zod-validate it (retry-with-
 * feedback), persist it and advance `scored → analyzed → ready` so the trend
 * is ready for operator triage.
 */

import { logger } from "@trendy/logging";
import {
  advanceTrendStatus,
  type MarketingAnalysis,
  validateMarketingAnalysis,
} from "@trendy/shared";
import { buildAnalyzePrompt } from "./prompts.js";
import { formatZodError, runStageWithRetry } from "./retry.js";
import type { StageExecutor, StageRunResult, TrendyStore } from "./types.js";

export interface AnalyzeStageOptions {
  store: TrendyStore;
  executor: StageExecutor;
  trendIds?: string[];
  limit?: number;
}

export async function runAnalyzeStage(options: AnalyzeStageOptions): Promise<StageRunResult> {
  const { store, executor } = options;
  const started = Date.now();

  const candidates = await store.listTrendsByStatus("scored");
  const targets = (
    options.trendIds
      ? candidates.filter((t) => t.id && options.trendIds!.includes(t.id))
      : candidates
  ).slice(0, options.limit);

  const failed: string[] = [];
  let succeeded = 0;

  for (const trend of targets) {
    const prompt = buildAnalyzePrompt(trend);
    const result = await runStageWithRetry(
      executor,
      "analyze",
      trend,
      prompt,
      ["marketing-analysis"],
      (data) => {
        const parsed = validateMarketingAnalysis(data);
        return parsed.success
          ? { success: true }
          : { success: false, error: formatZodError(parsed.error) };
      },
    );

    if (!result.ok) {
      failed.push(trend.id ?? trend.slug);
      logger.warn({ trend: trend.slug, error: result.error }, "analyze stage failed for trend");
      continue;
    }

    const analysis = result.data as MarketingAnalysis;
    // scored → analyzed (document written) → ready (awaiting operator triage).
    const mid = advanceTrendStatus(trend.status, "analyzed");
    const next = advanceTrendStatus(mid, "ready");
    await store.updateTrend(trend.id!, { analysis, status: next });
    succeeded++;
  }

  const agentRun = await store.createAgentRun({
    stage: "analyze",
    status: failed.length === 0 ? "ok" : "failed",
    output: { trends_processed: targets.length, trends_analyzed: succeeded, failed },
    error: failed.length > 0 ? `${failed.length} of ${targets.length} trends failed` : undefined,
    duration_ms: Date.now() - started,
  });

  logger.info({ processed: targets.length, succeeded, failed }, "analyze stage complete");
  return {
    ok: failed.length === 0,
    stage: "analyze",
    processed: targets.length,
    succeeded,
    failed,
    agentRunId: agentRun.id,
  };
}
