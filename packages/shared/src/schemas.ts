import { z } from "zod";

// ─── Enums ───────────────────────────────────────────────────────────────────

export const TREND_STATUSES = [
  "identified",
  "reported",
  "scored",
  "analyzed",
  "ready",
  "approved",
  "dismissed",
] as const;
export const TrendStatus = z.enum(TREND_STATUSES);
export type TrendStatus = z.infer<typeof TrendStatus>;

export const STORE_STATUSES = [
  "strategy_review",
  "building",
  "store_review",
  "live",
  "paused",
  "archived",
] as const;
export const StoreStatus = z.enum(STORE_STATUSES);
export type StoreStatus = z.infer<typeof StoreStatus>;

export const ORDER_STATUSES = ["created", "submitted", "fulfilled", "failed", "refunded"] as const;
export const OrderStatus = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof OrderStatus>;

export const REFRESH_PROPOSAL_STATUSES = ["proposed", "approved", "applied", "dismissed"] as const;
export const RefreshProposalStatus = z.enum(REFRESH_PROPOSAL_STATUSES);
export type RefreshProposalStatus = z.infer<typeof RefreshProposalStatus>;

export const BLOG_POST_STATUSES = ["draft", "final", "published"] as const;
export const BlogPostStatus = z.enum(BLOG_POST_STATUSES);
export type BlogPostStatus = z.infer<typeof BlogPostStatus>;

export const SIGNAL_SOURCES = [
  "google_news",
  "serpapi_trends",
  "x_trends",
  "external_events",
] as const;
export const SignalSource = z.enum(SIGNAL_SOURCES);
export type SignalSource = z.infer<typeof SignalSource>;

export const TREND_SOURCES = ["detected", "manual"] as const;
export const TrendSource = z.enum(TREND_SOURCES);
export type TrendSource = z.infer<typeof TrendSource>;

export const GEOGRAPHIES = ["WW", "local"] as const;
export const Geography = z.enum(GEOGRAPHIES);
export type Geography = z.infer<typeof Geography>;

export const RISK_CATEGORIES = [
  "copyright",
  "political",
  "adult",
  "health",
  "sensitivity",
] as const;
export const RiskCategory = z.enum(RISK_CATEGORIES);
export type RiskCategory = z.infer<typeof RiskCategory>;

export const LIFECYCLES = ["ascending", "peaking", "declining"] as const;
export const Lifecycle = z.enum(LIFECYCLES);
export type Lifecycle = z.infer<typeof Lifecycle>;

export const POTENTIAL_BUCKETS = ["challenge", "standard", "hi_po"] as const;
export const PotentialBucket = z.enum(POTENTIAL_BUCKETS);
export type PotentialBucket = z.infer<typeof PotentialBucket>;

export const TONES = ["conservative", "catchy", "aggressive"] as const;
export const Tone = z.enum(TONES);
export type Tone = z.infer<typeof Tone>;

export const PRODUCT_TYPES = ["tshirt", "mug", "other"] as const;
export const ProductType = z.enum(PRODUCT_TYPES);
export type ProductType = z.infer<typeof ProductType>;

export const AGENT_RUN_STAGES = [
  "detect",
  "cluster",
  "report",
  "score",
  "analyze",
  "brand",
  "assets",
  "products",
  "site",
  "copy",
  "seo",
  "aeo_geo",
  "blog",
  "ads",
] as const;
export const AgentRunStage = z.enum(AGENT_RUN_STAGES);
export type AgentRunStage = z.infer<typeof AgentRunStage>;

export const CAMPAIGN_CHANNELS = ["meta", "google", "pinterest"] as const;
export const CampaignChannel = z.enum(CAMPAIGN_CHANNELS);
export type CampaignChannel = z.infer<typeof CampaignChannel>;

// ─── Signals ─────────────────────────────────────────────────────────────────

export const SignalSchema = z.object({
  id: z.string().optional(),
  source: SignalSource,
  /** Dedup key — unique across all runs (PRD §4.1 AC2). */
  source_ref: z.string().min(1),
  title: z.string().min(1),
  url: z.string().optional(),
  volume: z.number().optional(),
  geo: z.string().optional(),
  detected_at: z.string(),
  /** Assigned after clustering. */
  trend: z.string().optional(),
});
export type Signal = z.infer<typeof SignalSchema>;

