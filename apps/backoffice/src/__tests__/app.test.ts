import { describe, expect, test } from "bun:test";
import type { ReassessReport } from "@trendy/operate";
import type { M1PipelineReport } from "@trendy/pipeline";
import type {
  AgentRun,
  BlogPost,
  Order,
  Product,
  RefreshProposal,
  ScoringWeights,
  SourcesEnabled,
  Store,
  Trend,
} from "@trendy/shared";
import type {
  ApproveLiveReport,
  BuildPipelineReport,
  ChatRefinementResult,
  StrategyPipelineReport,
} from "@trendy/strategy";
import { handleRequest } from "../app.js";
import { sessionCookie } from "../auth.js";
import type { BackofficeContext, ManualTrendInput, TrendFilters } from "../context.js";

// ─── In-memory context (PRD §8 seam) ────────────────────────────────────────

const DEFAULT_WEIGHTS: ScoringWeights = {
  velocity: 0.35,
  sensitivity: 0.25,
  competition: 0.2,
  sustainability: 0.2,
};

function makeTrend(overrides: Partial<Trend> = {}): Trend {
  return {
    title: "pet owners holiday gift guide",
    slug: "pet-owners-holiday-gift-guide",
    category: "lifestyle",
    tags: ["pets"],
    source: "detected",
    geography: "WW",
    geography_detail: "",
    demographics: {},
    status: "ready",
    identification_date: "2026-08-08T00:00:00.000Z",
    score_velocity: 7,
    score_sensitivity: 6,
    score_competition: 5,
    score_sustainability: 6,
    total_score: 6.15,
    evaluation: {
      lifecycle: "ascending",
      potential: "standard",
      rationale: "fixture",
      velocity: { score: 7, rationale: "r" },
      sensitivity: { score: 6, rationale: "r" },
      competition: { score: 5, rationale: "r" },
      sustainability: { score: 6, rationale: "r" },
    },
    report: {
      category: "lifestyle",
      tags: ["pets"],
      signal: "s",
      issue: "i",
      interpretability: "int",
      rationale: "rat",
      sustainability: "sus",
      vibe: "v",
      flags: {
        copyright: false,
        political: false,
        adult: false,
        health: false,
        sensitivity: false,
      },
    },
    risk_factors: [],
    fast_track: false,
    ...overrides,
  };
}

function makeToken(email: string, role: string): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ email, role, exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `${header}.${payload}.sig`;
}

const SUPERUSER_TOKEN = makeToken("admin@trendy.example.com", "super_user");

// ─── M2 fixtures ─────────────────────────────────────────────────────────────

