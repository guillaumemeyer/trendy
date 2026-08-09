/**
 * Storefront HTTP application (PRD §5.2, §4.8). One testable `handleRequest`
 * entry point: multi-tenant by first path segment, eta-rendered pages,
 * minisearch, GA4 gtag, Stripe Checkout session creation and the
 * `/webhooks/stripe` order pipeline (signature-verified, live-gated,
 * idempotent on `stripe_checkout_session_id`).
 */

import { logger } from "@trendy/logging";
import {
  type CheckoutWebhookPayload,
  createCheckoutSession,
  createPodProvider,
  processCheckoutSessionCompleted,
  verifyWebhookSignature,
} from "@trendy/pod";
import { StoreSearchIndex } from "@trendy/search";
import { type Order, type Product, type Store, slugify } from "@trendy/shared";
import { buildCollections, hashSeed } from "@trendy/strategy";
import type { StorefrontContext } from "./context.js";
import { sendOrderConfirmation } from "./messages.js";
import {
  renderBlogDetail,
  renderBlogList,
  renderCart,
  renderCollectionDetail,
  renderCollections,
  renderHome,
  renderIndex,
  renderLegal,
  renderPdp,
  renderSearch,
  renderSitemap,
  renderStoreNotFound,
} from "./views.js";

async function readBody(request: Request): Promise<Record<string, unknown>> {
  return (await request.json()) as Record<string, unknown>;
}

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

const RESERVED_SEGMENTS = new Set(["api", "admin", "_", "assets", "webhooks", "terms", "privacy"]);

/** Resolve a product by PB id, 1-based index (sitemap) or slugified name. */
function resolveProduct(products: Product[], ref: string): Product | undefined {
  const byId = products.find((p) => p.id === ref);
  if (byId) return byId;
  const idx = Number.parseInt(ref, 10);
  if (!Number.isNaN(idx) && idx >= 1 && idx <= products.length) {
    return products[idx - 1];
  }
  const wanted = slugify(ref);
  return products.find((p) => slugify(p.name) === wanted);
}

/**
 * Products belonging to a derived collection (all/tshirts/mugs/accessories).
 * Slugs come from `buildCollections` (PRD §5.2): accessories maps to type=other.
 */
function productsInCollection(products: Product[], collectionSlug: string): Product[] {
  if (collectionSlug === "all") return products;
  if (collectionSlug === "tshirts") return products.filter((p) => p.type === "tshirt");
  if (collectionSlug === "mugs") return products.filter((p) => p.type === "mug");
  if (collectionSlug === "accessories") return products.filter((p) => p.type === "other");
  return [];
}

/** Deterministic mock Checkout Session for the no-Stripe-key dev path (PRD §2.3). */
function mockCheckoutSession(
  store: Store,
  items: Array<{ id: string; name: string; price: number; qty: number }>,
): { id: string; url: string; status: string; amount_total: number; currency: string } {
  const amountTotal = items.reduce((n, i) => n + Math.round(i.price * 100) * i.qty, 0);
  const seed = `${store.id}:${items.map((i) => `${i.id}x${i.qty}`).join(",")}`;
  const id = `cs_test_trendy_${hashSeed(seed).toString(36).slice(0, 12)}`;
  return {
    id,
    url: `https://checkout.stripe.com/mock/${id}`,
    status: "open",
    amount_total: amountTotal,
    currency: "usd",
  };
}