// ─── Trend report ────────────────────────────────────────────────────────────

export const TrendFlagsSchema = z.object({
  copyright: z.boolean(),
  political: z.boolean(),
  adult: z.boolean(),
  health: z.boolean(),
  sensitivity: z.boolean(),
});
export type TrendFlags = z.infer<typeof TrendFlagsSchema>;

export const TrendReportSchema = z.object({
  category: z.string(),
  tags: z.array(z.string()),
  signal: z.string(),
  issue: z.string(),
  interpretability: z.string(),
  rationale: z.string(),
  sustainability: z.string(),
  vibe: z.string(),
  flags: TrendFlagsSchema,
});
export type TrendReport = z.infer<typeof TrendReportSchema>;

// ─── Evaluation ──────────────────────────────────────────────────────────────

export const EvaluationSchema = z.object({
  velocity: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  sensitivity: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  competition: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  sustainability: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  potential: PotentialBucket,
  lifecycle: Lifecycle,
  rationale: z.string(),
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

// ─── Risk evaluation ─────────────────────────────────────────────────────────

export const RiskEvaluationSchema = z.object({
  copyright: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  political: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  adult: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  health: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  sensitivity: z.object({ score: z.number().min(0).max(10), rationale: z.string() }),
  flag: z.boolean(),
});
export type RiskEvaluation = z.infer<typeof RiskEvaluationSchema>;

export const RiskFactorSchema = z.object({
  category: RiskCategory,
  factor: z.string(),
  rationale: z.string(),
});
export type RiskFactor = z.infer<typeof RiskFactorSchema>;

// ─── Scoring stage output ────────────────────────────────────────────────────

/**
 * Combined document the scoring stage expects from the agent (PRD §4.2):
 * per-dimension evaluation + per-category risk evaluation + risk factors.
 * `total_score`/`risk_score`/`potential`/`fast_track` are computed by the
 * scoring engine in code, not by the agent.
 */
export const ScoringOutputSchema = z.object({
  evaluation: EvaluationSchema,
  risk_evaluation: RiskEvaluationSchema,
  risk_factors: z.array(RiskFactorSchema).default([]),
});
export type ScoringOutput = z.infer<typeof ScoringOutputSchema>;

// ─── Marketing analysis ──────────────────────────────────────────────────────

export const MarketSchema = z.object({
  tam: z.string(),
  sam: z.string(),
  som: z.string(),
  method: z.string(),
  sources: z.array(z.string()),
});
export type Market = z.infer<typeof MarketSchema>;

export const MarketingAnalysisSchema = z.object({
  geo_targets: z.array(z.string()),
  channel_targets: z.array(z.string()),
  personas: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      pain_points: z.array(z.string()),
    }),
  ),
  avg_income: z.string(),
  market: MarketSchema,
  gtm_recommendations: z.array(z.string()),
});
export type MarketingAnalysis = z.infer<typeof MarketingAnalysisSchema>;

// ─── Trends ──────────────────────────────────────────────────────────────────

export const TrendSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  slug: z.string().min(1),
  category: z.string().default(""),
  tags: z.array(z.string()).default([]),
  source: TrendSource.default("detected"),
  geography: Geography.default("WW"),
  geography_detail: z.string().default(""),
  demographics: z.record(z.string(), z.unknown()).default({}),
  status: TrendStatus.default("identified"),
  identification_date: z.string().default(() => new Date().toISOString()),
  report: TrendReportSchema.optional(),
  score_velocity: z.number().min(0).max(10).optional(),
  score_sensitivity: z.number().min(0).max(10).optional(),
  score_competition: z.number().min(0).max(10).optional(),
  score_sustainability: z.number().min(0).max(10).optional(),
  total_score: z.number().min(0).max(10).optional(),
  evaluation: EvaluationSchema.optional(),
  analysis: MarketingAnalysisSchema.optional(),
  risk_copyright: z.number().min(0).max(10).optional(),
  risk_political: z.number().min(0).max(10).optional(),
  risk_adult: z.number().min(0).max(10).optional(),
  risk_health: z.number().min(0).max(10).optional(),
  risk_sensitivity: z.number().min(0).max(10).optional(),
  risk_score: z.number().min(0).max(10).optional(),
  risk_evaluation: RiskEvaluationSchema.optional(),
  risk_factors: z.array(RiskFactorSchema).default([]),
  fast_track: z.boolean().default(false),
  dismissed_at: z.string().optional(),
  approved_at: z.string().optional(),
});
export type Trend = z.infer<typeof TrendSchema>;

