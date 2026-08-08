import { describe, expect, test } from "bun:test";
import { MockPodProvider } from "@trendy/pod";
import { evaluateUnitEconomics, type Trend } from "@trendy/shared";
import { approveLive, approveStrategy } from "../approve.js";
import { runBuildPipeline } from "../build.js";
import { FixtureChatProvider } from "../chat.js";
import { MemoryStrategyStore } from "../memory-store.js";
import { computeProductPricing } from "../pricing.js";
import { runStrategyPipeline } from "../strategy.js";
import type { StrategyDeps } from "../types.js";

function makeApprovedTrend(overrides: Partial<Trend> = {}): Trend {
  return {
    id: "trend-1",
    title: "pet owners holiday gift guide",
    slug: "pet-owners-holiday-gift-guide",
    category: "lifestyle",
    tags: ["pets"],
    source: "detected",
    geography: "WW",
    geography_detail: "",
    demographics: {},
    status: "approved",
    identification_date: "2026-08-08T00:00:00.000Z",
    score_velocity: 7,
    score_sensitivity: 6,
    score_competition: 5,
    score_sustainability: 6,
    total_score: 6.15,
    risk_factors: [],
    fast_track: false,
    approved_at: "2026-08-08T00:00:00.000Z",
    ...overrides,
  };
}

function makeDeps(
  store = new MemoryStrategyStore(),
): StrategyDeps & { store: MemoryStrategyStore } {
  return {
    store,
    pod: new MockPodProvider(),
    chat: new FixtureChatProvider(),
  };
}

describe("strategy package (PRD §4.5)", () => {
  test("generates the full preview-only package for an approved trend", async () => {
    const deps = makeDeps();
    const report = await runStrategyPipeline(makeApprovedTrend(), deps);

    expect(report.skipped).toBe(false);
    expect(report.products).toBe(3);
    expect(report.blogPosts).toBe(6);
    expect(report.concepts).toBe(18);

    const store = report.store;
    expect(store.status).toBe("strategy_review");
    expect(store.branding?.variants.length).toBe(3);
    expect(store.branding?.variants.map((v) => v.tone).sort()).toEqual([
      "aggressive",
      "catchy",
      "conservative",
    ]);
    expect(store.branding?.variants[0]?.design_md).toContain("pet owners holiday gift guide");
    expect(store.selection?.brand_variant).toBeUndefined();
    expect(store.selection?.asset_ids?.length).toBe(18);
    expect(store.selection?.product_ids?.length).toBe(3);
    expect(store.selection?.blog_ids?.length).toBe(6);
    expect(store.selection?.site_review).toContain("Search index");
    expect(store.urls?.slug_path).toBe(`/${store.slug}`);
    expect(store.analytics?.store_dimension).toBe(store.slug);
    expect(store.search?.minisearch_index).toBeTruthy();
    expect(store.checkout?.cart_ui).toBe(true);

    // Products: preview-only (no sync id), pricing within guardrails.
    const products = await deps.store.listProductsByStore(store.id!);
    expect(products.length).toBe(3);
    for (const p of products) {
      expect(p.status).toBe("draft");
      expect(p.printful?.sync_id).toBeUndefined();
      expect(p.pricing.base).toBeGreaterThanOrEqual(29.99);
      const economics = evaluateUnitEconomics({
        price: p.pricing.base,
        productCost: p.printful?.catalog_product_id ? 11.99 : 11.99,
        shippingCost: 4.99,
      });
      expect(economics.netMargin).toBeGreaterThanOrEqual(0.35);
      expect(p.printful?.preview_url).toContain("images.unsplash.com");
    }

    // Blog: 6 drafts with Unsplash illustration + SEO meta.
    const posts = await deps.store.listBlogPostsByStore(store.id!);
    expect(posts.length).toBe(6);
    for (const post of posts) {
      expect(post.status).toBe("draft");
      expect(post.seo?.illustration).toContain("images.unsplash.com");
      expect(post.seo?.title).toBeTruthy();
    }

    // Agent runs: brand, products, copy, assets, site.
    const stages = deps.store.agentRuns.map((r) => r.stage);
    for (const stage of ["brand", "products", "copy", "assets", "site"] as const) {
      expect(stages).toContain(stage);
    }
  });

  test("refuses a trend that is not approved", async () => {
    const deps = makeDeps();
    await expect(runStrategyPipeline(makeApprovedTrend({ status: "ready" }), deps)).rejects.toThrow(
      "Only approved trends",
    );
  });

  test("is idempotent — skips when a store already exists for the trend", async () => {
    const deps = makeDeps();
    await runStrategyPipeline(makeApprovedTrend(), deps);
    const report = await runStrategyPipeline(makeApprovedTrend(), deps);
    expect(report.skipped).toBe(true);
    expect(deps.store.stores.size).toBe(1);
  });

  test("reserved slugs get a suffix so routes never collide", async () => {
    const deps = makeDeps();
    const report = await runStrategyPipeline(
      makeApprovedTrend({ title: "Admin", slug: "admin" }),
      deps,
    );
    expect(report.store.slug).not.toBe("admin");
  });
});

