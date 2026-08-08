/**
 * Report stage (PRD §4.1): for each `identified` trend, produce the Trend
 * Report via the trendy-detection skill, zod-validate it (retry-with-feedback),
 * persist it and advance `identified → reported`.
 */

import { logger } from "@trendy/logging";
import { advanceTrendStatus, type TrendReport, validateTrendReport } from "@trendy/shared";
import { buildReportPrompt } from "./prompts.js";
import { formatZodError, runStageWithRetry } from "./retry.js";
import type { StageExecutor, StageRunResult, TrendyStore } from "./types.js";

export interface ReportStageOptions {
  store: TrendyStore;
  executor: StageExecutor;
  /** Only process these trend ids (manual-entry path). */
  trendIds?: string[];
  /** Cap on the number of trends processed per run. */
  limit?: number;
}

export async function runReportStage(options: ReportStageOptions): Promise<StageRunResult> {
  const { store, executor } = options;
  const started = Date.now();

  const candidates = await store.listTrendsByStatus("identified");
  const targets = (
    options.trendIds
      ? candidates.filter((t) => t.id && options.trendIds!.includes(t.id))
      : candidates
  ).slice(0, options.limit);

  const failed: string[] = [];
  let succeeded = 0;

  for (const trend of targets) {
    const signals = await store.listSignalsByTrend(trend.id ?? "");
    const prompt = buildReportPrompt(trend, signals);
    const result = await runStageWithRetry(
      executor,
      "report",
      trend,
      prompt,
      ["trendy-detection"],
      (data) => {
        const parsed = validateTrendReport(data);
        return parsed.success
          ? { success: true }
          : { success: false, error: formatZodError(parsed.error) };
      },
    );

    if (!result.ok) {
      failed.push(trend.id ?? trend.slug);
      logger.warn({ trend: trend.slug, error: result.error }, "report stage failed for trend");
      continue;
    }

    const report = result.data as TrendReport;
    const next = advanceTrendStatus(trend.status, "reported");
    await store.updateTrend(trend.id!, { report, status: next });
    succeeded++;
  }

  const agentRun = await store.createAgentRun({
    stage: "report",
    status: failed.length === 0 ? "ok" : "failed",
    output: { trends_processed: targets.length, trends_reported: succeeded, failed },
    error: failed.length > 0 ? `${failed.length} of ${targets.length} trends failed` : undefined,
    duration_ms: Date.now() - started,
  });

  logger.info({ processed: targets.length, succeeded, failed }, "report stage complete");
  return {
    ok: failed.length === 0,
    stage: "report",
    processed: targets.length,
    succeeded,
    failed,
    agentRunId: agentRun.id,
  };
}
