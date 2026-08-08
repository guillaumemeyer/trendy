/**
 * X API v2 trends source (PRD §4.1, §6.8). Bearer auth; graceful skip without
 * `X_API_KEY`. Budget-aware: free sources remain primary.
 */

import { logger } from "@trendy/logging";
import type { Signal, SignalSource } from "@trendy/shared";
import { buildSourceRef } from "@trendy/shared";

const X_TRENDS_BASE = "https://api.x.com/2";

export interface XTrendsOptions {
  apiKey?: string;
  /** WOEID for the trends location (1 = worldwide). */
  woeid?: number;
  limit?: number;
}

export interface XTrendsResult {
  ok: boolean;
  skipped?: boolean;
  signals: Signal[];
  error?: string;
}

export async function fetchXTrendsSignals(options: XTrendsOptions = {}): Promise<XTrendsResult> {
  const apiKey = options.apiKey ?? process.env.X_API_KEY ?? "";
  if (!apiKey) {
    return { ok: false, skipped: true, signals: [], error: "X_API_KEY not configured" };
  }
  try {
    const res = await fetch(
      `${X_TRENDS_BASE}/trends/by/woeid/${options.woeid ?? 1}?expansions=geo`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) {
      return { ok: false, signals: [], error: `X API HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      data?: Array<{ trends?: Array<{ name?: string; tweet_volume?: number }> }>;
    };
    const trends = data.data?.[0]?.trends ?? [];
    const now = new Date().toISOString();
    const signals: Signal[] = trends
      .filter((t) => t.name && !t.name.startsWith("#"))
      .slice(0, options.limit ?? 20)
      .map((t) => ({
        source: "x_trends" as SignalSource,
        source_ref: buildSourceRef({ source: "x_trends", title: t.name ?? "" }),
        title: t.name ?? "",
        volume: t.tweet_volume,
        detected_at: now,
      }));
    logger.info({ count: signals.length }, "X trends signals fetched");
    return { ok: true, signals };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ error: msg }, "X trends fetch failed");
    return { ok: false, signals: [], error: msg };
  }
}
