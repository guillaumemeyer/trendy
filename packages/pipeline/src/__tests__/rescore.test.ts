import { describe, expect, test } from "bun:test";
import type { Trend } from "@trendy/shared";
import { MemoryStore } from "../memory-store.js";
import { rescoreTrends } from "../rescore.js";

function makeTrend(status: Trend["status"], overrides: Partial<Trend> = {}): Trend {
  return {
    title: `trend-${status}`,
    slug: `trend-${status}`,
    category: "lifestyle",
    tags: [],
    source: "detected",
    geography: "WW",
    geography_detail: "",
    demographics: {},
    status,
    identification_date: "2026-08-08T00:00:00.000Z",
    score_velocity: 7,
    score_sensitivity: 6,
    score_competition: 5,
    score_sustainability: 6,
    total_score: 6.15,
    evaluation: {
      velocity: { score: 7, rationale: "v" },
      sensitivity: { score: 6, rationale: "s" },
      competition: { score: 5, rationale: "c" },
      sustainability: { score: 6, rationale: "su" },
      potential: "standard",
      lifecycle: "ascending",
      rationale: "initial",
    },
    ...overrides,
  } as Trend;
}

describe("rescoreTrends", () => {
  test("recomputes total_score for analyzed+ trends with the new weights; leaves others untouched", async () => {
    const store = new MemoryStore();
    const ready = await store.createTrend(makeTrend("ready"));
    const approved = await store.createTrend(makeTrend("approved"));
    const analyzed = await store.createTrend(makeTrend("analyzed"));
    const scored = await store.createTrend(makeTrend("scored"));
    const identified = await store.createTrend(makeTrend("identified"));

    const newWeights = { velocity: 0.5, sensitivity: 0.2, competition: 0.15, sustainability: 0.15 };
    const result = await rescoreTrends({ store, weights: newWeights });

    expect(result.ok).toBe(true);
    expect(result.rescored).toBe(3); // analyzed, ready, approved

    // 7*.5 + 6*.2 + 5*.15 + 6*.15 = 6.35
    expect(store.trends.get(ready.id!)?.total_score).toBe(6.35);
    expect(store.trends.get(approved.id!)?.total_score).toBe(6.35);
    expect(store.trends.get(analyzed.id!)?.total_score).toBe(6.35);

    // dimension scores and risk unchanged
    expect(store.trends.get(ready.id!)?.score_velocity).toBe(7);
    expect(store.trends.get(ready.id!)?.evaluation?.velocity.score).toBe(7);

    // potential bucket refreshed from the new total (6.35 → standard)
    expect(store.trends.get(ready.id!)?.evaluation?.potential).toBe("standard");

    // evaluation rationale annotated with the rescore
    expect(store.trends.get(ready.id!)?.evaluation?.rationale).toContain("rescored");
    expect(store.trends.get(ready.id!)?.evaluation?.rationale).toContain("0.5");

    // below `analyzed` untouched
    expect(store.trends.get(scored.id!)?.total_score).toBe(6.15);
    expect(store.trends.get(identified.id!)?.total_score).toBe(6.15);

    // agent_runs row recorded
    const run = store.agentRuns.find((r) => r.stage === "score");
    expect(run?.output.action).toBe("rescore");
    expect(run?.output.rescored).toBe(3);
  });

  test("total_score crosses into a new potential bucket when weights change", async () => {
    const store = new MemoryStore();
    const ready = await store.createTrend(makeTrend("ready"));
    const heavy = { velocity: 1, sensitivity: 0, competition: 0, sustainability: 0 };
    await rescoreTrends({ store, weights: heavy });

    // total = 7 → potential "standard" still (>= 6); use an 8+ dimension trend for hi_po
    expect(store.trends.get(ready.id!)?.total_score).toBe(7);
    expect(store.trends.get(ready.id!)?.evaluation?.potential).toBe("standard");

    const hiPo = await store.createTrend(
      makeTrend("ready", { slug: "hi-po", title: "hi-po", score_velocity: 10 }),
    );
    await rescoreTrends({ store, weights: heavy });
    expect(store.trends.get(hiPo.id!)?.total_score).toBe(10);
    expect(store.trends.get(hiPo.id!)?.evaluation?.potential).toBe("hi_po");
  });
});
