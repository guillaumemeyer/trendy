/**
 * Aggregated detection: fetch from all enabled sources and return the merged
 * signal set (PRD §4.1). Missing keys degrade gracefully per-source.
 */

import { logger } from "@trendy/logging";
import type { Signal, SourcesEnabled } from "@trendy/shared";
import { fetchExternalEventsSignals } from "./external-events.js";
import { fetchGoogleNewsSignals } from "./google-news-rss.js";
import { fetchSerpApiTrendsSignals } from "./serpapi-trends.js";
import { fetchXTrendsSignals } from "./x-trends.js";

export interface DetectSignalsOptions {
  sources?: Partial<SourcesEnabled>;
  /** Set when Hermes runs inside the container (POCKETBASE_URL already set). */
  pocketbaseUrl?: string;
}

export interface DetectSignalsResult {
  ok: boolean;
  signals: Signal[];
  /** Sources that were skipped due to missing keys. */
  degraded: string[];
  errors: Array<{ source: string; error: string }>;
}

export async function detectSignals(
  options: DetectSignalsOptions = {},
): Promise<DetectSignalsResult> {
  const sources: SourcesEnabled = {
    google_news: true,
    serpapi_trends: true,
    x_trends: true,
    external_events: true,
    ...options.sources,
  };

  const skipped: { ok: false; skipped: true; signals: never[]; error: string } = {
    ok: false,
    skipped: true,
    signals: [],
    error: "",
  };
  const [news, serpapi, x, external] = await Promise.all([
    sources.google_news ? fetchGoogleNewsSignals() : Promise.resolve(skipped),
    sources.serpapi_trends ? fetchSerpApiTrendsSignals() : Promise.resolve(skipped),
    sources.x_trends ? fetchXTrendsSignals() : Promise.resolve(skipped),
    sources.external_events ? fetchExternalEventsSignals() : Promise.resolve(skipped),
  ]);

  const degraded: string[] = [];
  const errors: Array<{ source: string; error: string }> = [];
  const signals: Signal[] = [];

  for (const [name, result] of [
    ["google_news", news],
    ["serpapi_trends", serpapi],
    ["x_trends", x],
    ["external_events", external],
  ] as const) {
    if (result.ok && result.signals.length > 0) {
      signals.push(...result.signals);
    } else if (result.skipped) {
      degraded.push(name);
    } else if (result.error) {
      errors.push({ source: name, error: result.error });
      degraded.push(name);
    }
  }

  logger.info({ total: signals.length, degraded, errors }, "signal detection complete");
  return { ok: signals.length > 0, signals, degraded, errors };
}

export { type ExternalEventRecord, fetchExternalEventsSignals } from "./external-events.js";
export {
  fetchGoogleNewsSignals,
  type GoogleNewsItem,
  parseRssFeed,
} from "./google-news-rss.js";
export { fetchSerpApiTrendsSignals } from "./serpapi-trends.js";
export { fetchXTrendsSignals } from "./x-trends.js";
