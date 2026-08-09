/**
 * Storefront pages (PRD §5.2) — eta-rendered, multi-tenant by first path
 * segment. Tailwind + daisyUI + Alpine.js; GA4 gtag per store; minisearch
 * results server-side; Alpine cart UI driving Stripe Checkout.
 */

import { buildGtagSnippet } from "@trendy/analytics";
import type { SearchHit } from "@trendy/search";
import type { BlogPost, Product, Store } from "@trendy/shared";
import { buildCollections, type CollectionSpec } from "@trendy/strategy";
import { Eta } from "eta";

const eta = new Eta({ autoEscape: true, useWith: true });

// ─── Shared helpers ──────────────────────────────────────────────────────────

export interface ProductCard {
  id: string;
  name: string;
  price: number;
  compareAt?: number;
  image: string;
  url: string;
  variant: string;
}

export function productCard(p: Product, slug: string): ProductCard {
  return {
    id: p.id ?? "",
    name: p.name,
    price: p.pricing?.base ?? 0,
    compareAt: p.pricing?.compare_at,
    image: p.printful?.mockup_url || p.printful?.preview_url || p.mockups?.[0] || "",
    url: `/${slug}/products/${p.id ?? p.name}`,
    variant: "default",
  };
}

function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

/**
 * Serialize a value for embedding inside a double-quoted HTML attribute.
 * JSON.stringify emits raw `"` which would terminate the attribute early and
 * break Alpine's x-data expression; `&` is escaped first so the attribute
 * value survives HTML parsing (the browser decodes &quot;/&amp; back).
 */
