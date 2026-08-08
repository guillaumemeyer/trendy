/**
 * In-memory `StrategyStore` — deterministic persistence seam for strategy
 * tests (PRD §8: no PocketBase, no network). Mirrors the PocketBase store's
 * semantics: slug uniqueness, wholesale JSON replacement on update.
 */

import type { AgentRun, BlogPost, Product, Store, StoreStatus, Trend } from "@trendy/shared";
import type { StrategyStore as Contract } from "./types.js";

function clean<T extends Record<string, unknown>>(data: T): T {
  for (const key of Object.keys(data)) {
    if (data[key] === undefined) delete data[key];
  }
  return data;
}

export class MemoryStrategyStore implements Contract {
  trends = new Map<string, Trend>();
  stores = new Map<string, Store>();
  products = new Map<string, Product>();
  blogPosts = new Map<string, BlogPost>();
  agentRuns: AgentRun[] = [];
  domain = "trendy.example.com";
  ga4PropertyId = "G-TEST123";
  private nextId = 1;

  private id(): string {
    return `id${this.nextId++}`;
  }

  async getTrend(id: string): Promise<Trend | undefined> {
    return this.trends.get(id);
  }

  async createStore(data: Store): Promise<Store> {
    if ([...this.stores.values()].some((s) => s.slug === data.slug)) {
      throw new Error(`MemoryStrategyStore: store slug '${data.slug}' already exists`);
    }
    const record: Store = { ...data, id: this.id() };
    this.stores.set(record.id!, record);
    return record;
  }

  async updateStore(
    id: string,
    data: Partial<Store>,
    options: { approval?: "approve-strategy" | "approve-live" } = {},
  ): Promise<Store> {
    const existing = this.stores.get(id);
    if (!existing) throw new Error(`MemoryStrategyStore: store ${id} not found`);
    if (options.approval) {
      this.assertApprovalTransition(existing, data, options.approval);
    }
    const updated: Store = { ...existing, ...clean({ ...data }) };
    this.stores.set(id, updated);
    return updated;
  }

  private assertApprovalTransition(store: Store, data: Partial<Store>, approval: string): void {
    const to = data.status ?? store.status;
    if (
      approval === "approve-strategy" &&
      !(store.status === "strategy_review" && to === "building")
    ) {
      throw new Error(
        "Illegal store transition strategy_review → building without approval (PRD §3.4)",
      );
    }
    if (approval === "approve-live" && !(store.status === "store_review" && to === "live")) {
      throw new Error("Illegal store transition store_review → live without approval (PRD §3.4)");
    }
  }

  async findStoreBySlug(slug: string): Promise<Store | undefined> {
    return [...this.stores.values()].find((s) => s.slug === slug);
  }

  async findStoreByTrend(trendId: string): Promise<Store | undefined> {
    return [...this.stores.values()].find((s) => s.trend === trendId);
  }

  async listStoresByStatusIn(statuses: StoreStatus[]): Promise<Store[]> {
    return [...this.stores.values()].filter((s) => statuses.includes(s.status));
  }

  async createProduct(data: Product): Promise<Product> {
    const record: Product = { ...data, id: this.id() };
    this.products.set(record.id!, record);
    return record;
  }

  async updateProduct(id: string, data: Partial<Product>): Promise<Product> {
    const existing = this.products.get(id);
    if (!existing) throw new Error(`MemoryStrategyStore: product ${id} not found`);
    const updated: Product = { ...existing, ...clean({ ...data }) };
    this.products.set(id, updated);
    return updated;
  }

  async listProductsByStore(storeId: string): Promise<Product[]> {
    return [...this.products.values()].filter((p) => p.store === storeId);
  }

  async createBlogPost(data: BlogPost): Promise<BlogPost> {
    const record: BlogPost = { ...data, id: this.id() };
    this.blogPosts.set(record.id!, record);
    return record;
  }

  async updateBlogPost(id: string, data: Partial<BlogPost>): Promise<BlogPost> {
    const existing = this.blogPosts.get(id);
    if (!existing) throw new Error(`MemoryStrategyStore: blog post ${id} not found`);
    const updated: BlogPost = { ...existing, ...clean({ ...data }) };
    this.blogPosts.set(id, updated);
    return updated;
  }

  async listBlogPostsByStore(storeId: string): Promise<BlogPost[]> {
    return [...this.blogPosts.values()].filter((b) => b.store === storeId);
  }

  async createAgentRun(data: AgentRun): Promise<AgentRun> {
    const record: AgentRun = { ...data, id: this.id() };
    this.agentRuns.push(record);
    return record;
  }

  getDomain(): Promise<string> {
    return Promise.resolve(this.domain);
  }

  getGa4PropertyId(): Promise<string> {
    return Promise.resolve(this.ga4PropertyId);
  }
}
