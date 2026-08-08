/**
 * SerpApi Google Trends source (PRD §4.1, §6.7). Graceful skip without key.
 */

import { logger } from "@trendy/logging";
import { SerpApiClient } from "@trendy/serpapi";
import type { Signal, SignalSource } from "@trendy/shared";
import { buildSourceRef } from "@trendy/shared";

export interface SerpApiTrendsOptions {
  apiKey?: string;
  geo?: string;
  limit?: number;
}

export interface SerpApiTrendsResult {
  ok: boolean;
  skipped?: boolean;
  signals: Signal[];
  error?: string;
}

export async function fetchSerpApiTrendsSignals(
  options: SerpApiTrendsOptions = {},
): Promise<SerpApiTrendsResult> {
  const client = new SerpApiClient({ apiKey: options.apiKey });
  if (!client.configured) {
    return { ok: false, skipped: true, signals: [], error: "SERPAPI_API_KEY not configured" };
  }
  const result = await client.trendingSearches({ geo: options.geo ?? "US" });
  if (!result.ok || !result.data) {
    return { ok: false, signals: [], error: result.error ?? "SerpApi trends failed" };
  }
  const trending = result.data.trending_searches ?? [];
  const now = new Date().toISOString();
  const signals: Signal[] = trending.slice(0, options.limit ?? 20).map((t) => ({
    source: "serpapi_trends" as SignalSource,
    source_ref: buildSourceRef({ source: "serpapi_trends", title: t.query }),
    title: t.query,
    volume: parseTraffic(t.formatted_traffic),
    geo: options.geo ?? "US",
    detected_at: now,
  }));
  logger.info({ count: signals.length }, "SerpApi trends signals fetched");
  return { ok: true, signals };
}

function parseTraffic(formatted?: string): number | undefined {
  if (!formatted) return undefined;
  const digits = formatted.replace(/[^0-9]/g, "");
  const n = Number.parseInt(digits, 10);
  if (Number.isNaN(n)) return undefined;
  // "500K+" → 500000
  return /[Kk]/.test(formatted) ? n * 1000 : n;
}