function makeStore(overrides: Partial<Store> = {}): Store {
  return {
    id: "s1",
    trend: "t1",
    name: "Pet Parent Parade",
    slug: "pet-parent-parade",
    status: "strategy_review",
    branding: {
      variants: [
        {
          name: "Modern Minimal",
          slug: "modern-minimal",
          logo: "M",
          colors: ["#1d4ed8", "#facc15"],
          tone: "conservative",
          design_md: "Clean sans-serif wordmark with a subtle paw icon; light, airy layouts.",
        },
        {
          name: "Bold & Playful",
          slug: "bold-playful",
          logo: "P",
          colors: ["#e11d48", "#0ea5e9"],
          tone: "catchy",
          design_md: "Rounded display type, punchy two-tone palette, confetti accents.",
        },
        {
          name: "Edgy Dark",
          slug: "edgy-dark",
          logo: "E",
          colors: ["#0f172a", "#f97316"],
          tone: "aggressive",
          design_md: "High-contrast dark theme with bold orange highlights and stencil type.",
        },
      ],
    },
    selection: {
      asset_ids: [
        "https://images.unsplash.com/photo-1?w=400&q=60",
        "https://images.unsplash.com/photo-2?w=400&q=60",
        "https://images.unsplash.com/photo-3?w=400&q=60",
      ],
      product_ids: ["p1", "p2", "p3"],
      blog_ids: ["b1", "b2", "b3", "b4", "b5", "b6"],
      site_review:
        "Homepage, collections, PDPs, blog and search index are ready for review. Search index built from 3 products and 6 posts.",
    },
    refinements: [],
    tone: "catchy",
    urls: { slug_path: "/pet-parent-parade", domain: "pet-parent-parade.trendy.example.com" },
    analytics: {
      store_dimension: "pet_parent_parade",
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
    search: { minisearch_index: '{"documents":[]}' },
    checkout: { cart_ui: false },
    printful: { product_ids: [] },
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    store: "s1",
    name: "Classic Tee",
    type: "tshirt",
    printful: { catalog_product_id: 71, catalog_variant_ids: [101, 102, 103], external_id: "p1" },
    pricing: { base: 32.99, compare_at: 43.99, discount_pct: 25 },
    mockups: [],
    pdp: { title: "Classic Tee", description: "desc", copy: "copy" },
    status: "draft",
    ...overrides,
  };
}

function makeBlogPost(overrides: Partial<BlogPost> = {}): BlogPost {
  return {
    id: "b1",
    store: "s1",
    title: "Why Everyone Is Talking About Pet Gifts",
    slug: "why-everyone-is-talking-about-pet-gifts",
    content: "lorem ipsum",
    status: "draft",
    seo: {
      title: "Why Everyone Is Talking About Pet Gifts",
      meta: "meta",
      schema: {},
      illustration: "https://images.unsplash.com/photo-9?w=1200&q=80",
    },
    ...overrides,
  };
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "o1",
    store: "s1",
    stripe_checkout_session_id: "cs_test_1",
    customer: "c1",
    items: [{ product: "Classic Tee", variant: "M", qty: 1, unit_price: 32.99 }],
    amounts: { subtotal: 32.99, shipping: 4.99, tax: 0, total: 37.98 },
    status: "fulfilled",
    printful: { order_id: 9001, status: "fulfilled" },
    ...overrides,
  };
}

function makeRefreshProposal(overrides: Partial<RefreshProposal> = {}): RefreshProposal {
  return {
    id: "rp1",
    store: "s1",
    trend: "t1",
    period: "2026-W31",
    trend_evolution: {
      scores: { velocity: 7, sensitivity: 6, competition: 5, sustainability: 6 },
      total_score: 6.2,
      risks: { copyright: 1 },
      risk_score: 1,
      lifecycle_delta: "ascending → peaking",
      kpi_deltas: { orders: 0, revenue: 0 },
    },
    suggestions: [
      {
        type: "brand",
        summary: "Refresh the brand voice",
        rationale: "Trend velocity is rising; rotate the brand tone.",
        assets: ["https://images.unsplash.com/photo-7?w=400&q=60"],
      },
      {
        type: "store",
        summary: "Rotate the homepage hero",
        rationale: "New angle for the week.",
        assets: [],
      },
      {
        type: "blog",
        summary: "Publish a gift-ideas post",
        rationale: "Holiday intent is climbing.",
        assets: [],
      },
      {
        type: "product",
        summary: "Add a mug variant",
        rationale: "Mugs convert well in this niche.",
        assets: [],
      },
      {
        type: "concept_sku",
        summary: "Test a tote concept",
        rationale: "Low-cost SKU experiment.",
        assets: [],
      },
    ],
    status: "proposed",
    ...overrides,
  };
}

class MemoryBackofficeContext implements BackofficeContext {
  trends = new Map<string, Trend>();
  agentRuns: AgentRun[] = [];
  signals = 34;
  weights: ScoringWeights = { ...DEFAULT_WEIGHTS };
  sources: SourcesEnabled = {
    google_news: true,
    serpapi_trends: true,
    x_trends: true,
    external_events: true,
  };
  spend: Record<string, unknown>[] = [];
  detectionRuns = 0;
  stores = new Map<string, Store>();
  products = new Map<string, Product>();
  posts = new Map<string, BlogPost>();
  orders: Order[] = [];
  refreshProposals = new Map<string, RefreshProposal>();
  storeSeq = 1;
  proposalSeq = 1;

