import { describe, expect, test } from "bun:test";
import {
  DEFAULT_SCORING_WEIGHTS,
  type Order,
  type RefreshProposal,
  type Store,
  type Trend,
} from "@trendy/shared";
import { type KpiEvidence, recalibrateWeights } from "../outcome-loop.js";
import { isoWeekLabel, rescoreTrendForReassessment, runWeeklyReassessment } from "../reassess.js";
import type { OpsStore } from "../types.js";

function makeTrend(overrides: Partial<Trend> = {}): Trend {
  return {
    id: "trend-1",
    title: "pet owners holiday gift guide",
    slug: "pet-owners-holiday-gift-guide",
    category: "lifestyle",
    tags: ["pets"],
    source: "detected",
    geography: "WW",
    geography_detail: "",
    demographics: {},
    status: "approved",
    identification_date: "2026-08-01T00:00:00.000Z",
    score_velocity: 7,
    score_sensitivity: 6,
    score_competition: 5,
    score_sustainability: 6,
    total_score: 6.15,
    evaluation: {
      lifecycle: "ascending",
      potential: "standard",
      rationale: "r",
      velocity: { score: 7, rationale: "r" },
      sensitivity: { score: 6, rationale: "r" },
      competition: { score: 5, rationale: "r" },
      sustainability: { score: 6, rationale: "r" },
    },
    risk_copyright: 2,
    risk_political: 1,
    risk_adult: 1,
    risk_health: 3,
    risk_sensitivity: 6,
    risk_score: 6,
    risk_factors: [],
    fast_track: false,
    ...overrides,
  };
}

function makeLiveStore(overrides: Partial<Store> = {}): Store {
  return {
    id: "store-1",
    trend: "trend-1",
    name: "Field & Hearth",
    slug: "field-hearth",
    status: "live",
    selection: { asset_ids: [], product_ids: [], blog_ids: [], site_review: "" },
    refinements: [],
    checkout: { cart_ui: true },
    printful: { product_ids: [] },
    ...overrides,
  };
}

class MemoryOpsStore implements OpsStore {
  stores = new Map<string, Store>();
  trends = new Map<string, Trend>();
  orders = new Map<string, Order>();
  proposals = new Map<string, RefreshProposal>();
  nextId = 1;

  constructor() {
    this.trends.set("trend-1", makeTrend());
    this.stores.set("store-1", makeLiveStore());
  }

  async listStoresByStatusIn(statuses: string[]): Promise<Store[]> {
    return [...this.stores.values()].filter((s) => statuses.includes(s.status));
  }
  async getTrend(id: string): Promise<Trend | undefined> {
    return this.trends.get(id);
  }
  async listProductsByStore(): Promise<never[]> {
    return [];
  }
  async listBlogPostsByStore(): Promise<never[]> {
    return [];
  }
  async listOrdersByStore(storeId: string): Promise<Order[]> {
    return [...this.orders.values()].filter((o) => o.store === storeId);
  }
  async countCustomers(): Promise<number> {
    return 0;
  }
  async createRefreshProposal(data: RefreshProposal): Promise<RefreshProposal> {
    const record: RefreshProposal = { ...data, id: `rp${this.nextId++}` };
    this.proposals.set(record.id!, record);
    return record;
  }
  async findRefreshProposal(storeId: string, period: string): Promise<RefreshProposal | undefined> {
    return [...this.proposals.values()].find((p) => p.store === storeId && p.period === period);
  }
  async updateRefreshProposal(
    id: string,
    data: Partial<RefreshProposal>,
  ): Promise<RefreshProposal> {
    const existing = this.proposals.get(id)!;
    const updated = { ...existing, ...data };
    this.proposals.set(id, updated);
    return updated;
  }
  async listRefreshProposals(): Promise<RefreshProposal[]> {
    return [...this.proposals.values()];
  }
  async createAgentRun(): Promise<unknown> {
    return {};
  }
}

