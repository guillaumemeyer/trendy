/**
 * Strategy package generation (PRD §4.5): for an approved trend, produce the
 * full preview-only package — 3 brand variants, 18 low-res concepts (6 per
 * brand), product previews with unit-economics pricing (no Printful sync),
 * a site preview (minisearch index + GA4 + URLs), and 6 blog drafts. Creates
 * the `stores(strategy_review)` row plus `products(draft)` and
 * `blog_posts(draft)`; every stage is recorded in `agent_runs`.
 */

import { logger } from "@trendy/logging";
import { buildStoreDocs, StoreSearchIndex } from "@trendy/search";
import {
  type AgentRunStage,
  type BlogPost,
  type Product,
  type Store,
  slugify,
  type Trend,
  validateProduct,
  validateStore,
} from "@trendy/shared";
import {
  blogDraftToPost,
  buildBlogDrafts,
  buildBrandVariants,
  buildCollections,
  buildConceptAssets,
  buildProductPdp,
} from "./content.js";
import { computeProductPricing } from "./pricing.js";
import type { StageRecord, StrategyDeps, StrategyPipelineReport } from "./types.js";

/** Reserved storefront paths must never collide with a store slug (PRD §2.6). */
const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "terms",
  "privacy",
  "_",
  "cart",
  "search",
  "blog",
  "collections",
  "products",
  "webhooks",
  "sitemap.xml",
  "login",
  "stores",
  "refresh-proposals",
  "orders",
]);

function storeSlugFor(trend: Trend, taken: Set<string>): string {
  let slug = slugify(trend.title) || `trend-${trend.id ?? Date.now()}`;
  if (RESERVED_SLUGS.has(slug)) slug = `${slug}-trend`;
  let candidate = slug;
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `${slug}-${n}`;
    n += 1;
  }
  return candidate;
}

export interface StrategyPipelineOptions {
  /** Force regeneration even when a store already exists for the trend. */
  force?: boolean;
}