async function handleCheckout(
  request: Request,
  ctx: StorefrontContext,
  store: Store,
): Promise<Response> {
  const body = await readBody(request);
  const rawItems = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
  if (rawItems.length === 0) return errorResponse("items are required", 400);

  const products = await ctx.listProductsByStore(store.id!);
  const items: Array<{ id: string; name: string; price: number; qty: number }> = [];
  for (const raw of rawItems) {
    const productId = String(raw.id ?? raw.productId ?? "");
    const product = resolveProduct(products, productId);
    if (!product) return errorResponse(`Unknown product '${productId}'`, 400);
    const qty = Math.max(1, Math.floor(Number(raw.qty ?? 1)));
    items.push({
      id: product.id!,
      name: product.name,
      price: product.pricing?.base ?? 0,
      qty,
    });
  }

  const origin = new URL(request.url).origin;
  const successUrl = `${origin}/${store.slug}/cart?status=success`;
  const cancelUrl = `${origin}/${store.slug}/cart?status=cancelled`;
  const secret = store.checkout?.stripe_keys?.secret;

  const result = await createCheckoutSession(
    {
      successUrl,
      cancelUrl,
      lineItems: items.map((i) => ({
        price_data: {
          currency: "usd",
          product_data: { name: i.name },
          unit_amount: Math.round(i.price * 100),
        },
        quantity: i.qty,
      })),
      metadata: { store_id: store.id!, store_slug: store.slug },
      idempotencyKey: `checkout-${store.id}-${items.map((i) => `${i.id}x${i.qty}`).join(",")}`,
    },
    secret,
  );

  if (result.ok && result.session) {
    logger.info(
      { store: store.slug, session: result.session.id },
      "storefront: checkout session created",
    );
    return jsonResponse({ url: result.session.url, sessionId: result.session.id });
  }
  if (result.error?.includes("not configured")) {
    const session = mockCheckoutSession(store, items);
    logger.info(
      { store: store.slug, session: session.id },
      "storefront: mock checkout session (no Stripe key)",
    );
    return jsonResponse({ url: session.url, sessionId: session.id, mock: true });
  }
  logger.error({ store: store.slug, error: result.error }, "storefront: checkout session failed");
  return errorResponse(result.error ?? "Checkout failed", 502);
}

async function handleStripeWebhook(request: Request, ctx: StorefrontContext): Promise<Response> {
  const raw = await request.text();
  let parsed: CheckoutWebhookPayload;
  try {
    parsed = JSON.parse(raw) as CheckoutWebhookPayload;
  } catch {
    return errorResponse("Webhook payload is not valid JSON", 400);
  }

  const storeId = parsed.data?.object?.metadata?.store_id;
  if (!storeId) return errorResponse("Webhook payload has no store_id metadata", 400);
  const store = await ctx.getStoreById(storeId);
  // Webhook route is enabled only at live (PRD §4.7 AC4, §4.8).
  if (store?.status !== "live") {
    return errorResponse("Store is not live — webhook disabled", 403);
  }

  const secret = store.checkout?.webhook_secret ?? "";
  const signature = request.headers.get("stripe-signature") ?? "";
  const verified = verifyWebhookSignature(raw, signature, secret);
  if (!verified.ok) {
    logger.warn(
      { store: store.slug, error: verified.error },
      "storefront: webhook signature invalid",
    );
    return errorResponse(verified.error, 400);
  }

  const result = await processCheckoutSessionCompleted(parsed, {
    orders: {
      findOrderBySession: (sessionId: string) => ctx.findOrderBySession(sessionId),
      createOrder: (order: Order) => ctx.createOrder(order),
      updateOrder: (id: string, patch: Partial<Order>) => ctx.updateOrder(id, patch),
    },
    customers: {
      upsertByEmail: (input: { name?: string; email: string }) => ctx.upsertCustomer(input),
    },
    pod: createPodProvider(),
    resolveSyncVariantId: (description: string) =>
      ctx.getProductSyncVariantId(store.id!, description),
  });

  if (!result.ok && !result.duplicate) {
    logger.error(
      { store: store.slug, error: result.error },
      "storefront: webhook processing failed",
    );
    return jsonResponse({ ok: false, error: result.error }, 500);
  }
  // After-sell / order-confirmation message (PRD §4.6 "Messages") — fire and
  // forget; degrades to a logged skip when SMTP is not configured.
  if (result.ok && result.order) {
    const customerEmail = parsed.data?.object?.customer_details?.email;
    if (customerEmail) {
      void sendOrderConfirmation({
        to: customerEmail,
        storeName: store.name,
        orderId: result.order.id ?? "",
      }).catch((error: unknown) =>
        logger.error({ error: String(error) }, "storefront: order confirmation failed"),
      );
    }
  }
  return jsonResponse({
    ok: true,
    duplicate: result.duplicate ?? false,
    orderId: result.order?.id,
    orderStatus: result.order?.status,
  });
}

