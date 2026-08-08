import { describe, expect, test } from "bun:test";
import type { Trend } from "@trendy/shared";
import { buildReportFixture } from "../fixtures.js";
import { MemoryStore } from "../memory-store.js";
import { runReportStage } from "../report-stage.js";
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
    status: "identified",
    identification_date: "2026-08-08T00:00:00.000Z",
    ...overrides,
  } as Trend;
}

/** Fake executor: returns invalid documents on the first attempt(s), then valid. */
class FlakyExecutor implements StageExecutor {
  attempts = 0;
  feedbackSeen: string[] = [];

  constructor(private readonly invalidAttempts = 1) {}

  async run(context: StageContext): Promise<StageExecution> {
    this.attempts++;
    if (context.feedback) this.feedbackSeen.push(context.feedback);
    if (this.attempts <= this.invalidAttempts) {
      // Invalid TrendReport: missing required `flags` etc.
      return { ok: true, data: { category: "fashion", tags: [] } };
    }
    return { ok: true, data: buildReportFixture(context.trend) };
  }
}

describe("report stage", () => {
  test("persists a validated report and advances identified → reported", async () => {
    const store = new MemoryStore();
    const trend = await store.createTrend(makeTrend());
    const executor = new FlakyExecutor(0);

    const result = await runReportStage({ store, executor });

    expect(result.ok).toBe(true);
    expect(result.processed).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(result.failed).toEqual([]);
    expect(result.agentRunId).toBeDefined();

    const updated = store.trends.get(trend.id!);
    expect(updated?.status).toBe("reported");
    expect(updated?.report).toBeDefined();
    expect(updated?.report?.category).toBe("lifestyle");
    expect(updated?.report?.flags).toEqual({
      copyright: false,
      political: false,
      adult: false,
      health: false,
      sensitivity: false,
    });

    const run = store.agentRuns.find((r) => r.stage === "report");
    expect(run?.status).toBe("ok");
    expect(run?.output.trends_reported).toBe(1);
  });

  test("retries with feedback when the first output fails validation", async () => {
    const store = new MemoryStore();
    await store.createTrend(makeTrend());
    const executor = new FlakyExecutor(1);

    const result = await runReportStage({ store, executor });

    expect(executor.attempts).toBe(2);
    expect(executor.feedbackSeen).toHaveLength(1);
    expect(executor.feedbackSeen[0]).toContain("flags");
    expect(result.ok).toBe(true);
    expect(result.succeeded).toBe(1);
  });

  test("keeps the trend in identified when all attempts fail", async () => {
    const store = new MemoryStore();
    const trend = await store.createTrend(makeTrend());
    const executor = new FlakyExecutor(10); // never valid

    const result = await runReportStage({ store, executor });

    expect(result.ok).toBe(false);
    expect(result.failed).toEqual([trend.id!]);
    expect(store.trends.get(trend.id!)?.status).toBe("identified");
    expect(store.trends.get(trend.id!)?.report).toBeUndefined();

    const run = store.agentRuns.find((r) => r.stage === "report");
    expect(run?.status).toBe("failed");
    expect(run?.output.failed).toEqual([trend.id!]);
    expect(run?.error).toContain("1 of 1");
  });

  test("skips trends that are not in identified status", async () => {
    const store = new MemoryStore();
    await store.createTrend(makeTrend({ status: "ready" }));
    const executor = new FlakyExecutor(0);

    const result = await runReportStage({ store, executor });

    expect(result.processed).toBe(0);
    expect(result.succeeded).toBe(0);
    expect(executor.attempts).toBe(0);
  });
});