  constructor() {
    this.trends.set("t1", makeTrend({ id: "t1" }));
    this.trends.set(
      "t2",
      makeTrend({
        id: "t2",
        title: "admin launches policy",
        slug: "admin-launches-policy",
        total_score: 7.4,
        status: "identified",
      }),
    );
    // An approved trend that can spawn a store (PRD §4.5).
    this.trends.set(
      "t3",
      makeTrend({
        id: "t3",
        title: "cozy reading nook essentials",
        slug: "cozy-reading-nook-essentials",
        total_score: 6.8,
        status: "approved",
      }),
    );
    // A default store in strategy_review with 3 products + 6 blog drafts.
    this.stores.set("s1", makeStore());
    const names = ["Classic Tee", "Ceramic Mug", "Canvas Tote"];
    for (let i = 0; i < 3; i++) {
      const p = makeProduct({ id: `p${i + 1}`, store: "s1", name: names[i] });
      this.products.set(p.id!, p);
    }
    for (let i = 0; i < 6; i++) {
      const b = makeBlogPost({ id: `b${i + 1}`, store: "s1" });
      this.posts.set(b.id!, b);
    }
    this.orders = [makeOrder()];
    this.refreshProposals.set("rp1", makeRefreshProposal());
  }

  async authenticate(email: string, password: string) {
    if (email === "admin@trendy.example.com" && password === "change-me-admin-password") {
      return { token: SUPERUSER_TOKEN, role: "super_user" };
    }
    return null;
  }

  async listTrends(filters: TrendFilters): Promise<Trend[]> {
    let out = [...this.trends.values()];
    if (filters.status && filters.status !== "all")
      out = out.filter((t) => t.status === filters.status);
    if (filters.geography) out = out.filter((t) => t.geography === filters.geography);
    if (filters.minScore !== undefined)
      out = out.filter((t) => (t.total_score ?? 0) >= filters.minScore!);
    if (filters.minSensitivity !== undefined)
      out = out.filter((t) => (t.score_sensitivity ?? 0) >= filters.minSensitivity!);
    if (filters.q)
      out = out.filter((t) => t.title.toLowerCase().includes(filters.q!.toLowerCase()));
    return out;
  }

  async countSignals(): Promise<number> {
    return this.signals;
  }

  async getTrend(id: string): Promise<Trend | undefined> {
    return this.trends.get(id);
  }

  private assertReady(trend: Trend): void {
    if (trend.status !== "ready") {
      throw new Error("Only `ready` trends can be approved (PRD §3.4).");
    }
  }

  async approveTrend(id: string): Promise<Trend> {
    const trend = this.trends.get(id);
    if (!trend) throw new Error("Trend not found");
    this.assertReady(trend);
    const updated = {
      ...trend,
      status: "approved" as const,
      approved_at: new Date().toISOString(),
    };
    this.trends.set(id, updated);
    return updated;
  }

  async dismissTrend(id: string): Promise<Trend> {
    const trend = this.trends.get(id);
    if (!trend) throw new Error("Trend not found");
    this.assertReady(trend);
    const updated = {
      ...trend,
      status: "dismissed" as const,
      dismissed_at: new Date().toISOString(),
    };
    this.trends.set(id, updated);
    return updated;
  }

  async runDetection(): Promise<M1PipelineReport> {
    this.detectionRuns += 1;
    return {
      detect: {
        ok: true,
        signalsFetched: 34,
        signalsNew: 0,
        clusters: 0,
        trendsCreated: 0,
        trendsSkipped: 0,
        degraded: ["serpapi_trends"],
        errors: [],
        agentRunIds: [],
      },
      report: { ok: true, stage: "report", processed: 0, succeeded: 0, failed: [] },
      score: { ok: true, stage: "score", processed: 0, succeeded: 0, failed: [] },
      analyze: { ok: true, stage: "analyze", processed: 0, succeeded: 0, failed: [] },
    };
  }

  async createManualTrend(input: ManualTrendInput): Promise<Trend> {
    const slug = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const trend = makeTrend({
      id: "manual-1",
      title: input.title,
      slug,
      source: "manual",
      status: "ready",
      category: input.category ?? "",
      tags: input.tags ?? [],
      geography: input.geography ?? "WW",
    });
    this.trends.set("manual-1", trend);
    return trend;
  }

