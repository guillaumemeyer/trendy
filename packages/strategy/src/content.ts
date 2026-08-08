/**
 * Strategy package content builders (PRD §4.5): 3 brand variants with
 * DESIGN.md, 6 low-res concepts per brand, product PDP copy, and 6 draft
 * blog articles. Deterministic fixtures (PRD §8) that interpolate the trend
 * so outputs are traceable, not generic.
 */

import { BRAND_VARIANT_FIXTURES, CONCEPT_FIXTURES } from "@trendy/creative-fixtures";
import type { BlogPost, BrandVariant, ProductPdp, Trend } from "@trendy/shared";
import { previewImageUrl } from "./images.js";

// ─── Brand variants (3: conservative / catchy / aggressive) ──────────────────

function buildDesignMd(trend: Trend, variant: (typeof BRAND_VARIANT_FIXTURES)[number]): string {
  return [
    `# ${variant.name} — design language`,
    "",
    `**Trend**: ${trend.title}`,
    `**Tone**: ${variant.tone}`,
    `**Logo**: ${variant.logo}`,
    `**Palette**: ${variant.colors.join(" · ")}`,
    "",
    "## Principles",
    "- One dominant motif per product; the trend stays legible at a glance.",
    "- Palette contrast tuned for both print and screen.",
    "- Copy voice matches the tone (conservative = understated, catchy = playful, aggressive = bold).",
    "",
    `## Trend angle for ${trend.title}`,
    `Sell the emotion behind "${trend.title}" — everyday products, affordable price point ($${29.99}+).`,
    "",
    `*(fixture DESIGN.md — strategy preview only, PRD §4.5)*`,
  ].join("\n");
}

export function buildBrandVariants(trend: Trend): BrandVariant[] {
  return BRAND_VARIANT_FIXTURES.map((v) => ({
    name: v.name,
    slug: v.slug,
    logo: v.logo,
    colors: [...v.colors],
    tone: v.tone,
    design_md: buildDesignMd(trend, v),
  }));
}

// ─── Concepts (6 per brand × 3 brands = 18, LOW-RES previews) ───────────────

export interface ConceptAsset {
  id: string;
  brand: string;
  name: string;
  preview_url: string;
}

export function buildConceptAssets(trend: Trend, variants: BrandVariant[]): ConceptAsset[] {
  const assets: ConceptAsset[] = [];
  for (const variant of variants) {
    for (const concept of CONCEPT_FIXTURES) {
      assets.push({
        id: `${variant.slug}-${concept.id}`,
        brand: variant.slug,
        name: concept.name,
        preview_url: previewImageUrl(`${trend.slug}-${variant.slug}-${concept.id}`),
      });
    }
  }
  return assets;
}

// ─── Product PDP copy ────────────────────────────────────────────────────────

export function buildProductPdp(
  trend: Trend,
  productName: string,
  variantName: string,
): ProductPdp {
  return {
    title: `${trend.title} ${productName}`,
    description: `A ${variantName.toLowerCase()} celebrating "${trend.title}" — printed on demand, shipped to your door.`,
    copy: `Make "${trend.title}" part of your everyday. This ${variantName.toLowerCase()} is designed around the trend with a clean, high-quality print. Premium materials, true-to-size fit, and a design that starts conversations.`,
  };
}

// ─── Blog drafts (6) ─────────────────────────────────────────────────────────

const BLOG_ANGLES = [
  { title: "Why everyone is talking about", slug: "why-everyone-is-talking-about" },
  { title: "The beginner's guide to", slug: "the-beginners-guide-to" },
  { title: "5 ways to wear", slug: "5-ways-to-wear" },
  { title: "What the rise of", slug: "what-the-rise-of" },
  { title: "A complete history of", slug: "a-complete-history-of" },
  { title: "Gift ideas inspired by", slug: "gift-ideas-inspired-by" },
] as const;

export interface BlogDraftSpec {
  title: string;
  slug: string;
  content: string;
  illustration: string;
  seoTitle: string;
  meta: string;
}

export function buildBlogDrafts(trend: Trend): BlogDraftSpec[] {
  const trendWords = trend.title.toLowerCase();
  return BLOG_ANGLES.map((angle, i) => {
    const title = `${angle.title} ${trend.title}`;
    const slug = `${trend.slug}-${angle.slug}`;
    const content = [
      `# ${title}`,
      "",
      `The trend of **${trendWords}** keeps growing — and it is easy to see why. Here is what you need to know.`,
      "",
      `## What's happening`,
      `Interest in "${trendWords}" is climbing across shopping and search. Shoppers want products that feel personal and timely.`,
      "",
      `## How to get in on it`,
      `Our collection celebrates "${trendWords}" with designs for every day — tees, mugs and totes that make the trend yours.`,
      "",
      `## Why it matters`,
      `Trends come and go, but "${trendWords}" speaks to something deeper: self-expression. That is why it is here to stay.`,
      "",
      `*(fixture draft #${i + 1} — strategy preview only, PRD §4.5)*`,
    ].join("\n");
    return {
      title,
      slug,
      content,
      illustration: previewImageUrl(`${trend.slug}-blog-${i}`),
      seoTitle: `${title} | ${trend.title} store`,
      meta: `Everything about ${trendWords} — the trend, the products and how to wear it.`,
    };
  });
}

// ─── Collections (derived from product types) ────────────────────────────────

export interface CollectionSpec {
  id: string;
  name: string;
  slug: string;
}

export function buildCollections(input: { title: string; slug: string }): CollectionSpec[] {
  const base = input.title || input.slug;
  return [
    { id: "all", name: `All ${base} products`, slug: "all" },
    { id: "tshirts", name: "T-Shirts", slug: "tshirts" },
    { id: "mugs", name: "Mugs", slug: "mugs" },
    { id: "other", name: "Accessories", slug: "accessories" },
  ];
}

/** Build a `BlogPost` record from a draft spec (store id bound at create). */
export function blogDraftToPost(spec: BlogDraftSpec, storeId: string): BlogPost {
  return {
    store: storeId,
    title: spec.title,
    slug: spec.slug,
    content: spec.content,
    status: "draft",
    seo: {
      title: spec.seoTitle,
      meta: spec.meta,
      schema: { "@type": "BlogPosting", headline: spec.seoTitle },
      illustration: spec.illustration,
    },
  };
}