describe("pricing guardrails (PRD §4.5 / §1.2)", () => {
  test("min $29.99 and ≥35% net margin for every catalog retail", () => {
    // Retail values must also keep product+shipping ≤ $18 (PRD §1.2) — that is
    // the catalog-selection constraint; price only fixes the margin floor.
    for (const retail of [9.99, 11.99, 12.99, 13.0]) {
      const pricing = computeProductPricing({ retailPriceUsd: retail });
      expect(pricing.base).toBeGreaterThanOrEqual(29.99);
      const economics = evaluateUnitEconomics({
        price: pricing.base,
        productCost: retail,
        shippingCost: 4.99,
      });
      expect(economics.valid).toBe(true);
      expect(pricing.discount_pct).toBeGreaterThan(0);
      expect(pricing.compare_at).toBeGreaterThan(pricing.base);
    }
  });
});

describe("APPROVE STRATEGY (PRD §4.5 AC4)", () => {
  test("strategy_review → building via the operator gate", async () => {
    const deps = makeDeps();
    const { store } = await runStrategyPipeline(makeApprovedTrend(), deps);
    const updated = await approveStrategy(store, deps);
    expect(updated.status).toBe("building");
  });

  test("rejects when the store is not in strategy_review", async () => {
    const deps = makeDeps();
    const { store } = await runStrategyPipeline(makeApprovedTrend(), deps);
    await deps.store.updateStore(
      store.id!,
      { status: "building" },
      { approval: "approve-strategy" },
    );
    const building = (await deps.store.findStoreBySlug(store.slug))!;
    await expect(approveStrategy(building, deps)).rejects.toThrow(
      "requires status 'strategy_review'",
    );
  });
});

describe("build pipeline (PRD §4.6)", () => {
  test("finalizes assets/blog/products and transitions building → store_review", async () => {
    const deps = makeDeps();
    const { store } = await runStrategyPipeline(makeApprovedTrend(), deps);
    const building = await approveStrategy(store, deps);

    const report = await runBuildPipeline(building, deps);
    expect(report.store.status).toBe("store_review");
    expect(report.searchIndex.count).toBeGreaterThan(0);

    const products = await deps.store.listProductsByStore(store.id!);
    for (const p of products) {
      expect(p.status).toBe("final");
      expect(p.printful?.mockup_url).toContain("w=1200");
    }
    const posts = await deps.store.listBlogPostsByStore(store.id!);
    for (const p of posts) expect(p.status).toBe("final");

    expect(report.store.search?.sitemap).toContain("<urlset");
    expect(report.store.search?.schema).toBeTruthy();
    expect(deps.store.agentRuns.some((r) => r.stage === "seo")).toBe(true);
  });

  test("rejects when the store is not in building", async () => {
    const deps = makeDeps();
    const { store } = await runStrategyPipeline(makeApprovedTrend(), deps);
    await expect(runBuildPipeline(store, deps)).rejects.toThrow("requires status 'building'");
  });
});

describe("APPROVE LIVE (PRD §4.7)", () => {
  test("performs exactly the 4 live actions and transitions store_review → live", async () => {
    const deps = makeDeps();
    const { store } = await runStrategyPipeline(makeApprovedTrend(), deps);
    const building = await approveStrategy(store, deps);
    const { store: review } = await runBuildPipeline(building, deps);

    const report = await approveLive(review, deps);
    expect(report.store.status).toBe("live");
    expect(report.actions.map((a) => a.action)).toEqual([
      "printful_sync",
      "mockups_finalized",
      "cloudflare_route",
      "stripe_webhook",
    ]);

    const products = await deps.store.listProductsByStore(store.id!);
    for (const p of products) {
      expect(p.printful?.sync_id).toBeGreaterThan(0);
      expect(p.printful?.mockup_url).toContain("w=1200");
    }
    expect(report.store.printful?.product_ids.length).toBe(3);
    expect(report.store.printful?.synced_at).toBeTruthy();
    // Cloudflare unconfigured → recorded, never blocking the gate.
    expect(report.actions[2]?.ok).toBe(false);
    expect(report.actions[2]?.detail).toContain("skipped");
    // Stripe webhook activated.
    expect(report.store.checkout?.webhook_secret).toBeTruthy();
    expect(report.store.checkout?.cart_ui).toBe(true);
  });

  test("rejects when the store is not in store_review", async () => {
    const deps = makeDeps();
    const { store } = await runStrategyPipeline(makeApprovedTrend(), deps);
    await expect(approveLive(store, deps)).rejects.toThrow("requires status 'store_review'");
  });
});

describe("chat refinement (PRD §4.5 AC3)", () => {
  test("persists the refinement and re-runs affected stages with feedback", async () => {
    const deps = makeDeps();
    const { store } = await runStrategyPipeline(makeApprovedTrend(), deps);
    const { runChatRefinement } = await import("../chat.js");
    const result = await runChatRefinement(store, "make the palette warmer", deps);

    expect(result.reply).toContain("warmer");
    expect(result.store.refinements?.length).toBe(1);
    expect(result.store.refinements?.[0]?.chat_feedback).toBe("make the palette warmer");
    expect(result.rerunStages.sort()).toEqual(["assets", "brand", "copy", "products", "site"]);

    const reruns = deps.store.agentRuns.filter((r) => r.feedback === "make the palette warmer");
    expect(reruns.length).toBe(5);
  });
});
