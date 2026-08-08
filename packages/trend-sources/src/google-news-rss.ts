/**
 * Google News RSS source (PRD §4.1). Zero-dependency RSS parser; isolated so
 * structure changes degrade gracefully. Returns raw signals to upsert.
 */

import { logger } from "@trendy/logging";
import type { Signal, SignalSource } from "@trendy/shared";
import { buildSourceRef } from "@trendy/shared";

export interface GoogleNewsItem {
  title: string;
  link: string;
  pubDate?: string;
  source?: string;
}

export const GOOGLE_NEWS_FEED = "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en";

/** Parse an RSS/Atom feed body into items (title/link/date). */
export function parseRssFeed(xml: string): GoogleNewsItem[] {
  const items: GoogleNewsItem[] = [];
  // Minimal, robust extraction: <item>…</item> blocks with <title> and <link>.
  const itemRe = /<item>([\s\S]*?)<\/item>/g;
  let match: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: idiomatic exec-loop pattern
  while ((match = itemRe.exec(xml)) !== null) {
    const block = match[1] ?? "";
    const title = extractTag(block, "title");
    const link = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate") ?? undefined;
    if (title && link) {
      items.push({ title: decodeEntities(title).trim(), link, pubDate });
    }
  }
  // Atom fallback: <entry> blocks.
  if (items.length === 0) {
    const entryRe = /<entry>([\s\S]*?)<\/entry>/g;
    // biome-ignore lint/suspicious/noAssignInExpressions: idiomatic exec-loop pattern
    while ((match = entryRe.exec(xml)) !== null) {
      const block = match[1] ?? "";
      const title = extractTag(block, "title");
      const link = extractTag(block, "link") ?? /<link[^>]*href="([^"]+)"/.exec(block)?.[1] ?? "";
      if (title && link) {
        items.push({ title: decodeEntities(title).trim(), link });
      }
    }
  }
  return items;
}

function extractTag(block: string, tag: string): string | undefined {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`);
  const m = re.exec(block);
  return m?.[1];
}

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export interface GoogleNewsSourceOptions {
  feedUrl?: string;
  /** Max signals to keep per run (top N by feed order). */
  limit?: number;
}

export interface GoogleNewsFetchResult {
  ok: boolean;
  skipped?: boolean;
  signals: Signal[];
  error?: string;
}

export async function fetchGoogleNewsSignals(
  options: GoogleNewsSourceOptions = {},
): Promise<GoogleNewsFetchResult> {
  const { feedUrl = GOOGLE_NEWS_FEED, limit = 25 } = options;
  try {
    const res = await fetch(feedUrl, {
      headers: { "User-Agent": "Trendy/0.1 (+https://trendy.example.com)" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return { ok: false, signals: [], error: `Google News RSS HTTP ${res.status}` };
    }
    const xml = await res.text();
    const items = parseRssFeed(xml).slice(0, limit);
    const now = new Date().toISOString();
    const signals: Signal[] = items.map((item) => ({
      source: "google_news" as SignalSource,
      source_ref: buildSourceRef({ source: "google_news", title: item.title, url: item.link }),
      title: item.title,
      url: item.link,
      detected_at: item.pubDate ?? now,
    }));
    logger.info({ count: signals.length }, "Google News signals fetched");
    return { ok: true, signals };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ error: msg }, "Google News RSS fetch failed");
    return { ok: false, signals: [], error: msg };
  }
}