  async listAgentRuns(limit = 50): Promise<AgentRun[]> {
    return this.agentRuns.slice(0, limit);
  }

  async getSettings() {
    return {
      scoringWeights: this.weights,
      sourcesEnabled: this.sources,
      domains: { primary: "trendy.example.com", backoffice: "backoffice.trendy.example.com" },
      llmModel: "grok-4.5",
    };
  }

  async updateSettings(patch: {
    scoringWeights?: ScoringWeights;
    sourcesEnabled?: SourcesEnabled;
  }): Promise<void> {
    if (patch.scoringWeights) this.weights = { ...patch.scoringWeights };
    if (patch.sourcesEnabled) this.sources = { ...patch.sourcesEnabled };
  }

  async listSpend(): Promise<Record<string, unknown>[]> {
    return this.spend;
  }

  async addSpend(entry: Record<string, unknown>): Promise<Record<string, unknown>> {
    const created = { id: `sp-${this.spend.length + 1}`, ...entry };
    this.spend.push(created);
    return created;
  }

  // ─── M2: stores / strategy / build / live ────────────────────────────────

  async listStores(status: Store["status"] | "all" = "all"): Promise<Store[]> {
    const all = [...this.stores.values()];
    return status === "all" ? all : all.filter((s) => s.status === status);
  }

  async getStore(idOrSlug: string): Promise<Store | undefined> {
    return this.stores.get(idOrSlug) ?? [...this.stores.values()].find((s) => s.slug === idOrSlug);
  }

  async runStrategyForTrend(trendId: string): Promise<StrategyPipelineReport> {
    const trend = this.trends.get(trendId);
    if (!trend) throw new Error("Trend not found");
    if (trend.status !== "approved") {
      throw new Error(`Only approved trends can spawn stores (got '${trend.status}') — PRD §3.4.`);
    }
    const existing = [...this.stores.values()].find((s) => s.trend === trendId);
    if (existing) {
      return { store: existing, skipped: true, stages: [], products: 0, blogPosts: 0, concepts: 0 };
    }
    const id = `s${this.storeSeq++}`;
    const store = makeStore({
      id,
      trend: trendId,
      name: trend.title.replace(/\b\w/g, (c) => c.toUpperCase()),
      slug: trend.slug,
    });
    this.stores.set(id, store);
    return {
      store,
      skipped: false,
      stages: [
        { stage: "brand", ok: true, processed: 3 },
        { stage: "products", ok: true, processed: 3 },
        { stage: "copy", ok: true, processed: 3 },
        { stage: "assets", ok: true, processed: 18 },
        { stage: "site", ok: true, processed: 1 },
      ],
      products: 3,
      blogPosts: 6,
      concepts: 18,
    };
  }

  async selectBrandVariant(storeId: string, variantSlug: string): Promise<Store> {
    const store = await this.getStore(storeId);
    if (!store) throw new Error("Store not found");
    const variant = store.branding?.variants.find((v) => v.slug === variantSlug);
    if (!variant) throw new Error(`Unknown brand variant '${variantSlug}'`);
    const updated: Store = {
      ...store,
      selection: { ...store.selection, brand_variant: variantSlug },
      branding: { ...store.branding!, selected_variant: variantSlug },
      tone: variant.tone,
    };
    this.stores.set(store.id!, updated);
    return updated;
  }

  async chatRefinement(storeId: string, message: string): Promise<ChatRefinementResult> {
    const store = await this.getStore(storeId);
    if (!store) throw new Error("Store not found");
    const updated: Store = {
      ...store,
      refinements: [
        ...(store.refinements ?? []),
        { stage: "chat", chat_feedback: message, at: new Date().toISOString() },
      ],
    };
    this.stores.set(store.id!, updated);
    return {
      reply: `Fixture strategist: noted "${message}".`,
      store: updated,
      rerunStages: ["brand", "assets", "products", "site", "copy"],
    };
  }

  async approveStrategy(storeId: string): Promise<Store> {
    const store = await this.getStore(storeId);
    if (!store) throw new Error("Store not found");
    if (store.status !== "strategy_review") {
      throw new Error(`Cannot approve strategy from '${store.status}' (PRD §4.5 AC6).`);
    }
    const updated: Store = { ...store, status: "building" };
    this.stores.set(store.id!, updated);
    return updated;
  }