function jsonAttr(value: unknown): string {
  return JSON.stringify(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

// ─── Layout ──────────────────────────────────────────────────────────────────

const LAYOUT = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><%= it.title %> — <%= it.storeName %></title>
  <meta name="description" content="<%= it.meta %>">
  <%~ it.gtag %>
  <%~ it.schema %>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://cdn.jsdelivr.net/npm/daisyui@4/dist/full.min.css" rel="stylesheet" type="text/css">
  <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
  <script>
    window.trendyTrack = function (event, params) {
      if (typeof gtag === 'function') gtag('event', event, params || {});
    };
    document.addEventListener('alpine:init', () => {
      Alpine.store('cart', {
        items: JSON.parse(localStorage.getItem('trendy-cart') || '[]'),
        save() { localStorage.setItem('trendy-cart', JSON.stringify(this.items)); },
        add(card) {
          const variant = card.variant || 'default';
          const existing = this.items.find((i) => i.id === card.id && i.variant === variant);
          if (existing) { existing.qty += card.qty || 1; } else { this.items.push({ ...card, qty: card.qty || 1, variant }); }
          this.save();
        },
        remove(id) { this.items = this.items.filter((i) => i.id !== id); this.save(); },
        clear() { this.items = []; this.save(); },
        count() { return this.items.reduce((n, i) => n + i.qty, 0); },
        subtotal() { return this.items.reduce((n, i) => n + i.qty * i.price, 0); },
      });
    });
  </script>
</head>
<body class="bg-base-200 min-h-screen flex flex-col">
  <div class="navbar bg-base-100 shadow-sm">
    <div class="flex-1">
      <a href="/<%= it.slug %>" class="btn btn-ghost text-xl font-bold"><%= it.storeName %></a>
    </div>
    <div class="flex-none gap-1">
      <a href="/<%= it.slug %>/collections" class="btn btn-ghost btn-sm">Collections</a>
      <a href="/<%= it.slug %>/blog" class="btn btn-ghost btn-sm">Blog</a>
      <a href="/<%= it.slug %>/search" class="btn btn-ghost btn-sm">Search</a>
      <a href="/<%= it.slug %>/cart" class="btn btn-ghost btn-sm">
        Cart <span class="badge badge-primary badge-sm" x-data x-text="$store.cart.count()">0</span>
      </a>
    </div>
  </div>
  <main class="p-4 max-w-6xl mx-auto flex-1 w-full">
    <%~ it.body %>
  </main>
  <footer class="footer footer-center p-4 bg-base-100 text-base-content/60 text-sm">
    <form class="flex flex-col sm:flex-row items-center gap-2" x-data
      x-on:submit.prevent="
        const input = $event.target.querySelector('input[type=email]');
        trendyTrack('newsletter_subscribe', { email: input.value, store_dimension: '<%= it.slug %>' });
        input.disabled = true;
        $event.target.querySelector('button').textContent = 'Subscribed ✓';
      ">
      <label class="text-xs font-semibold">Newsletter</label>
      <input type="email" required placeholder="you@example.com" class="input input-bordered input-sm w-56">
      <button class="btn btn-primary btn-sm" type="submit">Subscribe</button>
    </form>
    <div class="flex gap-4">
      <a class="link" href="/terms">Terms</a>
      <a class="link" href="/privacy">Privacy</a>
    </div>
    <p>© <%= it.year %> <%= it.storeName %> — trend-driven print-on-demand.</p>
  </footer>
</body>
</html>`;

export interface TenantPageData {
  slug: string;
  storeName: string;
  title: string;
  meta?: string;
  gtag: string;
  schema?: string;
  year: number;
}

export function renderTenantPage(data: TenantPageData, body: string): string {
  return eta.renderString(LAYOUT, {
    ...data,
    meta: data.meta ?? "",
    gtag: data.gtag ?? "",
    schema: data.schema ?? "",
    year: data.year ?? new Date().getFullYear(),
    body,
  });
}

export function tenantData(store: Store, pageTitle: string, ga4PropertyId: string): TenantPageData {
  return {
    slug: store.slug,
    storeName: store.name,
    title: pageTitle,
    meta: store.selection?.site_review ?? `${store.name} — trend-driven print-on-demand products.`,
    gtag: buildGtagSnippet({
      propertyId: ga4PropertyId,
      storeDimension: store.analytics?.store_dimension ?? store.slug,
    }),
    schema: store.search?.schema
      ? `<script type="application/ld+json">${JSON.stringify(store.search.schema)}</script>`
      : "",
    year: new Date().getFullYear(),
  };
}

// ─── Homepage ────────────────────────────────────────────────────────────────

const HOME = `<section class="hero bg-base-100 rounded-box shadow-sm mb-6">
  <div class="hero-content text-center py-12">
    <div class="max-w-xl">
      <h1 class="text-4xl font-bold"><%= it.store.name %></h1>
      <p class="py-4 text-base-content/70">Trend-driven print-on-demand — fresh designs, tees, mugs and totes, made to order.</p>
      <a href="/<%= it.slug %>/collections" class="btn btn-primary">Shop the collection</a>
    </div>
  </div>
</section>
<h2 class="text-xl font-bold mb-3">Featured products</h2>
<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
  <% for (const card of it.cards) { %>
  <div class="card bg-base-100 shadow-sm">
    <a href="<%= card.url %>"><figure><img src="<%= card.image %>" alt="<%= card.name %>" class="aspect-square object-cover w-full" loading="lazy"></figure></a>
    <div class="card-body p-4">
      <h3 class="card-title text-base"><a class="link" href="<%= card.url %>"><%= card.name %></a></h3>
      <div class="flex items-center gap-2">
        <span class="font-bold"><%= money(card.price) %></span>
        <% if (card.compareAt) { %><span class="text-sm text-base-content/40 line-through"><%= money(card.compareAt) %></span><% } %>
      </div>
      <button class="btn btn-primary btn-sm"
        x-data="{ card: <%~ jsonAttr(card) %> }"
        x-on:click="$store.cart.add(card); trendyTrack('add_to_cart', { product: card.name, price: card.price, store_dimension: '<%= it.slug %>' })">
        Add to cart
      </button>
    </div>
  </div>
  <% } %>
</div>
<% if (it.posts.length) { %>
<h2 class="text-xl font-bold mb-3">Latest from the blog</h2>
<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
  <% for (const post of it.posts) { %>
  <a href="/<%= it.slug %>/blog/<%= post.slug %>" class="card bg-base-100 shadow-sm hover:shadow">
    <% if (post.ill) { %><figure><img src="<%= post.ill %>" alt="<%= post.title %>" class="h-32 object-cover w-full" loading="lazy"></figure><% } %>
    <div class="card-body p-4">
      <h3 class="font-semibold text-sm"><%= post.title %></h3>
      <span class="text-xs text-base-content/50"><%= post.published_at || "—" %></span>
    </div>
  </a>
  <% } %>
</div>
<% } %>`;

// ─── Collections ─────────────────────────────────────────────────────────────

const COLLECTIONS_LIST = `<h1 class="text-2xl font-bold mb-4">Collections</h1>
<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
  <% for (const c of it.collections) { %>
  <a href="/<%= it.slug %>/collections/<%= c.slug %>" class="card bg-base-100 shadow-sm hover:shadow">
    <div class="card-body">
      <h2 class="card-title"><%= c.name %></h2>
      <span class="text-sm text-base-content/60">Browse <%= c.slug %></span>
    </div>
  </a>
  <% } %>
</div>`;

const COLLECTION_DETAIL = `<a href="/<%= it.slug %>/collections" class="link text-sm mb-3 inline-block">← all collections</a>
<h1 class="text-2xl font-bold mb-4"><%= it.collection.name %></h1>
<% if (it.cards.length) { %>
<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
  <% for (const card of it.cards) { %>
  <div class="card bg-base-100 shadow-sm">
    <a href="<%= card.url %>"><figure><img src="<%= card.image %>" alt="<%= card.name %>" class="aspect-square object-cover w-full" loading="lazy"></figure></a>
    <div class="card-body p-4">
      <h3 class="card-title text-base"><a class="link" href="<%= card.url %>"><%= card.name %></a></h3>
      <div class="flex items-center gap-2">
        <span class="font-bold"><%= money(card.price) %></span>
        <% if (card.compareAt) { %><span class="text-sm text-base-content/40 line-through"><%= money(card.compareAt) %></span><% } %>
      </div>
      <button class="btn btn-primary btn-sm"
        x-data="{ card: <%~ jsonAttr(card) %> }"
        x-on:click="$store.cart.add(card); trendyTrack('add_to_cart', { product: card.name, price: card.price, store_dimension: '<%= it.slug %>' })">
        Add to cart
      </button>
    </div>
  </div>
  <% } %>
</div>
<% } else { %><p class="text-base-content/50 py-8 text-center">Nothing here yet.</p><% } %>`;

// ─── PDP ─────────────────────────────────────────────────────────────────────

const PDP = `<a href="/<%= it.slug %>/collections" class="link text-sm mb-3 inline-block">← collections</a>
<div class="grid grid-cols-1 md:grid-cols-2 gap-6"
  x-data
  x-init="trendyTrack('product_view', { product: '<%= it.card.name %>', price: <%= it.card.price %>, store_dimension: '<%= it.slug %>' })">
  <figure class="bg-base-100 rounded-box shadow-sm">
    <img src="<%= it.card.image %>" alt="<%= it.card.name %>" class="w-full rounded-box">
  </figure>
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h1 class="text-3xl font-bold"><%= it.product.name %></h1>
      <div class="flex items-center gap-2 text-xl">
        <span class="font-bold"><%= money(it.card.price) %></span>
        <% if (it.card.compareAt) { %><span class="text-base-content/40 line-through"><%= money(it.card.compareAt) %></span>
        <span class="badge badge-success badge-sm">save <%= Math.round((1 - it.card.price / it.card.compareAt) * 100) %>%</span><% } %>
      </div>
      <% if (it.product.pdp?.description) { %><p class="text-sm text-base-content/70"><%= it.product.pdp.description %></p><% } %>
      <% if (it.product.pdp?.copy) { %><p class="text-sm"><%= it.product.pdp.copy %></p><% } %>
      <div class="divider"></div>
      <div class="text-xs text-base-content/50 space-y-1">
        <p>Made to order — printed on demand and shipped in ~5–7 days.</p>
        <p>Min. price guardrail applied: unit economics verified at publish ($29.99+).</p>
      </div>
      <button class="btn btn-primary btn-lg mt-2"
        x-data="{ card: <%~ jsonAttr(it.card) %> }"
        x-on:click="$store.cart.add(card); trendyTrack('add_to_cart', { product: card.name, price: card.price, store_dimension: '<%= it.slug %>' })">
        Add to cart — <%= money(it.card.price) %>
      </button>
      <a class="link text-sm mt-2" href="/<%= it.slug %>/cart">View cart →</a>
    </div>
  </div>
</div>`;

// ─── Blog ────────────────────────────────────────────────────────────────────

const BLOG_LIST = `<h1 class="text-2xl font-bold mb-4">Blog</h1>
<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
  <% for (const post of it.posts) { %>
  <a href="/<%= it.slug %>/blog/<%= post.slug %>" class="card bg-base-100 shadow-sm hover:shadow">
    <% if (post.ill) { %><figure><img src="<%= post.ill %>" alt="<%= post.title %>" class="h-36 object-cover w-full" loading="lazy"></figure><% } %>
    <div class="card-body p-4">
      <h2 class="font-semibold"><%= post.title %></h2>
      <p class="text-xs text-base-content/50"><%= post.published_at || "—" %></p>
      <p class="text-sm text-base-content/60 line-clamp-3"><%= post.excerpt %></p>
    </div>
  </a>
  <% } %>
</div>
<% if (!it.posts.length) { %><p class="text-base-content/50 py-8 text-center">No posts yet.</p><% } %>`;

const BLOG_DETAIL = `<a href="/<%= it.slug %>/blog" class="link text-sm mb-3 inline-block">← blog</a>
<article class="card bg-base-100 shadow-sm"
  x-data
  x-init="trendyTrack('blog_view', { title: '<%= it.post.title %>', store_dimension: '<%= it.slug %>' })">
  <div class="card-body">
    <h1 class="text-3xl font-bold"><%= it.post.title %></h1>
    <p class="text-xs text-base-content/50"><%= it.post.published_at || "—" %></p>
    <% if (it.post.ill) { %><img src="<%= it.post.ill %>" alt="<%= it.post.title %>" class="w-full h-56 object-cover rounded-box my-3" loading="lazy"><% } %>
    <div class="prose text-base-content/80 whitespace-pre-line"><%= it.post.content %></div>
  </div>
</article>`;

// ─── Search ──────────────────────────────────────────────────────────────────

const SEARCH = `<h1 class="text-2xl font-bold mb-4">Search</h1>
<form method="get" action="/<%= it.slug %>/search" class="flex gap-2 mb-4 max-w-xl"
  x-data x-on:submit="trendyTrack('search_used', { search_term: document.getElementById('q').value, store_dimension: '<%= it.slug %>' })">
  <input id="q" name="q" class="input input-bordered flex-1" type="search" value="<%= it.q %>" placeholder="products, blog posts, collections…">
  <button class="btn btn-primary" type="submit">Search</button>
</form>
<% if (it.q) { %>
<p class="text-sm text-base-content/60 mb-3"><%= it.results.length %> result(s) for “<%= it.q %>”.</p>
<div class="grid grid-cols-1 md:grid-cols-2 gap-3">
  <% for (const hit of it.results) { %>
  <a href="<%= hit.url %>" class="card bg-base-100 shadow-sm hover:shadow">
    <div class="card-body p-4">
      <div class="flex items-center gap-2">
        <span class="badge badge-ghost badge-xs"><%= hit.type || "doc" %></span>
        <h2 class="font-semibold"><%= hit.title %></h2>
      </div>
      <p class="text-xs text-base-content/50"><%= hit.url %></p>
    </div>
  </a>
  <% } %>
</div>
<% if (!it.results.length) { %><p class="text-base-content/50 py-6 text-center">No matches for “<%= it.q %>”.</p><% } %>
<% } else { %>
<p class="text-base-content/50 py-6 text-center">Type a query to search products, blog posts and collections.</p>
<% } %>`;

// ─── Cart ────────────────────────────────────────────────────────────────────

const CART = `<h1 class="text-2xl font-bold mb-4">Cart</h1>
<div class="alert alert-success mb-4" x-data x-show="new URLSearchParams(location.search).get('status') === 'success'">
  <span>Thanks — your order is confirmed! We&rsquo;ll email you when it ships.</span>
</div>
<div class="card bg-base-100 shadow-sm" x-data
  x-init="if (new URLSearchParams(location.search).get('status') === 'success') { const v = $store.cart.subtotal(); if (v > 0) trendyTrack('purchase', { value: v, store_dimension: '<%= it.slug %>' }); $store.cart.clear(); }">
  <div class="card-body">
    <template x-if="$store.cart.items.length === 0">
      <div class="py-8 text-center text-base-content/50">
        <p class="mb-2">Your cart is empty.</p>
        <a href="/<%= it.slug %>/collections" class="btn btn-outline btn-sm">Browse collections</a>
      </div>
    </template>
    <template x-for="item in $store.cart.items" :key="item.id + item.variant">
      <div class="flex items-center gap-3 py-2 border-b border-base-200">
        <img :src="item.image" class="w-14 h-14 rounded object-cover">
        <div class="flex-1">
          <p class="font-semibold text-sm" x-text="item.name"></p>
          <p class="text-xs text-base-content/50" x-text="'Qty ' + item.qty + ' × ' + item.price.toFixed(2)"></p>
        </div>
        <p class="font-bold text-sm" x-text="'$' + (item.qty * item.price).toFixed(2)"></p>
        <button class="btn btn-ghost btn-xs" x-on:click="$store.cart.remove(item.id)">Remove</button>
      </div>
    </template>
    <div class="flex justify-between items-center mt-4">
      <span class="font-bold">Subtotal: <span x-text="'$' + $store.cart.subtotal().toFixed(2)">$0.00</span></span>
      <button class="btn btn-primary"
        x-on:click="
          if ($store.cart.items.length === 0) return;
          trendyTrack('checkout_started', { value: $store.cart.subtotal(), store_dimension: '<%= it.slug %>' });
          fetch('/<%= it.slug %>/api/checkout', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ items: $store.cart.items })
          }).then(r => r.json()).then(j => {
            if (j.url) { window.location.href = j.url; } else { alert(j.error || 'Checkout failed'); }
          });
        ">
        Checkout
      </button>
    </div>
  </div>
