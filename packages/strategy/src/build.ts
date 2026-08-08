/**
 * Build pipeline (PRD §4.6): after APPROVE STRATEGY, actually build the
 * deliverables — finalize HD assets + blog posts + products, rebuild the
 * minisearch index, produce SEO artifacts (sitemap + schema), then transition
 * `building → store_review`. Everything is recorded in `agent_runs`.
 */

import { logger } from "@trendy/logging";
import { buildStoreDocs, StoreSearchIndex } from "@trendy/search";
import type { AgentRunStage, Store } from "@trendy/shared";
import { buildCollections } from "./content.js";
import { hdImageUrl } from "./images.js";
import type { BuildPipelineReport, StageRecord, StrategyDeps } from "./types.js";

export async function runBuildPipeline(
  store: Store,
  deps: StrategyDeps,
): Promise<BuildPipelineReport> {
  if (store.status !== "building") {
    throw new Error(`Build requires status 'building' (got '${store.status}') — PRD §3.3.`);
  }
  const { store: storeSeam } = deps;
  const stages: StageRecord[] = [];
  const storeId = store.id!;

  // ── 1. Assets stage: final HD mockup assets (PRD §4.6 AC2) ───────────────
  const products = await storeSeam.listProductsByStore(storeId);
  for (const product of products) {
    const mockupUrl = hdImageUrl(`${store.slug}-${product.name}`);
    await storeSeam.updateProduct(product.id!, {
      printful: { ...product.printful, mockup_url: mockupUrl },
    });
  }
  await storeSeam.createAgentRun({
    store: storeId,
    stage: "assets",
    status: "ok",
    output: { action: "finalize_hd", products: products.length, low_res: false },
    duration_ms: 0,
  });
  stages.push({ stage: "assets", ok: true, processed: products.length });

  // ── 2. Copy/blog stage: drafts → final (PRD §4.6 AC3) ────────────────────
  const posts = await storeSeam.listBlogPostsByStore(storeId);
  for (const post of posts) {
    await storeSeam.updateBlogPost(post.id!, { status: "final" });
  }
  await storeSeam.createAgentRun({
    store: storeId,
    stage: "copy",
    status: "ok",
    output: { action: "finalize_blog", posts: posts.length },
    duration_ms: 0,
  });
  stages.push({ stage: "copy", ok: true, processed: posts.length });

  // ── 3. Products stage: drafts → final ────────────────────────────────────
  for (const product of products) {
    await storeSeam.updateProduct(product.id!, { status: "final" });
  }
  await storeSeam.createAgentRun({
    store: storeId,
    stage: "products",
    status: "ok",
    output: { action: "finalize_products", products: products.length },
    duration_ms: 0,
  });
  stages.push({ stage: "products", ok: true, processed: products.length });

  // ── 4. Site stage: rebuild minisearch index + sitemap + schema ───────────
  const finalProducts = await storeSeam.listProductsByStore(storeId);
  const finalPosts = await storeSeam.listBlogPostsByStore(storeId);
  const collections = buildCollections({ title: store.name, slug: store.slug });
  const docs = buildStoreDocs({
    storeSlug: store.slug,
    products: finalProducts.map((p) => ({ id: p.id!, name: p.name, pdp: p.pdp })),
    blogPosts: finalPosts.map((b) => ({ id: b.id!, title: b.title, content: b.content })),
    collections: collections.map((c) => ({ id: c.id, name: c.name })),
  });
  const index = StoreSearchIndex.fromDocs(docs);
  const built = index.build();
  const sitemap = buildSitemap(store, finalProducts, finalPosts, collections);
  const schema = buildSchema(store, finalProducts);

  await storeSeam.updateStore(storeId, {
    search: { minisearch_index: built.serialized, sitemap, schema },
  });
  await storeSeam.createAgentRun({
    store: storeId,
    stage: "seo",
    status: "ok",
    output: {
      sitemap_urls: finalProducts.length + finalPosts.length + collections.length,
      schema: true,
    },
    duration_ms: 0,
  });
  stages.push({ stage: "site", ok: true, processed: built.count });

  // ── 5. Transition building → store_review (autonomous, PRD §4.6 AC6) ─────
  const updated = await storeSeam.updateStore(storeId, { status: "store_review" });
  await storeSeam.createAgentRun({
    store: storeId,
    stage: "site",
    status: "ok",
    output: { action: "build_complete", status: "store_review" },
    duration_ms: 0,
  });

  logger.info({ store: store.slug }, "build: complete → store_review");
  return {
    store: updated,
    stages,
    products: finalProducts.length,
    blogPosts: finalPosts.length,
    searchIndex: { count: built.count },
  };
}

/** Minimal sitemap.xml (PRD §4.6 AC3) — tenant pages + legal roots. */
export function buildSitemap(
  store: Store,
  products: Array<{ name: string }>,
  posts: Array<{ slug: string }>,
  collections: Array<{ slug: string }>,
): string {
  const urls = [
    `/${store.slug}/`,
    `/${store.slug}/search`,
    `/${store.slug}/blog`,
    ...collections.map((c) => `/${store.slug}/collections/${c.slug}`),
    ...products.map((_p, i) => `/${store.slug}/products/${i + 1}`),
    ...posts.map((p) => `/${store.slug}/blog/${p.slug}`),
  ];
  const body = urls.map((loc) => `  <url><loc>${loc}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`;
}

/** JSON-LD schema block (PRD §4.6 AC3). */
export function buildSchema(
  store: Store,
  products: Array<{ name: string }>,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    name: store.name,
    url: `/${store.slug}`,
    description: `${store.name} — trend-driven print-on-demand products.`,
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: store.name,
      itemListElement: products.map((p, i) => ({
        "@type": "Offer",
        position: i + 1,
        name: p.name,
      })),
    },
  };
}

export type { AgentRunStage };