// ─── Branding / stores ───────────────────────────────────────────────────────

export const BrandVariantSchema = z.object({
  name: z.string(),
  slug: z.string(),
  logo: z.string(),
  colors: z.array(z.string()),
  tone: Tone,
  /** DESIGN.md content — brand design language document. */
  design_md: z.string().default(""),
});
export type BrandVariant = z.infer<typeof BrandVariantSchema>;

export const BrandingSchema = z.object({
  variants: z.array(BrandVariantSchema).length(3),
  selected_variant: z.string().optional(),
});
export type Branding = z.infer<typeof BrandingSchema>;

export const StoreSelectionSchema = z
  .object({
    brand_variant: z.string().optional(),
    asset_ids: z.array(z.string()).default([]),
    product_ids: z.array(z.string()).default([]),
    blog_ids: z.array(z.string()).default([]),
    site_review: z.string().default(""),
  })
  .default(() => ({
    asset_ids: [],
    product_ids: [],
    blog_ids: [],
    site_review: "",
  }));
export type StoreSelection = z.infer<typeof StoreSelectionSchema>;

export const StoreRefinementSchema = z.object({
  stage: z.string(),
  chat_feedback: z.string(),
  at: z.string(),
});
export type StoreRefinement = z.infer<typeof StoreRefinementSchema>;

export const StoreAnalyticsSchema = z.object({
  store_dimension: z.string(),
  events: z
    .array(
      z.enum([
        "product_view",
        "add_to_cart",
        "checkout_started",
        "purchase",
        "newsletter_subscribe",
        "blog_view",
        "promo_click",
        "search_used",
      ]),
    )
    .default([
      "product_view",
      "add_to_cart",
      "checkout_started",
      "purchase",
      "newsletter_subscribe",
      "blog_view",
      "promo_click",
      "search_used",
    ]),
});
export type StoreAnalytics = z.infer<typeof StoreAnalyticsSchema>;

export const StoreUrlsSchema = z.object({
  slug_path: z.string(),
  domain: z.string(),
  tunnel_route_id: z.string().optional(),
});
export type StoreUrls = z.infer<typeof StoreUrlsSchema>;

export const StoreCheckoutSchema = z
  .object({
    stripe_keys: z.object({ publishable: z.string(), secret: z.string() }).optional(),
    webhook_secret: z.string().optional(),
    cart_ui: z.boolean().default(false),
  })
  .default(() => ({ cart_ui: false }));
export type StoreCheckout = z.infer<typeof StoreCheckoutSchema>;

export const StorePrintfulSchema = z
  .object({
    synced_at: z.string().optional(),
    product_ids: z.array(z.string()).default([]),
  })
  .default(() => ({ product_ids: [] }));
export type StorePrintful = z.infer<typeof StorePrintfulSchema>;

export const StoreSearchSchema = z.object({
  minisearch_index: z.string().optional(),
  /** Build-stage SEO artifacts (PRD §4.6 AC3) — serialized sitemap + schema. */
  sitemap: z.string().optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
});
export type StoreSearch = z.infer<typeof StoreSearchSchema>;

export const StoreSchema = z.object({
  id: z.string().optional(),
  trend: z.string(),
  name: z.string().min(1),
  slug: z.string().min(1),
  status: StoreStatus.default("strategy_review"),
  branding: BrandingSchema.optional(),
  selection: StoreSelectionSchema,
  refinements: z.array(StoreRefinementSchema).default([]),
  tone: Tone.optional(),
  urls: StoreUrlsSchema.optional(),
  analytics: StoreAnalyticsSchema.optional(),
  search: StoreSearchSchema.optional(),
  checkout: StoreCheckoutSchema,
  printful: StorePrintfulSchema,
});
export type Store = z.infer<typeof StoreSchema>;