export async function handleRequest(request: Request, ctx: StorefrontContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // ── Root-level routes (no tenant) ───────────────────────────────────────
  if (path === "/webhooks/stripe") {
    if (method !== "POST") return errorResponse("Method not allowed", 405);
    return handleStripeWebhook(request, ctx);
  }
  if (path === "/terms" && method === "GET") return htmlResponse(renderLegal("terms"));
  if (path === "/privacy" && method === "GET") return htmlResponse(renderLegal("privacy"));
  if (path === "/" && method === "GET") {
    return htmlResponse(renderIndex(await ctx.listLiveStores()));
  }
  if (method !== "GET" && method !== "POST") return errorResponse("Method not allowed", 405);

  // ── Tenant resolution: first path segment = store slug (PRD §5.2) ───────
  const segments = path.split("/").filter(Boolean);
  const [first, ...rest] = segments;
  const slug = first ?? "";
  if (!slug || RESERVED_SEGMENTS.has(slug)) return errorResponse("Not found", 404);

  const store = await ctx.getStoreBySlug(slug);
  if (!store) return htmlResponse(renderStoreNotFound(slug), 404);

  const ga4PropertyId = await ctx.getGa4PropertyId();
  const subPath = `/${rest.join("/")}`;

  // Checkout session creation (live-gated — PRD §4.7 AC4).
  if (subPath === "/api/checkout" && method === "POST") {
    if (store.status !== "live") {
      return errorResponse(`Store is not live (${store.status}) — checkout disabled`, 403);
    }
    return handleCheckout(request, ctx, store);
  }

  // Sitemap (built at Build stage, PRD §4.6 AC3).
  if (subPath === "/sitemap.xml" && method === "GET") {
    return renderSitemap(store);
  }

  if (method !== "GET") return errorResponse("Method not allowed", 405);

  // Homepage.
  if (subPath === "/" || subPath === "") {
    const [products, posts] = await Promise.all([
      ctx.listProductsByStore(store.id!),
      ctx.listBlogPostsByStore(store.id!),
    ]);
    return htmlResponse(renderHome(store, ga4PropertyId, products, posts));
  }

  // Collections.
  if (subPath === "/collections") {
    return htmlResponse(renderCollections(store, ga4PropertyId));
  }
  const collectionMatch = subPath.match(/^\/collections\/([^/]+)$/);
  if (collectionMatch) {
    const collectionSlug = collectionMatch[1]!;
    const collections = buildCollections({ title: store.name, slug: store.slug });
    const collection = collections.find((c) => c.slug === collectionSlug);
    if (!collection) return errorResponse("Collection not found", 404);
    const products = await ctx.listProductsByStore(store.id!);
    return htmlResponse(
      renderCollectionDetail(
        store,
        ga4PropertyId,
        collection,
        productsInCollection(products, collectionSlug),
      ),
    );
  }

  // PDP.
  const productMatch = subPath.match(/^\/products\/([^/]+)$/);
  if (productMatch) {
    const products = await ctx.listProductsByStore(store.id!);
    const product = resolveProduct(products, productMatch[1]!);
    if (!product) return errorResponse("Product not found", 404);
    return htmlResponse(renderPdp(store, ga4PropertyId, product));
  }

  // Blog.
  if (subPath === "/blog") {
    const posts = await ctx.listBlogPostsByStore(store.id!);
    return htmlResponse(renderBlogList(store, ga4PropertyId, posts));
  }
  const blogMatch = subPath.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    const posts = await ctx.listBlogPostsByStore(store.id!);
    const post = posts.find((b) => b.slug === blogMatch[1] || b.id === blogMatch[1]);
    if (!post) return errorResponse("Post not found", 404);
    return htmlResponse(renderBlogDetail(store, ga4PropertyId, post));
  }

  // Search (minisearch, in-process — PRD §6.5).
  if (subPath === "/search") {
    const q = url.searchParams.get("q") ?? "";
    let results: ReturnType<StoreSearchIndex["search"]> = [];
    if (q.trim() && store.search?.minisearch_index) {
      try {
        const index = StoreSearchIndex.restore(store.search.minisearch_index);
        results = index.search(q);
      } catch (error) {
        logger.warn(
          { store: store.slug, error: String(error) },
          "storefront: search index restore failed",
        );
      }
    }
    return htmlResponse(renderSearch(store, ga4PropertyId, q, results));
  }

  // Cart (Alpine UI — PRD §5.2).
  if (subPath === "/cart") {
    return htmlResponse(renderCart(store, ga4PropertyId));
  }

  return errorResponse("Not found", 404);
}
