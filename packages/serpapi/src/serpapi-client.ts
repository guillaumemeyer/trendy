/**
 * Zero-dependency SerpApi client (PRD §6.7).
 *
 * Generic `search` caller + Google Trends helpers (trending searches,
 * interest-over-time, related queries). In-memory TTL cache — Redis dropped
 * per PRD §10.2. Missing `SERPAPI_API_KEY` degrades gracefully (callers get
 * `{ ok: false, skipped: true }`).
 */

// ─── In-memory TTL cache ─────────────────────────────────────────────────────

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

export function cacheGet<T>(key: string): T | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function cacheSet(key: string, value: unknown, ttlMs: number): void {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function cacheClear(): void {
  cache.clear();
}

// ─── SerpApi client ──────────────────────────────────────────────────────────

export interface SerpApiOptions {
  apiKey?: string;
  baseUrl?: string;
  /** In-memory TTL in ms (default 24h). */
  ttlMs?: number;
}

export interface SerpApiResult<T = unknown> {
  ok: boolean;
  /** True when the source was skipped because no key is configured. */
  skipped?: boolean;
  data?: T;
  error?: string;
}

export class SerpApiClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly ttlMs: number;

  constructor(options: SerpApiOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.SERPAPI_API_KEY ?? "";
    this.baseUrl = (options.baseUrl ?? "https://serpapi.com").replace(/\/+$/, "");
    this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
  }

  get configured(): boolean {
    return this.apiKey.length > 0;
  }

  /** Generic SerpApi engine call, cached in-memory. */
  async search<T = unknown>(params: Record<string, unknown>): Promise<SerpApiResult<T>> {
    if (!this.configured) {
      return { ok: false, skipped: true, error: "SERPAPI_API_KEY not configured" };
    }

    const url = new URL(`${this.baseUrl}/search`);
    url.searchParams.set("api_key", this.apiKey);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== "") {
        url.searchParams.set(k, String(v));
      }
    }

    const cacheKey = `serpapi:${url.searchParams.toString()}`;
    const cached = cacheGet<T>(cacheKey);
    if (cached !== undefined) return { ok: true, data: cached };

    try {
      const res = await fetch(url.toString());
      if (!res.ok) {
        const text = await res.text();
        return { ok: false, error: `SerpApi HTTP ${res.status}: ${text.slice(0, 300)}` };
      }
      const data = (await res.json()) as T;
      cacheSet(cacheKey, data, this.ttlMs);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Google Trends trending searches (engine `google_trends`). */
  async trendingSearches(
    params: { geo?: string; date?: string } = {},
  ): Promise<
    SerpApiResult<{ trending_searches?: Array<{ query: string; formatted_traffic?: string }> }>
  > {
    return this.search({
      engine: "google_trends",
      q: "trending_searches",
      geo: params.geo,
      date: params.date,
    });
  }

  /** Google Trends interest over time (engine `google_trends` with `q`). */
  async interestOverTime(params: {
    q: string;
    geo?: string;
    date?: string;
  }): Promise<
    SerpApiResult<{ interest_over_time?: { timeline_data?: Array<{ value: number[] }> } }>
  > {
    return this.search({
      engine: "google_trends",
      q: params.q,
      geo: params.geo,
      date: params.date,
    });
  }

  /** Google Trends related queries (engine `google_trends` with `q`). */
  async relatedQueries(params: { q: string; geo?: string; date?: string }): Promise<
    SerpApiResult<{
      related_queries?: { rising?: Array<{ query: string }>; top?: Array<{ query: string }> };
    }>
  > {
    return this.search({
      engine: "google_trends",
      q: params.q,
      geo: params.geo,
      date: params.date,
      data_type: "RELATED_QUERIES",
    });
  }
}

export function getSerpApiClient(options?: SerpApiOptions): SerpApiClient {
  return new SerpApiClient(options);
}
