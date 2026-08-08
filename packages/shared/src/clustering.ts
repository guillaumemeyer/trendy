import type { Signal } from "./schemas.js";

// ─── Normalization & clustering (PRD §4.1) ───────────────────────────────────

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "but",
  "for",
  "with",
  "to",
  "of",
  "in",
  "on",
  "at",
  "by",
  "from",
  "as",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "how",
  "why",
  "what",
  "when",
  "where",
  "who",
  "which",
  "vs",
  "versus",
  "and",
  "top",
  "best",
  "new",
  "get",
  "your",
  "you",
  "our",
  "we",
  "they",
  "them",
  "their",
  "his",
  "her",
  "more",
]);

/** Normalize a signal title into lowercase keyword tokens. */
export function normalizeTitle(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

export interface ClusterKeyOptions {
  /** Minimum number of shared keywords required to cluster two signals. */
  minSharedKeywords?: number;
  /** Only count keywords that appear in this many signals (noise filter). */
  minFrequency?: number;
}

export interface ClusterResult {
  /** bucket → normalized keyword set (sorted, joined) used as the key. */
  key: string;
  keywords: string[];
  signals: Signal[];
}

/**
 * Cluster signals into candidate trends (PRD §4.1: "normalize → keyword
 * buckets"). Signals sharing `minSharedKeywords` normalized keywords land in
 * the same bucket; singletons become their own trend candidates keyed on
 * their most distinctive keywords.
 */
export function clusterSignals(
  signals: Signal[],
  options: ClusterKeyOptions = {},
): ClusterResult[] {
  const { minSharedKeywords = 2, minFrequency = 1 } = options;

  const tokensBySignal = new Map<string, string[]>();
  for (const signal of signals) {
    tokensBySignal.set(signal.id ?? signal.source_ref, normalizeTitle(signal.title));
  }

  const frequency = new Map<string, number>();
  for (const tokens of tokensBySignal.values()) {
    for (const token of new Set(tokens)) {
      frequency.set(token, (frequency.get(token) ?? 0) + 1);
    }
  }

  const buckets = new Map<string, Signal[]>();
  for (const signal of signals) {
    const tokens = (tokensBySignal.get(signal.id ?? signal.source_ref) ?? []).filter(
      (token) => (frequency.get(token) ?? 0) >= minFrequency,
    );
    const keyTokens = tokens.slice(0, 8).sort();
    const key = keyTokens.join(" ");
    if (!key) continue;
    const bucket = buckets.get(key) ?? [];
    bucket.push(signal);
    buckets.set(key, bucket);
  }

  const results: ClusterResult[] = [];
  for (const [key, bucketSignals] of buckets) {
    // Merge buckets that share enough keywords (greedy, order-independent).
    const existing = results.find((r) => {
      const shared = r.keywords.filter((k) => key.split(" ").includes(k)).length;
      return shared >= minSharedKeywords;
    });
    if (existing) {
      existing.signals.push(...bucketSignals);
      const merged = new Set([...existing.keywords, ...key.split(" ")]);
      existing.keywords = [...merged].sort();
      existing.key = existing.keywords.join(" ");
    } else {
      results.push({ key, keywords: key.split(" "), signals: bucketSignals });
    }
  }

  return results;
}

/** Pick a human-readable trend title from a cluster's signals (longest shared keyword run). */
export function deriveTrendTitle(cluster: ClusterResult): string {
  if (cluster.signals.length === 0) return "Untitled trend";
  const longest = [...cluster.keywords].sort((a, b) => b.length - a.length)[0];
  const candidate = cluster.signals[0]?.title ?? "";
  if (longest && candidate.toLowerCase().includes(longest)) return candidate;
  return candidate || longest || "Untitled trend";
}

/**
 * Deterministic dedup key for a signal (PRD §4.1 AC2 — idempotent upsert).
 * Prefer the source's own reference when present, else hash title+source.
 */
export function buildSourceRef(signal: {
  source: string;
  title: string;
  url?: string;
  detected_at?: string;
}): string {
  if (signal.url) {
    return `${signal.source}:${signal.url}`;
  }
  const basis = `${signal.source}:${signal.title.toLowerCase().trim()}`;
  // Stable FNV-1a 32-bit hash so the key is deterministic across processes.
  let hash = 0x811c9dc5;
  for (let i = 0; i < basis.length; i++) {
    hash ^= basis.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${signal.source}:${(hash >>> 0).toString(36)}`;
}
