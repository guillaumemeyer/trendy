/**
 * Detect + cluster stage (PRD §4.1): fetch signals from all enabled sources →
 * upsert signals (idempotent on `source_ref`) → cluster the newly created
 * signals → create candidate trends (status `identified`, dedup on `slug`).
 * Writes `detect` + `cluster` agent_runs rows.
 */

import { logger } from "@trendy/logging";
import {
  clusterSignals,
  deriveTrendTitle,
  isReservedSlug,
  type Signal,
  type SourcesEnabled,
  slugify,
} from "@trendy/shared";
import { detectSignals, type SourceFetchers } from "@trendy/trend-sources";
import type { DetectStageResult, TrendyStore } from "./types.js";

export interface DetectStageOptions {
  store: TrendyStore;
  fetchers?: SourceFetchers;
  sources?: Partial<SourcesEnabled>;
}

export async function runDetectStage(options: DetectStageOptions): Promise<DetectStageResult> {
  const { store, fetchers, sources } = options;
  const started = Date.now();

  const detection = await detectSignals({ sources, fetchers });

  // Idempotent upsert: only the *newly created* signals feed clustering, so a
  // re-run on the same day creates no duplicate trends (PRD §4.1 AC2).
  const signalsNew: Signal[] = [];
  for (const signal of detection.signals) {
    const { record, created } = await store.upsertSignal(signal);
    if (created) signalsNew.push(record);
  }

  const clusters = clusterSignals(signalsNew);
  let trendsCreated = 0;
  let trendsSkipped = 0;
  let fallback = 0;

  for (const cluster of clusters) {
    const title = deriveTrendTitle(cluster);
    // slugify guarantees a hook-valid slug (PRD §3.4); reserved storefront
    // paths fall back to a timestamped slug rather than aborting the run.
    let slug = slugify(title);
    if (!slug || isReservedSlug(slug)) slug = `trend-${Date.now()}-${fallback++}`;
    const existing = await store.findTrendBySlug(slug);

    if (existing) {
      trendsSkipped++;
      for (const signal of cluster.signals) {
        if (signal.id) await store.updateSignal(signal.id, { trend: existing.id });
      }
      continue;
    }

    const trend = await store.createTrend({
      title,
      slug,
      category: "",
      tags: [],
      source: "detected",
      status: "identified",
      identification_date: new Date().toISOString(),
      geography: "WW",
      geography_detail: "",
      demographics: {},
      risk_factors: [],
      fast_track: false,
    });
    trendsCreated++;
    for (const signal of cluster.signals) {
      if (signal.id) await store.updateSignal(signal.id, { trend: trend.id });
    }
  }

  // agent_runs.status is a select (pending|running|ok|failed): a detect run
  // that completed with degraded sources is still an "ok" run — the degraded
  // and errors lists are recorded in output for the ops view.
  const status = "ok";
  const agentRunIds: string[] = [];

  const detectRun = await store.createAgentRun({
    stage: "detect",
    status,
    output: {
      signals_fetched: detection.signals.length,
      signals_new: signalsNew.length,
      degraded: detection.degraded,
      errors: detection.errors,
    },
    duration_ms: Date.now() - started,
  });
  if (detectRun.id) agentRunIds.push(detectRun.id);

  const clusterRun = await store.createAgentRun({
    stage: "cluster",
    status: "ok",
    output: {
      clusters: clusters.length,
      trends_created: trendsCreated,
      trends_skipped: trendsSkipped,
    },
    duration_ms: Date.now() - started,
  });
  if (clusterRun.id) agentRunIds.push(clusterRun.id);

  logger.info(
    {
      fetched: detection.signals.length,
      newSignals: signalsNew.length,
      trendsCreated,
      trendsSkipped,
    },
    "detect stage complete",
  );

  return {
    ok: true,
    signalsFetched: detection.signals.length,
    signalsNew: signalsNew.length,
    clusters: clusters.length,
    trendsCreated,
    trendsSkipped,
    degraded: detection.degraded,
    errors: detection.errors,
    agentRunIds,
  };
}