export async function runStrategyPipeline(
  trend: Trend,
  deps: StrategyDeps,
  options: StrategyPipelineOptions = {},
): Promise<StrategyPipelineReport> {
  const { store } = deps;
  if (trend.status !== "approved") {
    throw new Error(`Only approved trends can spawn stores (got '${trend.status}') — PRD §3.4.`);
  }

  const existing = await store.findStoreByTrend(trend.id ?? "");
  if (existing && !options.force) {
    logger.info({ store: existing.slug }, "strategy: store already exists for trend — skipped");
    return { store: existing, skipped: true, stages: [], products: 0, blogPosts: 0, concepts: 0 };
  }

  const stages: StageRecord[] = [];
  const taken = new Set<string>();
  for (const s of await store.listStoresByStatusIn([
    "strategy_review",
    "building",
    "store_review",
    "live",
    "paused",
    "archived",
  ])) {
    taken.add(s.slug);
  }
  const slug = storeSlugFor(trend, taken);

  const variants = buildBrandVariants(trend);
  const assets = buildConceptAssets(trend, variants);
  const drafts = buildBlogDrafts(trend);
  const domain = await store.getDomain();

  // ── 1. Brand stage (3 variants) ──────────────────────────────────────────
  const brandStart = Date.now();
  const brandOutput = {
    variants: variants.map((v) => ({ slug: v.slug, name: v.name, tone: v.tone })),
  };

  // ── 2. Create the store (strategy_review) ────────────────────────────────
  const storePayload: Store = {
    trend: trend.id ?? "",
    name: variants[0]?.name ?? trend.title,
    slug,
    status: "strategy_review",
    branding: { variants, selected_variant: undefined },
    selection: {
      brand_variant: undefined,
      asset_ids: assets.map((a) => a.preview_url),
      product_ids: [],
      blog_ids: [],
      site_review: "",
    },
    refinements: [],
    tone: variants[0]?.tone,
    urls: { slug_path: `/${slug}`, domain, tunnel_route_id: "" },
    analytics: {
      store_dimension: slug,
      events: [
        "product_view",
        "add_to_cart",
        "checkout_started",
        "purchase",
        "newsletter_subscribe",
        "blog_view",
        "promo_click",
        "search_used",
      ],
    },
    search: { minisearch_index: "" },
    checkout: { stripe_keys: undefined, webhook_secret: "", cart_ui: true },
    printful: { synced_at: undefined, product_ids: [] },
  };
  const validatedStore = validateStore(storePayload);
  if (!validatedStore.success) {
    throw new Error(
      `Store payload failed validation: ${JSON.stringify(validatedStore.error.issues)}`,
    );
  }
  const created = await store.createStore(validatedStore.data);
  await store.createAgentRun({
    store: created.id,
    stage: "brand",
    status: "ok",
    output: brandOutput,
    duration_ms: Date.now() - brandStart,
  });
  stages.push({ stage: "brand", ok: true, processed: variants.length });

  // ── 3. Products stage (preview only — no Printful sync) ──────────────────
  const productsStart = Date.now();
  const catalog = await deps.pod.listCatalogProducts().catch(() => []);
  const productIds: string[] = [];
  for (const cat of catalog.slice(0, 3)) {
    const pricing = computeProductPricing({ retailPriceUsd: cat.retailPriceUsd });
    const pdp = buildProductPdp(trend, cat.name, cat.variants[0]?.name ?? cat.name);
    const previewUrl = assets.find((a) => a.brand === variants[0]?.slug)?.preview_url ?? "";
    const product: Product = {
      store: created.id!,
      name: `${pdp.title}`,
      type: cat.type as Product["type"],
      printful: {
        catalog_product_id: cat.id,
        catalog_variant_ids: cat.variants.slice(0, 3).map((v) => v.id),
        external_id: `${slug}-${slugify(cat.name) || cat.id}`,
        preview_url: previewUrl,
      },
      pricing,
      mockups: [],
      pdp,
      status: "draft",
    };
    const validatedProduct = validateProduct(product);
    if (!validatedProduct.success) {
      throw new Error(
        `Product payload failed validation: ${JSON.stringify(validatedProduct.error.issues)}`,
      );
    }
    const saved = await store.createProduct(validatedProduct.data);
    productIds.push(saved.id!);
  }
  await store.createAgentRun({
    store: created.id,
    stage: "products",
    status: "ok",
    output: { products: productIds.length, pricing_floor: 29.99, min_margin: 0.35 },
    duration_ms: Date.now() - productsStart,
  });
  stages.push({ stage: "products", ok: true, processed: productIds.length });

  // ── 4. Copy stage (6 blog drafts) ────────────────────────────────────────
  const copyStart = Date.now();
  const blogIds: string[] = [];
  for (const draft of drafts) {
    const post: BlogPost = blogDraftToPost(draft, created.id!);
    const saved = await store.createBlogPost(post);
    blogIds.push(saved.id!);
  }
  await store.createAgentRun({
    store: created.id,
    stage: "copy",
    status: "ok",
    output: { drafts: blogIds.length },
    duration_ms: Date.now() - copyStart,
  });
  stages.push({ stage: "copy", ok: true, processed: blogIds.length });

  // ── 5. Assets stage (18 low-res concepts) ────────────────────────────────
  const assetsStart = Date.now();
  await store.createAgentRun({
    store: created.id,
    stage: "assets",
    status: "ok",
    output: {
      concepts: assets.length,
      per_brand: assets.length / Math.max(1, variants.length),
      low_res: true,
    },
    duration_ms: Date.now() - assetsStart,
  });
  stages.push({ stage: "assets", ok: true, processed: assets.length });

  // ── 6. Site stage (minisearch index + GA4 + URLs) ────────────────────────
  const siteStart = Date.now();
  const products = await store.listProductsByStore(created.id!);
  const posts = await store.listBlogPostsByStore(created.id!);
  const collections = buildCollections({ title: trend.title, slug: trend.slug });
  const docs = buildStoreDocs({
    storeSlug: slug,
    products: products.map((p) => ({ id: p.id!, name: p.name, pdp: p.pdp })),
    blogPosts: posts.map((b) => ({ id: b.id!, title: b.title, content: b.content })),
    collections: collections.map((c) => ({ id: c.id, name: c.name })),
  });
  const index = StoreSearchIndex.fromDocs(docs);
  const built = index.build();
  const siteReview = [
    `Site preview for /${slug} (strategy stage — not routed live).`,
    `Search index: ${built.count} docs (${docs.filter((d) => d.type === "product").length} products, ${docs.filter((d) => d.type === "blog").length} blog, ${docs.filter((d) => d.type === "collection").length} collections).`,
    `GA4 store dimension: ${slug}.`,
  ].join("\n");

  const updated = await store.updateStore(created.id!, {
    selection: {
      brand_variant: undefined,
      asset_ids: assets.map((a) => a.preview_url),
      product_ids: productIds,
      blog_ids: blogIds,
      site_review: siteReview,
    },
    search: { minisearch_index: built.serialized },
  });
  await store.createAgentRun({
    store: created.id,
    stage: "site",
    status: "ok",
    output: { search_index_docs: built.count, store_dimension: slug, routed_live: false },
    duration_ms: Date.now() - siteStart,
  });
  stages.push({ stage: "site", ok: true, processed: built.count });

  logger.info(
    { store: slug, products: productIds.length, blog: blogIds.length, concepts: assets.length },
    "strategy: package generated",
  );
  return {
    store: updated,
    skipped: false,
    stages,
    products: productIds.length,
    blogPosts: blogIds.length,
    concepts: assets.length,
  };
}

export type { AgentRunStage, StageRecord };
