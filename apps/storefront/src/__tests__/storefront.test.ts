import { describe, expect, test } from "bun:test";
import { signWebhookPayload } from "@trendy/pod";
import { buildStoreDocs, StoreSearchIndex } from "@trendy/search";
import type { BlogPost, Order, Product, Store } from "@trendy/shared";
import { handleRequest } from "../app.js";
import type { StorefrontContext } from "../context.js";
import { sendOrderConfirmation } from "../messages.js";

// ─── Fixtures ────────────────────────────────────────────────────────────────

function makeStore(overrides: Partial<Store> = {}): Store {
  return {
    id: "s1",
    trend: "t1",
    name: "Field & Hearth",
    slug: "field-hearth",
    status: "live",
    branding: {
      variants: [
        {
          name: "Modern Minimal",
          slug: "modern-minimal",
          logo: "M",
          colors: ["#1d4ed8"],
          tone: "conservative",
          design_md: "Clean.",
        },
        {
          name: "Bold & Playful",
          slug: "bold-playful",
          logo: "P",
          colors: ["#e11d48"],
          tone: "catchy",
          design_md: "Punchy.",
        },
        {
          name: "Edgy Dark",
          slug: "edgy-dark",
          logo: "E",
          colors: ["#0f172a"],
          tone: "aggressive",
          design_md: "Contrast.",
        },
      ],
    },
    selection: {
      asset_ids: [],
      product_ids: ["p1", "p2", "p3"],
      blog_ids: ["b1"],
      site_review: "Search index built from 3 products and 1 post.",
    },
    refinements: [],
    tone: "catchy",
    urls: { slug_path: "/field-hearth", domain: "trendy.example.com" },
    analytics: {
      store_dimension: "field_hearth",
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
    checkout: {
      stripe_keys: { publishable: "pk_test_placeholder", secret: "sk_test_placeholder" },
      webhook_secret: "whsec_trendy_dev",
      cart_ui: true,
    },
    printful: { synced_at: "2026-08-08T00:00:00.000Z", product_ids: ["p1", "p2", "p3"] },
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    store: "s1",
    name: "Classic Tee",
    type: "tshirt",
    printful: {
      catalog_product_id: 71,
      catalog_variant_ids: [101, 102, 103],
      external_id: "p1",
      sync_id: 71001,
      preview_url: "https://images.unsplash.com/photo-1?w=400&q=60",
      mockup_url: "https://images.unsplash.com/photo-1?w=1200&q=80",
    },
    pricing: { base: 32.99, compare_at: 43.99, discount_pct: 25 },
    mockups: [],
    pdp: { title: "Classic Tee", description: "A soft everyday tee.", copy: "Made to order." },
    status: "final",
    ...overrides,
  };
}

function makeBlogPost(overrides: Partial<BlogPost> = {}): BlogPost {
  return {
    id: "b1",
    store: "s1",
    title: "Why Everyone Is Talking About Field Hearth",
    slug: "why-everyone-is-talking-about-field-hearth",
    content: "First paragraph of the post.\n\nSecond paragraph.",
    status: "final",
    seo: {
      title: "Why Everyone…",
      meta: "meta",
      schema: {},
      illustration: "https://images.unsplash.com/photo-9?w=1200&q=80",
    },
    published_at: "2026-08-01T00:00:00.000Z",
    ...overrides,
  };
}

/** Three distinct products with their own PDP copy (so the search index is realistic). */
function makeProducts(): Product[] {
  return [
    makeProduct({ id: "p1", name: "Classic Tee", type: "tshirt" }),
    makeProduct({
      id: "p2",
      name: "Ceramic Mug",
      type: "mug",
      pdp: {
        title: "Ceramic Mug",
        description: "A sturdy ceramic mug for your morning coffee.",
        copy: "Dishwasher safe.",
      },
    }),
    makeProduct({
      id: "p3",
      name: "Canvas Tote",
      type: "other",
      pdp: {
        title: "Canvas Tote",
        description: "A roomy canvas tote for everyday errands.",
        copy: "Reusable and strong.",
      },
    }),
  ];
}

function liveStoreWithIndex(): Store {
  const store = makeStore();
  const products = makeProducts();
  const posts = [makeBlogPost()];
  const docs = buildStoreDocs({
    storeSlug: store.slug,
    products: products.map((p) => ({ id: p.id!, name: p.name, pdp: p.pdp })),
    blogPosts: posts.map((b) => ({ id: b.id!, title: b.title, content: b.content })),
  });
  const built = StoreSearchIndex.fromDocs(docs).build();
  return {
    ...store,
    search: {
      minisearch_index: built.serialized,
      sitemap: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>/field-hearth/</loc></url></urlset>`,
      schema: { "@context": "https://schema.org", "@type": "OnlineStore", name: "Field & Hearth" },
    },
  };
}

class MemoryStorefrontContext implements StorefrontContext {
  stores = new Map<string, Store>();
  products = new Map<string, Product>();
  posts = new Map<string, BlogPost>();
  orders = new Map<string, Order>();
  customers = new Map<string, { id: string; email: string; name?: string }>();
  ga4PropertyId = "G-TEST123";
  orderSeq = 1;
  customerSeq = 1;

  constructor() {
    const live = liveStoreWithIndex();
    this.stores.set("s1", live);
    this.stores.set(
      "s2",
      makeStore({ id: "s2", slug: "review-store", name: "Review Store", status: "store_review" }),
    );
    for (const p of makeProducts()) this.products.set(p.id!, p);
    this.posts.set("b1", makeBlogPost());
  }

  async getStoreBySlug(slug: string): Promise<Store | undefined> {
    return [...this.stores.values()].find((s) => s.slug === slug);
  }
  async getStoreById(id: string): Promise<Store | undefined> {
    return this.stores.get(id);
  }
  async listLiveStores(): Promise<Store[]> {
    return [...this.stores.values()].filter((s) => s.status === "live");
  }
  async listProductsByStore(storeId: string): Promise<Product[]> {
    return [...this.products.values()].filter((p) => p.store === storeId);
  }
  async listBlogPostsByStore(storeId: string): Promise<BlogPost[]> {
    return [...this.posts.values()].filter((b) => b.store === storeId);
  }
  async getProductSyncVariantId(storeId: string, productName: string): Promise<number | undefined> {
    const product = [...this.products.values()].find(
      (p) => p.store === storeId && p.name === productName,
    );
    return product?.printful?.sync_id;
  }
  async upsertCustomer(input: { name?: string; email: string }): Promise<{ id: string }> {
    const existing = this.customers.get(input.email);
    if (existing) return { id: existing.id };
    const customer = { id: `c${this.customerSeq++}`, email: input.email, name: input.name };
    this.customers.set(input.email, customer);
    return { id: customer.id };
  }
  async findOrderBySession(sessionId: string): Promise<Order | undefined> {
    return [...this.orders.values()].find((o) => o.stripe_checkout_session_id === sessionId);
  }
  async createOrder(order: Order): Promise<Order> {
    const created = { ...order, id: `o${this.orderSeq++}` };
    this.orders.set(created.id!, created);
    return created;
  }
  async updateOrder(id: string, patch: Partial<Order>): Promise<Order> {
    const existing = this.orders.get(id);
    if (!existing) throw new Error("Order not found");
    const updated = { ...existing, ...patch };
    this.orders.set(id, updated);
    return updated;
  }
  async getGa4PropertyId(): Promise<string> {
    return this.ga4PropertyId;
  }
}

function webhookPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "evt_test_1",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_trendy_abc123",
        metadata: { store_id: "s1", store_slug: "field-hearth" },
        customer_details: { name: "Ada Lovelace", email: "ada@example.com" },
        customer_email: "ada@example.com",
        amount_total: 3798,
        currency: "usd",
        payment_status: "paid",
        line_items: { data: [{ description: "Classic Tee", quantity: 1 }] },
        ...overrides,
      },
    },
  };
}

async function postWebhook(
  ctx: MemoryStorefrontContext,
  payload: Record<string, unknown>,
  signature?: string,
): Promise<Response> {
  const raw = JSON.stringify(payload);
  const sig = signature ?? signWebhookPayload(raw, "whsec_trendy_dev");
  return handleRequest(
    new Request("http://localhost/webhooks/stripe", {
      method: "POST",
      headers: { "content-type": "application/json", "stripe-signature": sig },
      body: raw,
    }),
    ctx,
  );
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("storefront routes (PRD §5.2)", () => {
  test("root legal pages render", async () => {
    const ctx = new MemoryStorefrontContext();
    for (const [path, heading] of [
      ["/terms", "Terms of Service"],
      ["/privacy", "Privacy Policy"],
    ] as const) {
      const res = await handleRequest(new Request(`http://localhost${path}`), ctx);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain(heading);
    }
  });

  test("root index lists live stores", async () => {
    const res = await handleRequest(
      new Request("http://localhost/"),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Field &amp; Hearth");
    expect(html).not.toContain("Review Store");
  });

  test("homepage renders store, products and blog teasers", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth"),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Field &amp; Hearth");
    expect(html).toContain("Featured products");
    expect(html).toContain("Classic Tee");
    expect(html).toContain("Ceramic Mug");
    expect(html).toContain("Latest from the blog");
    // SEO: GA4 gtag + JSON-LD schema must render (regression: eta raw tag is <%~ %>).
    expect(html).toContain("G-TEST123");
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain("schema.org");
    // Cart badge must have its own x-data scope so Alpine binds $store.cart
    // (regression: standalone x-text outside any x-data never re-renders).
    expect(html).toContain('x-data x-text="$store.cart.count()"');
  });

  test("unknown tenant renders the store-not-found page", async () => {
    const res = await handleRequest(
      new Request("http://localhost/does-not-exist"),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(404);
    expect(await res.text()).toContain("Store not found");
  });

  test("reserved first segments 404", async () => {
    const ctx = new MemoryStorefrontContext();
    for (const p of ["/api/trends", "/admin", "/_/x", "/terms"]) {
      const res = await handleRequest(new Request(`http://localhost${p}`), ctx);
      expect([404, 200]).toContain(res.status);
    }
    expect((await handleRequest(new Request("http://localhost/api/trends"), ctx)).status).toBe(404);
  });

  test("collections list shows the 4 derived collections", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth/collections"),
      new MemoryStorefrontContext(),
    );
    const html = await res.text();
    expect(html).toContain("All Field &amp; Hearth products");
    expect(html).toContain("T-Shirts");
    expect(html).toContain("Mugs");
    expect(html).toContain("Accessories");
  });

  test("collection detail filters by product type", async () => {
    const ctx = new MemoryStorefrontContext();
    const mugs = await handleRequest(
      new Request("http://localhost/field-hearth/collections/mugs"),
      ctx,
    );
    const mugHtml = await mugs.text();
    expect(mugHtml).toContain("Ceramic Mug");
    expect(mugHtml).not.toContain("Classic Tee");

    const tees = await handleRequest(
      new Request("http://localhost/field-hearth/collections/tshirts"),
      ctx,
    );
    const teeHtml = await tees.text();
    expect(teeHtml).toContain("Classic Tee");
    expect(teeHtml).not.toContain("Ceramic Mug");

    // Accessories slug (from buildCollections) maps to product type "other"
    // (regression: filter used slug "other" and left the page empty).
    const accessories = await handleRequest(
      new Request("http://localhost/field-hearth/collections/accessories"),
      ctx,
    );
    expect(accessories.status).toBe(200);
    const accHtml = await accessories.text();
    expect(accHtml).toContain("Canvas Tote");
    expect(accHtml).not.toContain("Classic Tee");
    expect(accHtml).not.toContain("Ceramic Mug");
    expect(accHtml).not.toContain("Nothing here yet");
  });

  test("PDP resolves by id and by 1-based index (sitemap URLs)", async () => {
    const ctx = new MemoryStorefrontContext();
    const byId = await handleRequest(new Request("http://localhost/field-hearth/products/p2"), ctx);
    expect(byId.status).toBe(200);
    const byIdHtml = await byId.text();
    expect(byIdHtml).toContain("Ceramic Mug");
    // Alpine card JSON must render into x-data so the browser can bind the
    // click handler: quotes escaped for the HTML attribute, decodable back to
    // valid JSON (regression: raw JSON.stringfy output truncated the attribute).
    const xDataMatch = byIdHtml.match(/x-data="\{ card: (\{.*?\}) \}"/s);
    expect(xDataMatch).not.toBeNull();
    const decoded = (xDataMatch?.[1] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    const card = JSON.parse(decoded) as { name: string; price: number };
    expect(card.name).toBe("Ceramic Mug");
    expect(card.price).toBeGreaterThan(0);

    const byIndex = await handleRequest(
      new Request("http://localhost/field-hearth/products/1"),
      ctx,
    );
    expect(byIndex.status).toBe(200);
    expect(await byIndex.text()).toContain("Classic Tee");
  });

  test("blog list and detail render", async () => {
    const ctx = new MemoryStorefrontContext();
    const list = await handleRequest(new Request("http://localhost/field-hearth/blog"), ctx);
    expect(await list.text()).toContain("Why Everyone Is Talking About Field Hearth");

    const detail = await handleRequest(
      new Request("http://localhost/field-hearth/blog/why-everyone-is-talking-about-field-hearth"),
      ctx,
    );
    expect(detail.status).toBe(200);
    expect(await detail.text()).toContain("First paragraph of the post.");
  });

  test("search uses the in-process minisearch index", async () => {
    const ctx = new MemoryStorefrontContext();
    const res = await handleRequest(new Request("http://localhost/field-hearth/search?q=tee"), ctx);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("1 result(s)");
    expect(html).toContain("Classic Tee");

    const noHit = await handleRequest(
      new Request("http://localhost/field-hearth/search?q=zzz"),
      ctx,
    );
    expect(await noHit.text()).toContain("No matches");
  });

  test("cart page renders the Alpine checkout UI", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth/cart"),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Checkout");
    expect(html).toContain("/field-hearth/api/checkout");
  });

  test("cart success return wires the GA4 purchase event (PRD §5.2 event contract)", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth/cart"),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    // Banner + purchase event only fire when Stripe redirects back with ?status=success.
    expect(html).toContain("Thanks — your order is confirmed");
    expect(html).toContain("get('status') === 'success'");
    expect(html).toContain("trendyTrack('purchase'");
    expect(html).toContain("store_dimension: 'field-hearth'");
    expect(html).toContain("$store.cart.clear()");
  });

  test("every tenant page footer wires the GA4 newsletter_subscribe event (PRD §5.2)", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth"),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("trendyTrack('newsletter_subscribe'");
    expect(html).toContain("input[type=email]");
    expect(html).toContain("store_dimension: 'field-hearth'");
    expect(html).toContain("Subscribed");
  });

  test("sitemap.xml serves the build-stage sitemap", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth/sitemap.xml"),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/xml");
    expect(await res.text()).toContain("<urlset");
  });
});

