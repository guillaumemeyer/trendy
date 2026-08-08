/**
 * @trendy/pipeline — Hermes stage runner (PRD §4.1–§4.3, §9.1.4).
 *
 * detect → cluster → report → score → analyze, all zod-validated, idempotent,
 * with agent_runs traceability and manual triggers. Pure orchestration over
 * the `TrendyStore` + `StageExecutor` seams (PocketBase in prod, in-memory +
 * fixtures in tests — PRD §8).
 */

export { runAnalyzeStage } from "./analyze-stage.js";
export { runDetectStage } from "./detect-stage.js";
export {
  createStageExecutor,
  extractJsonObject,
  FixtureStageExecutor,
  HermesStageExecutor,
} from "./executor.js";
export { createManualTrend, runManualEntryPipeline } from "./manual-entry.js";
export { runReportStage } from "./report-stage.js";
export { rescoreTrends } from "./rescore.js";
export { formatZodError, runStageWithRetry } from "./retry.js";
export type { M1PipelineOptions, M1PipelineReport } from "./runner.js";
export { runM1Pipeline } from "./runner.js";
export { buildScorePayload, runScoreStage } from "./score-stage.js";
export { PocketBaseTrendyStore, toIso } from "./store.js";
export * from "./types.js";
