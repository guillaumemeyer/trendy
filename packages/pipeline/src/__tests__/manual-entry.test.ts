import { describe, expect, test } from "bun:test";
import { FixtureStageExecutor } from "../executor.js";
import { createManualTrend, runManualEntryPipeline } from "../manual-entry.js";
import { MemoryStore } from "../memory-store.js";

describe("manual trend entry", () => {
  test("createManualTrend creates a manual identified trend with a slug", async () => {
    const store = new MemoryStore();
    const trend = await createManualTrend(store, {
      title: "Mini Indoor Greenhouses",
      category: "home",
      tags: ["plants", "decor"],
    });

    expect(trend.slug).toBe("mini-indoor-greenhouses");
    expect(trend.source).toBe("manual");
    expect(trend.status).toBe("identified");
    expect(trend.category).toBe("home");
    expect(store.trends.size).toBe(1);
  });

  test("createManualTrend rejects duplicate slugs", async () => {
    const store = new MemoryStore();
    await createManualTrend(store, { title: "Mini Indoor Greenhouses" });
    expect(createManualTrend(store, { title: "Mini Indoor Greenhouses!" })).rejects.toThrow(
      "already exists",
    );
  });

  test("runManualEntryPipeline flows report → score → analyze to ready", async () => {
    const store = new MemoryStore();
    const executor = new FixtureStageExecutor();

    const result = await runManualEntryPipeline(
      { title: "Mini Indoor Greenhouses", category: "home" },
      { store, executor },
    );

    expect(result.trend.status).toBe("ready");
    expect(result.trend.source).toBe("manual");
    expect(result.trend.report).toBeDefined();
    expect(result.trend.score_velocity).toBe(7);
    expect(result.trend.total_score).toBe(6.15);
    expect(result.trend.risk_score).toBe(6);
    expect(result.trend.analysis).toBeDefined();
    expect(result.trend.analysis?.geo_targets).toEqual(["US", "CA", "UK"]);

    expect(result.report.succeeded).toBe(1);
    expect(result.score.succeeded).toBe(1);
    expect(result.analyze.succeeded).toBe(1);

    // exactly one trend in the store (stages were scoped to this trend only)
    expect(store.trends.size).toBe(1);
    // agent_runs: report + score + analyze
    expect(store.agentRuns.map((r) => r.stage).sort()).toEqual(["analyze", "report", "score"]);
  });
});
