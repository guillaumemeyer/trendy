/**
 * M1 pipeline orchestrator (PRD §9.1.4): one entry point for "run detection
 * now" (detect → report → score → analyze) and for manual trend entry
 * (report → score → analyze on a single trend). Defaults to PocketBase
 * persistence + auto-selected executor (Hermes with XAI key, fixtures without).
 */

import type { SourcesEnabled } from "@trendy/shared";
import type { SourceFetchers } from "@trendy/trend-sources";
import { type AnalyzeStageOptions, runAnalyzeStage } from "./analyze-stage.js";
import { type DetectStageOptions, runDetectStage } from "./detect-stage.js";
import { createStageExecutor } from "./executor.js";
import { type ManualTrendInput, runManualEntryPipeline } from "./manual-entry.js";
import { type ReportStageOptions, runReportStage } from "./report-stage.js";
import { runScoreStage, type ScoreStageOptions } from "./score-stage.js";
import { PocketBaseTrendyStore } from "./store.js";
import type { DetectStageResult, StageExecutor, StageRunResult, TrendyStore } from "./types.js";

export interface M1PipelineOptions {
  store?: TrendyStore;
  executor?: StageExecutor;
  fetchers?: SourceFetchers;
  sources?: Partial<SourcesEnabled>;
  /** Manual entry mode: create this trend and run report→score→analyze. */
  manual?: ManualTrendInput;
}

export interface M1PipelineReport {
  detect?: DetectStageResult;
  report: StageRunResult;
  score: StageRunResult;
  analyze: StageRunResult;
  /** The final trend record (manual mode). */
  trend?: Awaited<ReturnType<typeof runManualEntryPipeline>>["trend"];
}

export async function runM1Pipeline(options: M1PipelineOptions = {}): Promise<M1PipelineReport> {
  const store = options.store ?? new PocketBaseTrendyStore();
  const executor = options.executor ?? createStageExecutor();

  if (options.manual) {
    const result = await runManualEntryPipeline(options.manual, { store, executor });
    return {
      report: result.report,
      score: result.score,
      analyze: result.analyze,
      trend: result.trend,
    };
  }

  const detect = await runDetectStage({
    store,
    fetchers: options.fetchers,
    sources: options.sources,
  });
  const report = await runReportStage({ store, executor });
  const score = await runScoreStage({ store, executor });
  const analyze = await runAnalyzeStage({ store, executor });
  return { detect, report, score, analyze };
}

export type { AnalyzeStageOptions, DetectStageOptions, ReportStageOptions, ScoreStageOptions };
