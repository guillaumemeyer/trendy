/**
 * Weekly trend reassessment (PRD §4.10.1): for every LIVE store, re-evaluate
 * the trend behind it on current data, re-score the dimensions + risk +
 * lifecycle, and write a SUGGEST-ONLY refresh proposal (`refresh_proposals`)
 * with low-res previews for new-concept suggestions. Nothing on a live store
 * changes until the operator approves — the proposal status machine
 * (`proposed → approved → applied | dismissed`) is enforced by pb_hooks.
 */

import { logger } from "@trendy/logging";
import {
  computeRiskScore,
  computeTotalScore,
  DEFAULT_SCORING_WEIGHTS,
  type RefreshProposal,
  type RefreshSuggestion,
  type ScoringWeights,
  type Store,
  type Trend,
  validateRefreshProposal,
} from "@trendy/shared";
import type { ReassessDeps, ReassessReport } from "./types.js";

export interface TrendEvolution {
  scores: Record<string, number>;
  total_score: number;
  risks: Record<string, number>;
  risk_score: number;
  lifecycle_delta: string;
  kpi_deltas: Record<string, number>;
}

/** ISO week label, e.g. `2026-W32` (PRD §4.10.1 `period`). */
export function isoWeekLabel(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Deterministic re-scoring of a live store's trend (fixture path, PRD §8). */
export function rescoreTrendForReassessment(
  trend: Trend,
  seed: string,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
): TrendEvolution {
  const drift = seed.length % 3; // 0 | 1 | 2 → mild upward drift
  const velocity = Math.min(10, (trend.score_velocity ?? 0) + drift);
  const scores = {
    velocity,
    sensitivity: trend.score_sensitivity ?? 0,
    competition: trend.score_competition ?? 0,
    sustainability: trend.score_sustainability ?? 0,
  };
  const risks = {
    copyright: trend.risk_copyright ?? 0,
    political: trend.risk_political ?? 0,
    adult: trend.risk_adult ?? 0,
    health: trend.risk_health ?? 0,
    sensitivity: trend.risk_sensitivity ?? 0,
  };
  const previous = trend.evaluation?.lifecycle ?? "ascending";
  const next = velocity >= 10 && previous === "ascending" ? "peaking" : previous;
  const lifecycleDelta = previous === next ? previous : `${previous} → ${next}`;
  return {
    scores,
    total_score: computeTotalScore(scores, weights),
    risks,
    risk_score: computeRiskScore(risks),
    lifecycle_delta: lifecycleDelta,
    kpi_deltas: {},
  };
}

function buildSuggestions(
  trend: Trend,
  store: Store,
  previewUrl: (seed: string) => string,
): RefreshSuggestion[] {
  const base = trend.title.toLowerCase();
  const seed = `${store.slug}-${trend.slug}`;
  const suggestions: RefreshSuggestion[] = [
    {
      type: "brand",
      summary: `Refresh brand copy around the current angle of "${base}"`,
      rationale: "Trend language drifts weekly; keep headlines aligned with today's framing.",
      assets: [],
    },
    {
      type: "store",
      summary: "Update the homepage hero for the coming season",
      rationale: "Seasonal hero refreshes lift CTR; current hero was built at launch.",
      assets: [],
    },
    {
      type: "blog",
      summary: `Publish a new post: "5 ways to wear ${base}"`,
      rationale: "Ongoing blog output keeps the store visible in search (3/week cadence).",
      assets: [],
    },
    {
      type: "product",
      summary: "Add a new color/size variant to the best-selling product",
      rationale: "Variant expansion captures demand without new print files.",
      assets: [],
    },
    {
      type: "concept_sku",
      summary: `New concept + SKU combo for "${base}"`,
      rationale: "Fresh creative tested against the trend; low-res preview only until approved.",
      assets: [previewUrl(`${seed}-concept`)],
    },
  ];
  return suggestions;
}

export async function runWeeklyReassessment(deps: ReassessDeps): Promise<ReassessReport> {
  const period = deps.period ?? isoWeekLabel();
  const previewUrl =
    deps.previewUrl ??
    ((seed: string) =>
      `https://images.unsplash.com/photo-${(Math.abs(hash(seed)) % 900_000_000) + 1500_000_000}?w=400&q=60`);
  const liveStores = await deps.store.listStoresByStatusIn(["live"]);
  const report: ReassessReport = {
    period,
    stores: liveStores.length,
    proposals: 0,
    skipped: 0,
    errors: [],
  };

  for (const store of liveStores) {
    try {
      const existing = await deps.store.findRefreshProposal(store.id!, period);
      if (existing) {
        report.skipped += 1;
        continue;
      }
      const trend = await deps.store.getTrend(store.trend);
      if (!trend) {
        report.errors.push({ store: store.slug, error: "trend not found" });
        continue;
      }
      const evolution = rescoreTrendForReassessment(trend, store.slug);
      const orders = await deps.store.listOrdersByStore(store.id!);
      evolution.kpi_deltas = {
        orders: orders.length,
        revenue:
          Math.round(orders.reduce((sum, o) => sum + (o.amounts?.total ?? 0), 0) * 100) / 100,
      };

      const proposal: RefreshProposal = {
        store: store.id!,
        trend: trend.id ?? store.trend,
        period,
        trend_evolution: evolution,
        suggestions: buildSuggestions(trend, store, previewUrl),
        status: "proposed",
      };
      const validated = validateRefreshProposal(proposal);
      if (!validated.success) {
        report.errors.push({ store: store.slug, error: "proposal failed validation" });
        continue;
      }
      await deps.store.createRefreshProposal(validated.data);
      report.proposals += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      report.errors.push({ store: store.slug, error: msg });
    }
  }

  logger.info(
    { period, proposals: report.proposals, skipped: report.skipped },
    "reassessment complete",
  );
  return report;
}

function hash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type { RefreshProposal, Store, Trend };
