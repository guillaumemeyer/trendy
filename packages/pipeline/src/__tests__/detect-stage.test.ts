import { describe, expect, test } from "bun:test";
import type { Signal } from "@trendy/shared";
import type { SourceFetchers } from "@trendy/trend-sources";
import { runDetectStage } from "../detect-stage.js";
import { MemoryStore } from "../memory-store.js";

const NOW = "2026-08-08T00:00:00.000Z";

function signal(source: string, title: string, url: string): Signal {
  return {
    source: source as Signal["source"],
    source_ref: `${source}:${url}`,
    title,
    url,
    detected_at: NOW,
  };
}

function petGiftsFetchers(): SourceFetchers {
  return {
    google_news: async () => ({
      ok: true,
      signals: [
        signal("google_news", "pet owners holiday gift guide", "https://news.example.com/1"),
        signal("google_news", "pet owners gift guide picks", "https://news.example.com/2"),
        signal("google_news", "summer travel destinations top", "https://news.example.com/3"),
      ],
    }),
    serpapi_trends: async () => ({
      ok: false,
      skipped: true,
      signals: [],
      error: "SERPAPI_API_KEY not configured",
    }),
    x_trends: async () => ({
      ok: false,
      skipped: true,
      signals: [],
      error: "X_API_KEY not configured",
    }),
    external_events: async () => ({ ok: true, signals: [] }),
  };
}

describe("detect stage", () => {
  test("upserts signals, clusters new ones and creates identified trends", async () => {
    const store = new MemoryStore();
    const result = await runDetectStage({ store, fetchers: petGiftsFetchers() });

    expect(result.ok).toBe(true);
    expect(result.signalsFetched).toBe(3);
    expect(result.signalsNew).toBe(3);
    expect(result.clusters).toBe(2); // pet-gifts cluster + summer-travel singleton
    expect(result.trendsCreated).toBe(2);
    expect(result.degraded).toEqual(["serpapi_trends", "x_trends"]);
    expect(result.errors).toEqual([]);
    expect(result.agentRunIds).toHaveLength(2);

    // Trends persisted as `identified` with linked signals.
    const trends = [...store.trends.values()];
    expect(trends).toHaveLength(2);
    for (const trend of trends) {
      expect(trend.status).toBe("identified");
      expect(trend.source).toBe("detected");
    }
    const petTrend = trends.find((t) => t.slug === "pet-owners-holiday-gift-guide");
    expect(petTrend).toBeDefined();
    const linked = await store.listSignalsByTrend(petTrend!.id!);
    expect(linked).toHaveLength(2);
    expect(linked.map((s) => s.source_ref).sort()).toEqual([
      "google_news:https://news.example.com/1",
      "google_news:https://news.example.com/2",
    ]);

    // agent_runs: detect + cluster rows.
    expect(store.agentRuns.map((r) => r.stage).sort()).toEqual(["cluster", "detect"]);
    const detectRun = store.agentRuns.find((r) => r.stage === "detect");
    expect(detectRun?.status).toBe("ok"); // completed run; degraded sources in output
    expect(detectRun?.output.degraded).toEqual(["serpapi_trends", "x_trends"]);
  });

  test("is idempotent: re-running creates no duplicate signals or trends", async () => {
    const store = new MemoryStore();
    const fetchers = petGiftsFetchers();

    const first = await runDetectStage({ store, fetchers });
    expect(first.trendsCreated).toBe(2);

    const second = await runDetectStage({ store, fetchers });
    expect(second.signalsFetched).toBe(3);
    expect(second.signalsNew).toBe(0);
    expect(second.clusters).toBe(0);
    expect(second.trendsCreated).toBe(0);
    expect(second.trendsSkipped).toBe(0);
    expect(store.trends.size).toBe(2);
    expect(store.signals.size).toBe(3);
  });

  test("a fully degraded run still completes (empty valid run)", async () => {
    const store = new MemoryStore();
    const fetchers: SourceFetchers = {
      google_news: async () => ({ ok: false, skipped: true, signals: [], error: "no" }),
      serpapi_trends: async () => ({ ok: false, skipped: true, signals: [], error: "no" }),
      x_trends: async () => ({ ok: false, skipped: true, signals: [], error: "no" }),
      external_events: async () => ({ ok: false, skipped: true, signals: [], error: "no" }),
    };
    const result = await runDetectStage({ store, fetchers });

    expect(result.ok).toBe(true);
    expect(result.signalsFetched).toBe(0);
    expect(result.trendsCreated).toBe(0);
    expect(result.degraded).toHaveLength(4);
    expect(store.agentRuns).toHaveLength(2);
  });

  test("a title that slugifies to a reserved storefront path falls back to a timestamped slug", async () => {
    const store = new MemoryStore();
    const fetchers: SourceFetchers = {
      google_news: async () => ({
        ok: true,
        signals: [signal("google_news", "Admin", "https://news.example.com/admin")],
      }),
      serpapi_trends: async () => ({ ok: false, skipped: true, signals: [], error: "no" }),
      x_trends: async () => ({ ok: false, skipped: true, signals: [], error: "no" }),
      external_events: async () => ({ ok: true, signals: [] }),
    };
    const result = await runDetectStage({ store, fetchers });

    expect(result.ok).toBe(true);
    expect(result.trendsCreated).toBe(1);
    const trend = [...store.trends.values()][0];
    expect(trend?.slug).toMatch(/^trend-\d+-\d+$/);
    expect(trend?.slug).not.toBe("admin");
  });
});