// ─── Products ────────────────────────────────────────────────────────────────

export const ProductPricingSchema = z
  .object({
    base: z.number().min(0),
    compare_at: z.number().min(0).optional(),
    discount_pct: z.number().min(0).max(100).optional(),
  })
  .refine((p) => p.base >= 29.99, {
    message: "Unit-economics guardrail: price must be >= $29.99 (PRD §1.2)",
  });
export type ProductPricing = z.infer<typeof ProductPricingSchema>;

export const ProductPrintfulSchema = z.object({
  catalog_product_id: z.number().optional(),
  catalog_variant_ids: z.array(z.number()).default([]),
  sync_id: z.number().optional(),
  external_id: z.string().optional(),
  /** LOW-RES preview mockup URL (strategy stage — PRD §4.5, nothing live). */
  preview_url: z.string().optional(),
  /** Final HD mockup URL — set only at Store review approval (PRD §4.7). */
  mockup_url: z.string().optional(),
});
export type ProductPrintful = z.infer<typeof ProductPrintfulSchema>;

export const ProductPdpSchema = z.object({
  title: z.string(),
  description: z.string(),
  copy: z.string(),
});
export type ProductPdp = z.infer<typeof ProductPdpSchema>;

export const ProductSchema = z.object({
  id: z.string().optional(),
  store: z.string(),
  name: z.string().min(1),
  type: ProductType,
  printful: ProductPrintfulSchema,
  pricing: ProductPricingSchema,
  mockups: z.array(z.string()).default([]),
  pdp: ProductPdpSchema.optional(),
  status: z.string().default("draft"),
});
export type Product = z.infer<typeof ProductSchema>;

// ─── Blog posts ──────────────────────────────────────────────────────────────

export const BlogSeoSchema = z.object({
  title: z.string().default(""),
  meta: z.string().default(""),
  schema: z.record(z.string(), z.unknown()).default({}),
  /** Unsplash illustration URL (PRD §6.9) — stored here as a URL string. */
  illustration: z.string().optional(),
});
export type BlogSeo = z.infer<typeof BlogSeoSchema>;

export const BlogPostSchema = z.object({
  id: z.string().optional(),
  store: z.string(),
  title: z.string().min(1),
  slug: z.string().min(1),
  content: z.string().default(""),
  illustration: z.string().optional(),
  status: BlogPostStatus.default("draft"),
  seo: BlogSeoSchema,
  published_at: z.string().optional(),
});
export type BlogPost = z.infer<typeof BlogPostSchema>;

// ─── Customers ───────────────────────────────────────────────────────────────

export const CustomerSchema = z.object({
  id: z.string().optional(),
  name: z.string().default(""),
  email: z.string().email(),
  addresses: z.array(z.record(z.string(), z.unknown())).default([]),
});
export type Customer = z.infer<typeof CustomerSchema>;

// ─── Orders ──────────────────────────────────────────────────────────────────

export const OrderItemSchema = z.object({
  product: z.string(),
  variant: z.string(),
  qty: z.number().int().min(1),
  unit_price: z.number().min(0),
});
export type OrderItem = z.infer<typeof OrderItemSchema>;

export const OrderAmountsSchema = z.object({
  subtotal: z.number().min(0),
  shipping: z.number().min(0).default(0),
  tax: z.number().min(0).default(0),
  total: z.number().min(0),
});
export type OrderAmounts = z.infer<typeof OrderAmountsSchema>;

export const OrderPrintfulSchema = z.object({
  order_id: z.number().optional(),
  status: z.string().default(""),
});
export type OrderPrintful = z.infer<typeof OrderPrintfulSchema>;

export const OrderSchema = z.object({
  id: z.string().optional(),
  store: z.string(),
  stripe_checkout_session_id: z.string().min(1),
  customer: z.string(),
  items: z.array(OrderItemSchema).default([]),
  amounts: OrderAmountsSchema,
  status: OrderStatus.default("created"),
  printful: OrderPrintfulSchema,
});
export type Order = z.infer<typeof OrderSchema>;