describe("trend reassessment (PRD §4.10.1)", () => {
  test("writes one suggest-only refresh proposal per live store + period", async () => {
    const store = new MemoryOpsStore();
    const report = await runWeeklyReassessment({ store, period: "2026-W32" });
    expect(report.proposals).toBe(1);
    expect(report.skipped).toBe(0);

    const proposal = store.proposals.get("rp1")!;
    expect(proposal.status).toBe("proposed");
    expect(proposal.period).toBe("2026-W32");
    expect(proposal.store).toBe("store-1");
    expect(proposal.trend).toBe("trend-1");
    // Suggest-only: the live store is untouched.
    expect(store.stores.get("store-1")?.status).toBe("live");

    // trend_evolution carries re-scored dimensions + risk + lifecycle.
    expect(proposal.trend_evolution?.total_score).toBeGreaterThanOrEqual(0);
    expect(proposal.trend_evolution?.risk_score).toBe(6);
    expect(proposal.trend_evolution?.lifecycle_delta).toBeTruthy();

    // 5 suggestion types incl. concept_sku with a low-res preview asset.
    const types = proposal.suggestions.map((s) => s.type);
    expect(types.sort()).toEqual(["blog", "brand", "concept_sku", "product", "store"]);
    const concept = proposal.suggestions.find((s) => s.type === "concept_sku")!;
    expect(concept.assets.length).toBe(1);
    expect(concept.assets[0]).toContain("images.unsplash.com");
  });

  test("is idempotent per (store, period)", async () => {
    const store = new MemoryOpsStore();
    await runWeeklyReassessment({ store, period: "2026-W32" });
    const report = await runWeeklyReassessment({ store, period: "2026-W32" });
    expect(report.proposals).toBe(0);
    expect(report.skipped).toBe(1);
  });

  test("re-scoring is deterministic and drifts with the seed", () => {
    const evolution = rescoreTrendForReassessment(makeTrend(), "abcd"); // length 4 % 3 = 1 → +1
    expect(evolution.scores.velocity).toBe(8); // 7 + 1
    const total = rescoreTrendForReassessment(makeTrend(), "abcd", DEFAULT_SCORING_WEIGHTS);
    expect(total.total_score).toBeGreaterThanOrEqual(0);
    expect(evolution.risk_score).toBe(6);
  });

  test("isoWeekLabel formats the period", () => {
    expect(isoWeekLabel(new Date("2026-08-08T12:00:00Z"))).toBe("2026-W32");
  });
});

describe("outcome loop recalibration (PRD §4.10)", () => {
  function evidence(overrides: Partial<KpiEvidence>): KpiEvidence {
    return {
      store: "s",
      trend: "t",
      orders: 0,
      revenue: 0,
      conversions: 0,
      dimensions: { velocity: 5, sensitivity: 5, competition: 5, sustainability: 5 },
      ...overrides,
    };
  }

  test("shifts weight toward the dimension that correlates with conversions", () => {
    const converting = [
      evidence({
        store: "a",
        conversions: 5,
        dimensions: { velocity: 9, sensitivity: 5, competition: 4, sustainability: 4 },
      }),
      evidence({
        store: "b",
        conversions: 3,
        dimensions: { velocity: 8, sensitivity: 6, competition: 5, sustainability: 5 },
      }),
    ];
    const nonConverting = [
      evidence({
        store: "c",
        conversions: 0,
        dimensions: { velocity: 3, sensitivity: 7, competition: 6, sustainability: 6 },
      }),
      evidence({
        store: "d",
        conversions: 0,
        dimensions: { velocity: 4, sensitivity: 6, competition: 5, sustainability: 7 },
      }),
    ];
    const result = recalibrateWeights([...converting, ...nonConverting]);
    expect(result.evidence.converting).toBe(2);
    expect(result.evidence.nonConverting).toBe(2);
    // velocity gained weight relative to the current default
    expect(result.weights.velocity).toBeGreaterThan(DEFAULT_SCORING_WEIGHTS.velocity);
    // weights still sum to 1
    const sum =
      result.weights.velocity +
      result.weights.sensitivity +
      result.weights.competition +
      result.weights.sustainability;
    expect(Math.abs(sum - 1)).toBeLessThan(0.01);
    expect(result.rationale).toContain("converting");
  });

  test("no evidence → weights unchanged", () => {
    const result = recalibrateWeights([]);
    expect(result.weights).toEqual(DEFAULT_SCORING_WEIGHTS);
    expect(result.rationale).toContain("No KPI evidence");
  });

  test("weights stay in [0.05, 1] and sum to 1 under extreme evidence", () => {
    const extreme = [
      evidence({
        store: "a",
        conversions: 9,
        dimensions: { velocity: 10, sensitivity: 1, competition: 1, sustainability: 1 },
      }),
      evidence({
        store: "b",
        conversions: 0,
        dimensions: { velocity: 1, sensitivity: 10, competition: 10, sustainability: 10 },
      }),
    ];
    const result = recalibrateWeights(extreme);
    for (const w of [
      result.weights.velocity,
      result.weights.sensitivity,
      result.weights.competition,
      result.weights.sustainability,
    ]) {
      expect(w).toBeGreaterThanOrEqual(0.05);
      expect(w).toBeLessThanOrEqual(1);
    }
    const sum =
      result.weights.velocity +
      result.weights.sensitivity +
      result.weights.competition +
      result.weights.sustainability;
    expect(Math.abs(sum - 1)).toBeLessThan(0.01);
  });
});