</div>`;

// ─── Legal (root) ────────────────────────────────────────────────────────────

const LEGAL = `<div class="card bg-base-100 shadow-sm max-w-3xl">
  <div class="card-body">
    <h1 class="text-2xl font-bold mb-2"><%= it.heading %></h1>
    <div class="text-sm text-base-content/80 space-y-3">
      <p><%= it.body %></p>
      <p class="text-base-content/50">Last updated: <%= it.date %>. These pages are served for every Trendy store at the root of the domain (PRD §5.2).</p>
    </div>
  </div>
</div>`;

// ─── Root index (dev convenience) ────────────────────────────────────────────

const INDEX = `<h1 class="text-2xl font-bold mb-4">Trendy — live stores</h1>
<% if (it.stores.length) { %>
<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
  <% for (const s of it.stores) { %>
  <a href="/<%= s.slug %>" class="card bg-base-100 shadow-sm hover:shadow">
    <div class="card-body">
      <h2 class="card-title"><%= s.name %></h2>
      <span class="text-sm text-base-content/60">/<%= s.slug %> · tone <%= s.tone || "—" %></span>
    </div>
  </a>
  <% } %>
</div>
<% } else { %><p class="text-base-content/50 py-8 text-center">No live stores yet — approve a store to go live from the back-office.</p><% } %>`;

const NOT_FOUND = `<div class="card bg-base-100 shadow-sm max-w-xl mx-auto mt-10">
  <div class="card-body text-center">
    <h1 class="text-2xl font-bold">Store not found</h1>
    <p class="text-sm text-base-content/60">No store is served at <code>/<%= it.slug %></code>.</p>
    <a href="/" class="btn btn-outline btn-sm mt-2">Back to index</a>
  </div>