  async runBuild(storeId: string): Promise<BuildPipelineReport> {
    const store = await this.getStore(storeId);
    if (!store) throw new Error("Store not found");
    if (store.status !== "building") {
      throw new Error(`Cannot build from '${store.status}' (PRD §4.6).`);
    }
    const updated: Store = {
      ...store,
      status: "store_review",
      search: { ...store.search, sitemap: "<urlset></urlset>", schema: { "@type": "Store" } },
    };
    this.stores.set(store.id!, updated);
    for (const p of this.productsByStore(store.id!)) {
      this.products.set(p.id!, {
        ...p,
        status: "final",
        printful: { ...p.printful, mockup_url: "https://images.unsplash.com/photo-5?w=1200&q=80" },
      });
    }
    for (const b of this.postsByStore(store.id!)) {
      this.posts.set(b.id!, { ...b, status: "final", published_at: new Date().toISOString() });
    }
    return {
      store: updated,
      stages: [{ stage: "seo", ok: true, processed: 1 }],
      products: this.productsByStore(store.id!).length,
      blogPosts: this.postsByStore(store.id!).length,
      searchIndex: {
        count: this.productsByStore(store.id!).length + this.postsByStore(store.id!).length,
      },
    };
  }

  async approveLive(storeId: string): Promise<ApproveLiveReport> {
    const store = await this.getStore(storeId);
    if (!store) throw new Error("Store not found");
    if (store.status !== "store_review") {
      throw new Error(`Cannot approve live from '${store.status}' (PRD §4.7).`);
    }
    const productIds = this.productsByStore(store.id!).map((p) => p.id!);
    const updated: Store = {
      ...store,
      status: "live",
      checkout: {
        stripe_keys: { publishable: "pk_test_placeholder", secret: "sk_test_placeholder" },
        webhook_secret: "whsec_trendy_dev",
        cart_ui: true,
      },
      printful: { synced_at: new Date().toISOString(), product_ids: productIds },
      urls: {
        slug_path: store.urls?.slug_path ?? `/${store.slug}`,
        domain: store.urls?.domain ?? "",
        tunnel_route_id: "trendy-dev",
      },
    };
    this.stores.set(store.id!, updated);
    return {
      store: updated,
      actions: [
        { action: "printful_sync", ok: true, detail: `synced ${productIds.length} products` },
        { action: "mockups_finalized", ok: true, detail: "hd mockups set" },
        { action: "cloudflare_route", ok: false, detail: "skipped — no Cloudflare credentials" },
        { action: "stripe_webhook", ok: true, detail: "webhook configured" },
      ],
    };
  }

  productsByStore(storeId: string): Product[] {
    return [...this.products.values()].filter((p) => p.store === storeId);
  }

  postsByStore(storeId: string): BlogPost[] {
    return [...this.posts.values()].filter((b) => b.store === storeId);
  }

  async listProductsByStore(storeId: string): Promise<Product[]> {
    return this.productsByStore(storeId);
  }

  async listBlogPostsByStore(storeId: string): Promise<BlogPost[]> {
    return this.postsByStore(storeId);
  }

  async listOrders(limit = 100): Promise<Order[]> {
    return this.orders.slice(0, limit);
  }

  // ─── M2: operate & optimize ──────────────────────────────────────────────

  async listRefreshProposals(limit = 50): Promise<RefreshProposal[]> {
    return [...this.refreshProposals.values()].slice(0, limit);
  }

  async approveRefreshProposal(id: string): Promise<RefreshProposal> {
    const p = this.refreshProposals.get(id);
    if (!p) throw new Error("Proposal not found");
    if (p.status !== "proposed") {
      throw new Error(`Cannot approve a '${p.status}' proposal (suggest-only, PRD §4.10.1).`);
    }
    const updated: RefreshProposal = { ...p, status: "approved" };
    this.refreshProposals.set(id, updated);
    return updated;
  }

