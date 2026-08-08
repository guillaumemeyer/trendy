import { describe, expect, test } from "bun:test";
import { buildSourceRef, clusterSignals, deriveTrendTitle, normalizeTitle } from "../clustering.js";
import { isReservedSlug, slugify, validateStoreSlug } from "../slug.js";

describe("normalizeTitle", () => {
  test("lowercases and strips stopwords/punctuation", () => {
    expect(normalizeTitle("Best Gifts for Christmas 2026!")).toEqual(
      expect.arrayContaining(["gifts", "christmas"]),
    );
    expect(normalizeTitle("gifts christmas")).toEqual(
      expect.arrayContaining(["gifts", "christmas"]),
    );
  });
});

describe("clusterSignals (PRD §4.1 keyword buckets)", () => {
  test("signals sharing keywords cluster together", () => {
    const signals = [
      {
        id: "a",
        source: "google_news" as const,
        source_ref: "a",
        title: "Christmas gifts trending 2026",
        detected_at: "2026-08-08",
      },
      {
        id: "b",
        source: "serpapi_trends" as const,
        source_ref: "b",
        title: "Best Christmas gifts for family this year",
        detected_at: "2026-08-08",
      },
      {
        id: "c",
        source: "google_news" as const,
        source_ref: "c",
        title: "Quantum computing breakthrough in labs",
        detected_at: "2026-08-08",
      },
    ];
    const clusters = clusterSignals(signals);
    const christmas = clusters.find((c) => c.keywords.includes("christmas"));
    expect(christmas).toBeDefined();
    expect(christmas!.signals.map((s) => s.id)).toEqual(["a", "b"]);
  });

  test("singletons become their own candidates", () => {
    const signals = [
      {
        id: "x",
        source: "google_news" as const,
        source_ref: "x",
        title: "Sourdough baking trends",
        detected_at: "2026-08-08",
      },
      {
        id: "y",
        source: "google_news" as const,
        source_ref: "y",
        title: "Electric scooters city commute",
        detected_at: "2026-08-08",
      },
    ];
    const clusters = clusterSignals(signals);
    expect(clusters.length).toBe(2);
  });

  test("empty input yields no clusters", () => {
    expect(clusterSignals([])).toEqual([]);
  });
});

describe("deriveTrendTitle", () => {
  test("picks the first signal title that contains the longest keyword", () => {
    const cluster = {
      key: "christmas gifts",
      keywords: ["christmas", "gifts"],
      signals: [
        {
          id: "a",
          source: "google_news" as const,
          source_ref: "a",
          title: "Christmas gifts trending 2026",
          detected_at: "2026-08-08",
        },
      ],
    };
    expect(deriveTrendTitle(cluster)).toBe("Christmas gifts trending 2026");
  });
});

describe("buildSourceRef (idempotent dedup key, PRD §4.1 AC2)", () => {
  test("is deterministic across calls", () => {
    const sig = { source: "google_news", title: "Christmas Gifts 2026" };
    expect(buildSourceRef(sig)).toBe(buildSourceRef(sig));
  });

  test("uses url when present, else stable hash", () => {
    const withUrl = buildSourceRef({
      source: "google_news",
      title: "X",
      url: "https://news.example/a",
    });
    expect(withUrl).toBe("google_news:https://news.example/a");
    expect(buildSourceRef({ source: "google_news", title: "X" })).toMatch(/^google_news:/);
  });
});

describe("slugify & reserved paths (PRD §2.6, §3.4)", () => {
  test("sanitizes to lowercase hyphens", () => {
    expect(slugify("Christmas Gifts 2026!")).toBe("christmas-gifts-2026");
    expect(slugify("  Café Crème  ")).toBe("cafe-creme");
  });

  test("slugify output always matches the pb_hooks slug regex (no trailing hyphen at the 64-char cap)", () => {
    // 63 'a's + " bbb" → the 64-char slice would previously end in "-".
    const long = `${"a".repeat(63)} bbb`;
    const slug = slugify(long);
    expect(slug.length).toBeLessThanOrEqual(64);
    expect(slug.endsWith("-")).toBe(false);
    expect(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)).toBe(true);

    const dashed = `${"abc-".repeat(30)}xyz`;
    const slug2 = slugify(dashed);
    expect(slug2.length).toBeLessThanOrEqual(64);
    expect(slug2.endsWith("-")).toBe(false);
    expect(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug2)).toBe(true);
  });

  test("reserved storefront paths are rejected", () => {
    expect(isReservedSlug("api")).toBe(true);
    expect(isReservedSlug("admin")).toBe(true);
    expect(isReservedSlug("terms")).toBe(true);
    expect(isReservedSlug("privacy")).toBe(true);
    expect(isReservedSlug("christmas-gifts")).toBe(false);
  });

  test("validateStoreSlug rejects reserved/invalid slugs", () => {
    expect(validateStoreSlug("admin").ok).toBe(false);
    expect(validateStoreSlug("Bad Slug!").ok).toBe(false);
    expect(validateStoreSlug("x").ok).toBe(false);
    expect(validateStoreSlug("christmas-gifts").ok).toBe(true);
  });
});
