/**
 * Manual trend entry (PRD §4.1 AC4, §4.4): `POST /api/trends` creates a trend
 * (source = manual) and runs it through report → score → analyze exactly like
 * a detected trend.
 */

import { type Geography, isReservedSlug, slugify, type Trend } from "@trendy/shared";
import { runAnalyzeStage } from "./analyze-stage.js";
import { createStageExecutor } from "./executor.js";
import { runReportStage } from "./report-stage.js";
import { runScoreStage } from "./score-stage.js";
import { PocketBaseTrendyStore } from "./store.js";
import type { StageExecutor, StageRunResult, TrendyStore } from "./types.js";

export interface ManualTrendInput {
  title: string;
  category?: string;
  tags?: string[];
  geography?: Geography;
  geography_detail?: string;
  demographics?: Record<string, unknown>;
}

export async function createManualTrend(
  store: TrendyStore,
  input: ManualTrendInput,
): Promise<Trend> {
  let slug = slugify(input.title);
  if (!slug) {
    throw new Error("Manual trend title did not produce a valid slug");
  }
  // Reserved storefront paths (e.g. a title of "Admin") get a suffix so the
  // pb_hooks slug guard (PRD §3.4) still accepts the record.
  if (isReservedSlug(slug)) {
    slug = `${slug}-trend`;
  }
  if (await store.findTrendBySlug(slug)) {
    throw new Error(`A trend with slug '${slug}' already exists`);
  }
  return store.createTrend({
    title: input.title,
    slug,
    category: input.category ?? "",
    tags: input.tags ?? [],
    source: "manual",
    status: "identified",
    identification_date: new Date().toISOString(),
    geography: input.geography ?? "WW",
    geography_detail: input.geography_detail ?? "",
    demographics: input.demographics ?? {},
    risk_factors: [],
    fast_track: false,
  });
}

export interface ManualEntryPipelineOptions {
  store?: TrendyStore;
  executor?: StageExecutor;
}

export interface ManualEntryPipelineResult {
  trend: Trend;
  report: StageRunResult;
  score: StageRunResult;
  analyze: StageRunResult;
}

export async function runManualEntryPipeline(
  input: ManualTrendInput,
  options: ManualEntryPipelineOptions = {},
): Promise<ManualEntryPipelineResult> {
  const store = options.store ?? new PocketBaseTrendyStore();
  const executor = options.executor ?? createStageExecutor();

  const trend = await createManualTrend(store, input);
  const trendIds = trend.id ? [trend.id] : [];

  const report = await runReportStage({ store, executor, trendIds });
  const score = await runScoreStage({ store, executor, trendIds });
  const analyze = await runAnalyzeStage({ store, executor, trendIds });

  const final = trend.id ? await store.findTrendBySlug(trend.slug) : undefined;
  if (!final) {
    throw new Error(`Manual trend '${trend.slug}' was not found after the pipeline`);
  }
  return { trend: final, report, score, analyze };
}
