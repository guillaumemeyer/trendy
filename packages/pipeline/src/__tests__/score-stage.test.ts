import { describe, expect, test } from "bun:test";
import { DEFAULT_SCORING_WEIGHTS, type Trend } from "@trendy/shared";
import { buildScoreFixture } from "../fixtures.js";
import { MemoryStore } from "../memory-store.js";
import { buildScorePayload, runScoreStage } from "../score-stage.js";
import type { StageContext, StageExecution, StageExecutor } from "../types.js";

function makeTrend(overrides: Partial<Trend> = {}): Trend {
  return {
    title: "pet owners holiday gift guide",
    slug: "pet-owners-holiday-gift-guide",
    category: "lifestyle",
    tags: [],
    source: "detected",
    geography: "WW",
    geography_detail: "",
    demographics: {},
    status: "reported",
    identification_date: "2026-08-08T00:00:00.000Z",
    report: {
      category: "lifestyle",
      tags: ["pets", "gifting"],
      signal: "fixture",
      issue: "fixture",
      interpretability: "high",
      rationale: "fixture",
      sustainability: "medium",
      vibe: "cozy",
      flags: {
        copyright: false,
        political: false,
        adult: false,
        health: false,
        sensitivity: false,
      },
    },
    ...overrides,
  } as Trend;
}

class FixtureScoreExecutor implements StageExecutor {
  async run(context: StageContext): Promise<StageExecution> {
    return { ok: true, data: buildScoreFixture(context.trend) };
  }
}

describe("score stage", () => {
  test("persists dimension scores, weighted total, risk max, fast-track; advances reported → scored", async () => {
    const store = new MemoryStore();
    const trend = await store.createTrend(makeTrend());
    const executor = new FixtureScoreExecutor();

    const result = await runScoreStage({ store, executor });

    expect(result.ok).toBe(true);
    expect(result.succeeded).toBe(1);

    const updated = store.trends.get(trend.id!);
    expect(updated?.status).toBe("scored");
    expect(updated?.score_velocity).toBe(7);
    expect(updated?.score_sensitivity).toBe(6);
    expect(updated?.score_competition).toBe(5);
    expect(updated?.score_sustainability).toBe(6);

    // weighted sum with default weights: 7*.35 + 6*.25 + 5*.2 + 6*.2 = 6.15
    expect(updated?.total_score).toBe(6.15);
    expect(updated?.evaluation?.potential).toBe("standard"); // >= 6
    expect(updated?.evaluation?.lifecycle).toBe("ascending");
    expect(updated?.fast_track).toBe(true); // ascending → build first

    // risk: max(2,1,1,3,6) = 6 → flag false
    expect(updated?.risk_copyright).toBe(2);
    expect(updated?.risk_sensitivity).toBe(6);
    expect(updated?.risk_score).toBe(6);
    expect(updated?.risk_evaluation?.flag).toBe(false);
    expect(updated?.risk_factors).toEqual([
      {
        category: "sensitivity",
        factor: "Emotional nuance",
        rationale: "Score 6 — review before aggressive marketing.",
      },
    ]);

    const run = store.agentRuns.find((r) => r.stage === "score");
    expect(run?.status).toBe("ok");
    expect(run?.output.weights).toEqual(DEFAULT_SCORING_WEIGHTS);
  });

  test("uses settings weights (not hardcoded) for total_score", async () => {
    const store = new MemoryStore();
    store.weights = { velocity: 0.5, sensitivity: 0.2, competition: 0.15, sustainability: 0.15 };
    const trend = await store.createTrend(makeTrend());
    const executor = new FixtureScoreExecutor();

    await runScoreStage({ store, executor });

    const updated = store.trends.get(trend.id!);
    // 7*.5 + 6*.2 + 5*.15 + 6*.15 = 6.35
    expect(updated?.total_score).toBe(6.35);
  });

  test("buildScorePayload computes the risk flag from the max category score", () => {
    const trend = makeTrend();
    const doc = buildScoreFixture(trend);
    const payload = buildScorePayload(doc, DEFAULT_SCORING_WEIGHTS);
    expect(payload.risk_score).toBe(6);
    expect(payload.risk_evaluation?.flag).toBe(false);

    const hot = {
      ...doc,
      risk_evaluation: { ...doc.risk_evaluation, sensitivity: { score: 8, rationale: "x" } },
    };
    const payloadHot = buildScorePayload(hot, DEFAULT_SCORING_WEIGHTS);
    expect(payloadHot.risk_score).toBe(8);
    expect(payloadHot.risk_evaluation?.flag).toBe(true);
  });
});