  async dismissRefreshProposal(id: string): Promise<RefreshProposal> {
    const p = this.refreshProposals.get(id);
    if (!p) throw new Error("Proposal not found");
    if (p.status !== "proposed") {
      throw new Error(`Cannot dismiss a '${p.status}' proposal (suggest-only, PRD §4.10.1).`);
    }
    const updated: RefreshProposal = { ...p, status: "dismissed" };
    this.refreshProposals.set(id, updated);
    return updated;
  }

  async runReassessment(): Promise<ReassessReport> {
    const live = [...this.stores.values()].filter((s) => s.status === "live");
    const period = "2026-W32";
    let created = 0;
    for (const s of live) {
      const exists = [...this.refreshProposals.values()].some(
        (p) => p.store === s.id && p.period === period,
      );
      if (exists) continue;
      const id = `rp${this.proposalSeq++}`;
      this.refreshProposals.set(
        id,
        makeRefreshProposal({ id, store: s.id!, trend: s.trend, period }),
      );
      created += 1;
    }
    return { period, stores: live.length, proposals: created, skipped: 0, errors: [] };
  }

  async runOutcomeLoop(): Promise<{
    weights: ScoringWeights;
    rationale: string;
    evidence: { converting: number; nonConverting: number };
  }> {
    const converting = this.orders.filter((o) => o.status === "fulfilled").length;
    const nonConverting = this.orders.length - converting;
    return {
      weights: { ...DEFAULT_WEIGHTS },
      rationale: "fixture: no drift observed",
      evidence: { converting, nonConverting },
    };
  }
}

function authedHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { cookie: sessionCookie(SUPERUSER_TOKEN).split(";")[0]!, ...extra };
}

