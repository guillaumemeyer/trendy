import { describe, expect, test } from "bun:test";
import type { Trend } from "@trendy/shared";
import { runAnalyzeStage } from "../analyze-stage.js";
import { buildAnalyzeFixture } from "../fixtures.js";
import { MemoryStore } from "../memory-store.js";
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
    status: "scored",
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
    score_velocity: 7,
    score_sensitivity: 6,
    score_competition: 5,
    score_sustainability: 6,
    total_score: 6.15,
    ...overrides,
  } as Trend;
}

class FixtureAnalyzeExecutor implements StageExecutor {
  async run(context: StageContext): Promise<StageExecution> {
    return { ok: true, data: buildAnalyzeFixture(context.trend) };
  }
}

/** First attempt returns malformed analysis (missing `market`), second valid. */
class RetryingAnalyzeExecutor implements StageExecutor {
  attempts = 0;
  feedbackSeen: string[] = [];

  async run(context: StageContext): Promise<StageExecution> {
    this.attempts++;
    if (context.feedback) this.feedbackSeen.push(context.feedback);
    if (this.attempts === 1) {
      return { ok: true, data: { geo_targets: ["US"], channel_targets: [] } }; // invalid
    }
    return { ok: true, data: buildAnalyzeFixture(context.trend) };
  }
}

describe("analyze stage", () => {
  test("persists the analysis and advances scored → analyzed → ready", async () => {
    const store = new MemoryStore();
    const trend = await store.createTrend(makeTrend());
    const executor = new FixtureAnalyzeExecutor();

    const result = await runAnalyzeStage({ store, executor });

    expect(result.ok).toBe(true);
    expect(result.succeeded).toBe(1);

    const updated = store.trends.get(trend.id!);
    expect(updated?.status).toBe("ready");
    expect(updated?.analysis).toBeDefined();
    expect(updated?.analysis?.geo_targets).toEqual(["US", "CA", "UK"]);
    expect(updated?.analysis?.market.method.toLowerCase()).toContain("fixture");

    const run = store.agentRuns.find((r) => r.stage === "analyze");
    expect(run?.status).toBe("ok");
    expect(run?.output.trends_analyzed).toBe(1);
  });

  test("retries with feedback when the first analysis fails validation", async () => {
    const store = new MemoryStore();
    await store.createTrend(makeTrend());
    const executor = new RetryingAnalyzeExecutor();

    const result = await runAnalyzeStage({ store, executor });

    expect(executor.attempts).toBe(2);
    expect(executor.feedbackSeen).toHaveLength(1);
    expect(executor.feedbackSeen[0]).toContain("market");
    expect(result.ok).toBe(true);
    expect(result.succeeded).toBe(1);
    expect(store.trends.get([...store.trends.keys()][0]!)?.status).toBe("ready");
  });

  test("leaves the trend in scored when analysis never validates", async () => {
    const store = new MemoryStore();
    const trend = await store.createTrend(makeTrend());
    const executor = {
      attempts: 0,
      async run(): Promise<StageExecution> {
        this.attempts++;
        return { ok: true, data: { geo_targets: [] } };
      },
    };

    const result = await runAnalyzeStage({ store, executor });

    expect(result.ok).toBe(false);
    expect(result.failed).toEqual([trend.id!]);
    expect(store.trends.get(trend.id!)?.status).toBe("scored");
    expect(store.trends.get(trend.id!)?.analysis).toBeUndefined();
  });
});