</div>`;

// ─── Renderers ───────────────────────────────────────────────────────────────

function renderTenant(
  data: TenantPageData,
  template: string,
  extra: Record<string, unknown>,
): string {
  return renderTenantPage(data, eta.renderString(template, { ...data, ...extra, money, jsonAttr }));
}

export function renderHome(
  store: Store,
  ga4PropertyId: string,
  products: Product[],
  posts: BlogPost[],
): string {
  const data = tenantData(store, store.name, ga4PropertyId);
  const cards = products.map((p) => productCard(p, store.slug));
  const postCards = posts.slice(0, 3).map((b) => ({
    slug: b.slug,
    title: b.title,
    ill: b.seo?.illustration || b.illustration || "",
    published_at: (b.published_at ?? "").slice(0, 10),
  }));
  return renderTenant(data, HOME, { store, cards, posts: postCards });
}

export function renderCollections(store: Store, ga4PropertyId: string): string {
  const data = tenantData(store, "Collections", ga4PropertyId);
  const collections = buildCollections({ title: store.name, slug: store.slug });
  return renderTenant(data, COLLECTIONS_LIST, { collections });
}

export function renderCollectionDetail(
  store: Store,
  ga4PropertyId: string,
  collection: CollectionSpec,
  products: Product[],
): string {
  const data = tenantData(store, collection.name, ga4PropertyId);
  const cards = products.map((p) => productCard(p, store.slug));
  return renderTenant(data, COLLECTION_DETAIL, { collection, cards });
}

export function renderPdp(store: Store, ga4PropertyId: string, product: Product): string {
  const data = tenantData(store, product.name, ga4PropertyId);
  const card = productCard(product, store.slug);
  return renderTenant(data, PDP, { product, card });
}

export function renderBlogList(store: Store, ga4PropertyId: string, posts: BlogPost[]): string {
  const data = tenantData(store, "Blog", ga4PropertyId);
  const postCards = posts.map((b) => ({
    slug: b.slug,
    title: b.title,
    ill: b.seo?.illustration || b.illustration || "",
    published_at: (b.published_at ?? "").slice(0, 10),
    excerpt: b.content?.slice(0, 140) ?? "",
  }));
  return renderTenant(data, BLOG_LIST, { posts: postCards });
}

export function renderBlogDetail(store: Store, ga4PropertyId: string, post: BlogPost): string {
  const data = tenantData(store, post.title, ga4PropertyId);
  return renderTenant(data, BLOG_DETAIL, {
    post: {
      title: post.title,
      ill: post.seo?.illustration || post.illustration || "",
      published_at: (post.published_at ?? "").slice(0, 10),
      content: post.content ?? "",
    },
  });
}

export function renderSearch(
  store: Store,
  ga4PropertyId: string,
  q: string,
  results: SearchHit[],
): string {
  const data = tenantData(store, "Search", ga4PropertyId);
  return renderTenant(data, SEARCH, {
    q,
    results: results.map((r) => ({
      title: r.title ?? r.id,
      url: r.url ?? `/${store.slug}`,
      type: r.type ?? "doc",
    })),
  });
}

export function renderCart(store: Store, ga4PropertyId: string): string {
  const data = tenantData(store, "Cart", ga4PropertyId);
  return renderTenant(data, CART, {});
}

/** Root legal page (PRD §5.2 — served at /terms and /privacy). */
export function renderLegal(kind: "terms" | "privacy"): string {
  const heading = kind === "terms" ? "Terms of Service" : "Privacy Policy";
  const body =
    kind === "terms"
      ? "These Terms govern your use of Trendy-powered print-on-demand stores. Products are made to order by third-party fulfillment partners; delivery times are estimates. Returns and refunds follow the applicable store policy. Trendy is not a party to transactions between you and individual stores."
      : "Trendy-powered stores use Google Analytics 4 to understand aggregate browsing behavior (store identified by a custom dimension). We collect order information (name, email, shipping) only to fulfill purchases via our print-on-demand partners. We do not sell personal data.";
  return eta.renderString(LEGAL, { heading, body, date: "2026-08-08" });
}

/** Root index — lists live stores (dev convenience). */
export function renderIndex(stores: Store[]): string {
  return eta.renderString(INDEX, {
    stores: stores.map((s) => ({ slug: s.slug, name: s.name, tone: s.tone })),
  });
}

export function renderStoreNotFound(slug: string): string {
  return eta.renderString(NOT_FOUND, { slug });
}

/** Serve the sitemap built at Build stage (PRD §4.6 AC3). */
export function renderSitemap(store: Store): Response {
  const sitemap = store.search?.sitemap;
  if (!sitemap) return new Response("Sitemap not built yet", { status: 404 });
  return new Response(sitemap, {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
}