describe("back-office routes (PRD §5.1)", () => {
  test("login page renders for anonymous visitors", async () => {
    const res = await handleRequest(
      new Request("http://localhost/"),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toContain("Super-user login");
  });

  test("login rejects bad credentials", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "admin@trendy.example.com", password: "wrong" }),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(401);
  });

  test("login accepts a super_user and sets the session cookie", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "admin@trendy.example.com",
          password: "change-me-admin-password",
        }),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("trendy_session=");
    expect(await res.json()).toEqual({ ok: true, email: "admin@trendy.example.com" });
  });

  test("JSON API is auth-gated", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(new Request("http://localhost/api/trends"), ctx);
    expect(res.status).toBe(401);
  });

  test("trends page requires auth and redirects to /login", async () => {
    const res = await handleRequest(
      new Request("http://localhost/trends"),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("/login");
  });

  test("GET /api/trends lists trends for an authenticated session", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: Trend[] };
    expect(body.items).toHaveLength(3);
    expect(body.items.map((t) => t.slug)).toContain("pet-owners-holiday-gift-guide");
  });

  test("GET /api/trends applies filters", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends?status=identified", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    const body = (await res.json()) as { items: Trend[] };
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.slug).toBe("admin-launches-policy");
  });

  test("POST /api/trends creates a manual trend through the pipeline", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ title: "Cozy Reading Nook Essentials", category: "home" }),
      }),
      ctx,
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { trend: Trend };
    expect(body.trend.source).toBe("manual");
    expect(body.trend.status).toBe("ready");
    expect(ctx.trends.has("manual-1")).toBe(true);
  });

  test("POST /api/trends requires a title", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({}),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(400);
  });

  test("approve action advances a ready trend to approved", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1/action", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "approve" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { trend: Trend };
    expect(body.trend.status).toBe("approved");
    expect(ctx.trends.get("t1")?.status).toBe("approved");
  });

  test("approve is rejected for non-ready trends (PRD §3.4 gate)", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t2/action", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "approve" }),
      }),
      ctx,
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("Only `ready` trends");
    expect(ctx.trends.get("t2")?.status).toBe("identified");
  });

  test("dismiss action moves a ready trend to dismissed", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1/action", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "dismiss" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { trend: Trend }).trend.status).toBe("dismissed");
  });

  test("trend detail page renders report, scores and risk", async () => {
    const res = await handleRequest(
      new Request("http://localhost/trends/t1", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("pet owners holiday gift guide");
    expect(html).toContain("6.15"); // total_score
    expect(html).toContain("Risk");
  });

  test("GET /api/trends/:id returns the trend as JSON", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { trend: Trend }).trend.slug).toBe(
      "pet-owners-holiday-gift-guide",
    );
  });

  test("PATCH /api/trends/:id approves via status body", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1", {
        method: "PATCH",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ status: "approved" }),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { trend: Trend }).trend.status).toBe("approved");
  });

  test("POST /api/pipeline/run triggers detection", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/pipeline/run", {
        method: "POST",
        headers: authedHeaders(),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(ctx.detectionRuns).toBe(1);
    expect((await res.json()) as object).toMatchObject({ detect: { trends_created: 0 } });
  });

  test("settings are readable and updatable", async () => {
    const ctx = new MemoryBackofficeContext();
    const getRes = await handleRequest(
      new Request("http://localhost/api/settings", { headers: authedHeaders() }),
      ctx,
    );
    expect(getRes.status).toBe(200);
    const before = (await getRes.json()) as { settings: { scoringWeights: ScoringWeights } };
    expect(before.settings.scoringWeights.velocity).toBe(0.35);

    const putRes = await handleRequest(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({
          scoringWeights: {
            velocity: 0.5,
            sensitivity: 0.2,
            competition: 0.15,
            sustainability: 0.15,
          },
        }),
      }),
      ctx,
    );
    expect(putRes.status).toBe(200);
    expect(ctx.weights.velocity).toBe(0.5);
  });

  test("GET /api/agent-runs returns the audit trail", async () => {
    const ctx = new MemoryBackofficeContext();
    ctx.agentRuns = [
      { id: "r1", stage: "detect", status: "ok", output: {}, duration_ms: 5 },
      { id: "r2", stage: "report", status: "ok", output: {}, duration_ms: 7 },
    ];
    const res = await handleRequest(
      new Request("http://localhost/api/agent-runs", { headers: authedHeaders() }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { items: AgentRun[] }).items).toHaveLength(2);
  });

  test("unknown routes 404", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/nope", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(404);
  });

  // ─── M2: stores / strategy / review / operate ───────────────────────────

  test("GET /stores lists stores with a status filter", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/stores", { headers: authedHeaders() }),
      ctx,
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Pet Parent Parade");
    expect(html).toContain("strategy_review");

    const filtered = await handleRequest(
      new Request("http://localhost/stores?status=live", { headers: authedHeaders() }),
      ctx,
    );
    expect((await filtered.text()).includes("Pet Parent Parade")).toBe(false);
  });

  test("GET /api/stores returns stores as JSON", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/stores", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: Store[] };
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.slug).toBe("pet-parent-parade");
  });

  test("store pages require auth", async () => {
    const res = await handleRequest(
      new Request("http://localhost/stores"),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(302);
  });

  test("store detail page renders variants, concepts, products, posts and runs", async () => {
    const res = await handleRequest(
      new Request("http://localhost/stores/s1", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Pet Parent Parade");
    expect(html).toContain("Brand variants");
    expect(html).toContain("Bold &amp; Playful");
    expect(html).toContain("Concept assets");
    expect(html).toContain("Classic Tee");
    expect(html).toContain("Why Everyone Is Talking About Pet Gifts");
    expect(html).toContain("Chat refinement");
    expect(html).toContain("Approve strategy");
  });

  test("POST /api/trends/:id/strategy rejects non-approved trends", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1/strategy", {
        method: "POST",
        headers: authedHeaders(),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("Only approved trends");
  });

  test("POST /api/trends/:id/strategy generates a store for an approved trend", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t3/strategy", {
        method: "POST",
        headers: authedHeaders(),
      }),
      ctx,
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { store: Store; skipped: boolean };
    expect(body.skipped).toBe(false);
    expect(body.store.status).toBe("strategy_review");
    expect(body.store.slug).toBe("cozy-reading-nook-essentials");
    expect(ctx.stores.has(body.store.id!)).toBe(true);
  });

  test("select_brand_variant updates the store selection and tone", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/stores/s1/strategy", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "select_variant", variant: "edgy-dark" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { store: Store };
    expect(body.store.selection.brand_variant).toBe("edgy-dark");
    expect(body.store.branding?.selected_variant).toBe("edgy-dark");
    expect(body.store.tone).toBe("aggressive");
  });

  test("approve strategy moves strategy_review → building", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/stores/s1/strategy", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "approve" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { store: Store }).store.status).toBe("building");
  });

  test("build moves building → store_review and finalizes content", async () => {
    const ctx = new MemoryBackofficeContext();
    await ctx.approveStrategy("s1");
    const res = await handleRequest(
      new Request("http://localhost/api/stores/s1/review", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "build" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { store: Store; searchIndex: { count: number } };
    expect(body.store.status).toBe("store_review");
    expect(body.searchIndex.count).toBe(9);
    expect(ctx.products.get("p1")?.status).toBe("final");
    expect(ctx.posts.get("b1")?.status).toBe("final");
  });

  test("approve_live runs the 4 mocked actions and moves store_review → live", async () => {
    const ctx = new MemoryBackofficeContext();
    await ctx.approveStrategy("s1");
    await ctx.runBuild("s1");
    const res = await handleRequest(
      new Request("http://localhost/api/stores/s1/review", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "approve_live" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { store: Store; actions: ApproveLiveReport["actions"] };
    expect(body.store.status).toBe("live");
    expect(body.actions.map((a) => a.action)).toEqual([
      "printful_sync",
      "mockups_finalized",
      "cloudflare_route",
      "stripe_webhook",
    ]);
    expect(body.store.checkout?.cart_ui).toBe(true);
    expect(body.store.printful?.synced_at).toBeTruthy();
  });

  test("chat refinement appends feedback and returns a reply", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/stores/s1/chat", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ message: "Make it playful for pet owners" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ChatRefinementResult;
    expect(body.reply).toContain("noted");
    expect(body.rerunStages).toContain("copy");
    expect(ctx.stores.get("s1")?.refinements).toHaveLength(1);
  });

  test("GET /api/orders returns orders", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/orders", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: Order[] };
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.amounts.total).toBe(37.98);
  });

  test("GET /refresh-proposals page renders proposals and actions", async () => {
    const res = await handleRequest(
      new Request("http://localhost/refresh-proposals", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("2026-W31");
    expect(html).toContain("concept_sku");
    expect(html).toContain("Run weekly reassessment");
  });

  test("PATCH /api/refresh-proposals/:id approves a proposed proposal", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/refresh-proposals/rp1", {
        method: "PATCH",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ status: "approved" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { proposal: RefreshProposal }).proposal.status).toBe("approved");
  });

  test("PATCH /api/refresh-proposals/:id dismisses a proposed proposal", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/refresh-proposals/rp1", {
        method: "PATCH",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ status: "dismissed" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { proposal: RefreshProposal }).proposal.status).toBe("dismissed");
  });

  test("POST /api/operate/reassess creates proposals for live stores only", async () => {
    const ctx = new MemoryBackofficeContext();
    // s1 is not live yet → no proposals created.
    const before = await handleRequest(
      new Request("http://localhost/api/operate/reassess", {
        method: "POST",
        headers: authedHeaders(),
      }),
      ctx,
    );
    expect(before.status).toBe(200);
    expect(((await before.json()) as ReassessReport).proposals).toBe(0);

    // Make s1 live, then a proposal appears.
    await ctx.approveStrategy("s1");
    await ctx.runBuild("s1");
    await ctx.approveLive("s1");
    const after = await handleRequest(
      new Request("http://localhost/api/operate/reassess", {
        method: "POST",
        headers: authedHeaders(),
      }),
      ctx,
    );
    const report = (await after.json()) as ReassessReport;
    expect(report.proposals).toBe(1);
    expect(report.stores).toBe(1);
  });

  test("POST /api/operate/outcome-loop returns a weights suggestion", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/operate/outcome-loop", {
        method: "POST",
        headers: authedHeaders(),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      weights: ScoringWeights;
      evidence: { converting: number; nonConverting: number };
    };
    expect(body.weights.velocity).toBe(0.35);
    expect(body.evidence.converting).toBe(1);
  });
});
