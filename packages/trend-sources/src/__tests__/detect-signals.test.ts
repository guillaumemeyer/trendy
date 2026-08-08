import { describe, expect, test } from "bun:test";
import type { Signal } from "@trendy/shared";
import { detectSignals, type SourceFetchers } from "../index.js";

const NOW = "2026-08-08T00:00:00.000Z";

function sig(source: string, title: string): Signal {
  return {
    source: source as Signal["source"],
    source_ref: `${source}:${title}`,
    title,
    detected_at: NOW,
  };
}

describe("detectSignals", () => {
  test("merges signals from all enabled sources", async () => {
    const fetchers: SourceFetchers = {
      google_news: async () => ({ ok: true, signals: [sig("google_news", "a")] }),
      serpapi_trends: async () => ({ ok: true, signals: [sig("serpapi_trends", "b")] }),
      x_trends: async () => ({ ok: true, signals: [sig("x_trends", "c")] }),
      external_events: async () => ({ ok: true, signals: [sig("external_events", "d")] }),
    };
    const result = await detectSignals({ fetchers });
    expect(result.ok).toBe(true);
    expect(result.signals).toHaveLength(4);
    expect(result.degraded).toEqual([]);
  });

  test("records skipped sources as degraded and keeps the rest", async () => {
    const fetchers: SourceFetchers = {
      google_news: async () => ({ ok: true, signals: [sig("google_news", "a")] }),
      serpapi_trends: async () => ({ ok: false, skipped: true, signals: [], error: "no key" }),
      x_trends: async () => ({ ok: true, signals: [] }),
      external_events: async () => ({ ok: true, signals: [] }),
    };
    const result = await detectSignals({ fetchers });
    expect(result.ok).toBe(true);
    expect(result.signals).toHaveLength(1);
    expect(result.degraded).toEqual(["serpapi_trends"]);
  });

  test("a failing source is reported as an error and degraded", async () => {
    const fetchers: SourceFetchers = {
      google_news: async () => ({ ok: false, signals: [], error: "Google News RSS HTTP 500" }),
      external_events: async () => ({ ok: true, signals: [] }),
    };
    const result = await detectSignals({
      fetchers,
      sources: { serpapi_trends: false, x_trends: false },
    });
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([{ source: "google_news", error: "Google News RSS HTTP 500" }]);
    // failing source + disabled sources are all reported as degraded
    expect(result.degraded).toEqual(["google_news", "serpapi_trends", "x_trends"]);
  });

  test("disabled sources are skipped entirely", async () => {
    const fetchers: SourceFetchers = {
      google_news: async () => ({ ok: true, signals: [sig("google_news", "a")] }),
    };
    const result = await detectSignals({
      fetchers,
      sources: { serpapi_trends: false, x_trends: false, external_events: false },
    });
    expect(result.ok).toBe(true);
    expect(result.signals).toHaveLength(1);
    expect(result.degraded).toEqual(["serpapi_trends", "x_trends", "external_events"]);
  });
});