describe("storefront checkout + webhook (PRD §4.8)", () => {
  test("checkout is rejected before live", async () => {
    const res = await handleRequest(
      new Request("http://localhost/review-store/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: [{ id: "p1", qty: 1 }] }),
      }),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(403);
  });

  test("checkout creates a mock session without a Stripe key", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: [{ id: "p2", qty: 2 }] }),
      }),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; sessionId: string; mock: boolean };
    expect(body.mock).toBe(true);
    expect(body.url).toContain("https://checkout.stripe.com/mock/");
    expect(body.sessionId).toContain("cs_test_trendy_");
  });

  test("checkout rejects unknown products", async () => {
    const res = await handleRequest(
      new Request("http://localhost/field-hearth/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: [{ id: "nope", qty: 1 }] }),
      }),
      new MemoryStorefrontContext(),
    );
    expect(res.status).toBe(400);
  });

  test("webhook with valid signature creates an order and submits it to the mock POD provider", async () => {
    const ctx = new MemoryStorefrontContext();
    const res = await postWebhook(ctx, webhookPayload());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; orderStatus: string; orderId: string };
    expect(body.ok).toBe(true);
    expect(body.orderStatus).toBe("submitted");
    const order = ctx.orders.get(body.orderId);
    expect(order?.printful?.order_id).toBeTruthy();
    expect(order?.items[0]?.product).toBe("Classic Tee");
    expect(ctx.customers.has("ada@example.com")).toBe(true);
  });

  test("duplicate webhook deliveries are idempotent", async () => {
    const ctx = new MemoryStorefrontContext();
    const payload = webhookPayload();
    await postWebhook(ctx, payload);
    const before = ctx.orders.size;
    const res = await postWebhook(ctx, payload);
    const body = (await res.json()) as { duplicate: boolean };
    expect(body.duplicate).toBe(true);
    expect(ctx.orders.size).toBe(before);
  });

  test("webhook rejects a bad signature", async () => {
    const res = await postWebhook(
      new MemoryStorefrontContext(),
      webhookPayload(),
      signWebhookPayload(JSON.stringify(webhookPayload()), "whsec_wrong"),
    );
    expect(res.status).toBe(400);
  });

  test("webhook is disabled for non-live stores", async () => {
    const ctx = new MemoryStorefrontContext();
    const payload = webhookPayload({
      id: "cs_test_trendy_xyz",
      metadata: { store_id: "s2", store_slug: "review-store" },
    });
    const res = await postWebhook(ctx, payload);
    expect(res.status).toBe(403);
  });
});

describe("order-confirmation email (PRD §4.6 messages)", () => {
  test("sendOrderConfirmation degrades to a logged skip without SMTP config", async () => {
    const saved: Record<string, string | undefined> = {};
    for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"] as const) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
    try {
      const result = await sendOrderConfirmation({
        to: "ada@example.com",
        storeName: "Field & Hearth",
        orderId: "o1",
      });
      expect(result.ok).toBe(false);
      expect(result.skipped).toBe(true);
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