// ─── Refresh proposals ───────────────────────────────────────────────────────

export const RefreshSuggestionSchema = z.object({
  type: z.enum(["brand", "store", "blog", "product", "concept_sku"]),
  summary: z.string(),
  rationale: z.string(),
  /** Low-res preview asset URLs (image gen, bounded cost — PRD §4.10.1). */
  assets: z.array(z.string()).default([]),
});
export type RefreshSuggestion = z.infer<typeof RefreshSuggestionSchema>;

export const RefreshProposalSchema = z.object({
  id: z.string().optional(),
  store: z.string(),
  trend: z.string(),
  period: z.string(),
  trend_evolution: z
    .object({
      scores: z.record(z.string(), z.number()).default({}),
      total_score: z.number().optional(),
      risks: z.record(z.string(), z.number()).default({}),
      risk_score: z.number().optional(),
      lifecycle_delta: z.string().default(""),
      kpi_deltas: z.record(z.string(), z.number()).default({}),
    })
    .default(() => ({
      scores: {},
      risks: {},
      lifecycle_delta: "",
      kpi_deltas: {},
    })),
  suggestions: z.array(RefreshSuggestionSchema).default([]),
  status: RefreshProposalStatus.default("proposed"),
  applied_at: z.string().optional(),
});
export type RefreshProposal = z.infer<typeof RefreshProposalSchema>;

// ─── Agent runs ──────────────────────────────────────────────────────────────

export const AgentRunStatus = z.enum(["pending", "running", "ok", "failed"]);
export type AgentRunStatus = z.infer<typeof AgentRunStatus>;

export const AgentRunSchema = z.object({
  id: z.string().optional(),
  trend: z.string().optional(),
  store: z.string().optional(),
  stage: AgentRunStage,
  status: AgentRunStatus,
  hermes_run_id: z.string().optional(),
  output: z.record(z.string(), z.unknown()).default({}),
  duration_ms: z.number().default(0),
  error: z.string().optional(),
  feedback: z.string().optional(),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

// ─── Settings ────────────────────────────────────────────────────────────────

export const ScoringWeightsSchema = z.object({
  velocity: z.number().min(0).max(1),
  sensitivity: z.number().min(0).max(1),
  competition: z.number().min(0).max(1),
  sustainability: z.number().min(0).max(1),
});
export type ScoringWeights = z.infer<typeof ScoringWeightsSchema>;

export const SourcesEnabledSchema = z.object({
  google_news: z.boolean().default(true),
  serpapi_trends: z.boolean().default(true),
  x_trends: z.boolean().default(true),
  external_events: z.boolean().default(true),
});
export type SourcesEnabled = z.infer<typeof SourcesEnabledSchema>;

export const DomainsSettingsSchema = z.object({
  root: z.string(),
  backoffice: z.string(),
});
export type DomainsSettings = z.infer<typeof DomainsSettingsSchema>;

export const AnalyticsSettingsSchema = z.object({
  ga4_property_id: z.string().default(""),
  gcp_project_id: z.string().default(""),
  gcp_service_account_email: z.string().default(""),
});
export type AnalyticsSettings = z.infer<typeof AnalyticsSettingsSchema>;

export const SettingsSchema = z.record(z.string(), z.unknown());
export type Settings = z.infer<typeof SettingsSchema>;

// ─── Compiled validation helpers ─────────────────────────────────────────────

export const validateTrendReport = TrendReportSchema.safeParse;
export const validateEvaluation = EvaluationSchema.safeParse;
export const validateMarketingAnalysis = MarketingAnalysisSchema.safeParse;
export const validateScoringOutput = ScoringOutputSchema.safeParse;
export const validateTrend = TrendSchema.safeParse;
export const validateStore = StoreSchema.safeParse;
export const validateProduct = ProductSchema.safeParse;
export const validateBlogPost = BlogPostSchema.safeParse;
export const validateCustomer = CustomerSchema.safeParse;
export const validateOrder = OrderSchema.safeParse;
export const validateRefreshProposal = RefreshProposalSchema.safeParse;
