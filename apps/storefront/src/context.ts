/**
 * Storefront data-access seam (PRD §8): the storefront routes depend on
 * `StorefrontContext`, not on PocketBase directly, so routing + checkout +
 * webhook logic is deterministic in tests (in-memory context) while prod
 * uses `PocketBaseStorefrontContext` (admin/service credential).
 *
 * Order writes must carry the service header (`X-Trendy-Service: 1`) — the
 * pb_hooks gate requires a superuser + service request (PRD §3.4 rule 4).
 */

import { getGa4PropertyId as configGetGa4PropertyId } from "@trendy/config";
import { logger } from "@trendy/logging";
import { getPocketBase, open, upsertByUnique } from "@trendy/pocketbase";
import type { BlogPost, Order, Product, Store } from "@trendy/shared";

export interface StorefrontContext {
  getStoreBySlug(slug: string): Promise<Store | undefined>;
  getStoreById(id: string): Promise<Store | undefined>;
  listLiveStores(): Promise<Store[]>;
  listProductsByStore(storeId: string): Promise<Product[]>;
  listBlogPostsByStore(storeId: string): Promise<BlogPost[]>;
  /** Map a product name → Printful sync variant id (from `products.printful`). */
  getProductSyncVariantId(storeId: string, productName: string): Promise<number | undefined>;
  // ─── order pipeline (PRD §4.8) ─────────────────────────────────────────
  upsertCustomer(input: { name?: string; email: string }): Promise<{ id: string }>;
  findOrderBySession(sessionId: string): Promise<Order | undefined>;
  createOrder(order: Order): Promise<Order>;
  updateOrder(id: string, patch: Partial<Order>): Promise<Order>;
  getGa4PropertyId(): Promise<string>;
}

/** Normalize PocketBase's space-separated date format to ISO. */
function toIso(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return undefined;
  return value.includes(" ") ? value.replace(" ", "T") : value;
}

/** Strip managed fields (id/created/updated) from a PB record payload. */
function stripManaged<T extends Record<string, unknown>>(record: T): Record<string, unknown> {
  const { id: _id, created: _created, updated: _updated, ...rest } = record;
  return rest;
}

export class PocketBaseStorefrontContext implements StorefrontContext {
  private adminReady: Promise<unknown> | null = null;

  private admin(): Promise<void> {
    this.adminReady ??= open();
    return this.adminReady.then(() => undefined);
  }

  async getStoreBySlug(slug: string): Promise<Store | undefined> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("stores").getFullList<Record<string, unknown>>({
      filter: `slug="${slug}"`,
      requestKey: null,
    });
    const record = records[0];
    return record
      ? ({ ...(stripManaged(record) as unknown as Store), id: record.id } as Store)
      : undefined;
  }

  async getStoreById(id: string): Promise<Store | undefined> {
    await this.admin();
    const pb = getPocketBase();
    try {
      const record = await pb.collection("stores").getOne<Record<string, unknown>>(id, {
        requestKey: null,
      });
      return { ...(stripManaged(record) as unknown as Store), id: record.id } as Store;
    } catch {
      return undefined;
    }
  }

  async listLiveStores(): Promise<Store[]> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("stores").getFullList<Record<string, unknown>>({
      filter: 'status="live"',
      sort: "-created",
      requestKey: null,
    });
    return records.map((r) => ({ ...(stripManaged(r) as unknown as Store), id: r.id }) as Store);
  }

  async listProductsByStore(storeId: string): Promise<Product[]> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("products").getFullList<Record<string, unknown>>({
      filter: `store="${storeId}"`,
      sort: "created",
      requestKey: null,
    });
    return records.map(
      (r) => ({ ...(stripManaged(r) as unknown as Product), id: r.id }) as Product,
    );
  }

  async listBlogPostsByStore(storeId: string): Promise<BlogPost[]> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("blog_posts").getFullList<Record<string, unknown>>({
      filter: `store="${storeId}"`,
      sort: "-published_at",
      requestKey: null,
    });
    return records.map(
      (r) =>
        ({
          ...(stripManaged(r) as unknown as BlogPost),
          id: r.id,
          published_at: toIso((r as { published_at?: unknown }).published_at),
        }) as BlogPost,
    );
  }

  async getProductSyncVariantId(storeId: string, productName: string): Promise<number | undefined> {
    const products = await this.listProductsByStore(storeId);
    const product = products.find((p) => p.name === productName);
    return product?.printful?.sync_id;
  }

  async upsertCustomer(input: { name?: string; email: string }): Promise<{ id: string }> {
    await this.admin();
    const result = await upsertByUnique("customers", "email", input.email, {
      name: input.name ?? "",
      email: input.email,
    });
    return { id: (result.record as unknown as { id: string }).id };
  }

  async findOrderBySession(sessionId: string): Promise<Order | undefined> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("orders").getFullList<Record<string, unknown>>({
      filter: `stripe_checkout_session_id="${sessionId}"`,
      requestKey: null,
    });
    const record = records[0];
    return record
      ? ({ ...(stripManaged(record) as unknown as Order), id: record.id } as Order)
      : undefined;
  }

  async createOrder(order: Order): Promise<Order> {
    await this.admin();
    const pb = getPocketBase();
    const created = await pb.collection("orders").create<Record<string, unknown>>(order, {
      headers: { "X-Trendy-Service": "1" },
      requestKey: null,
    });
    logger.info({ sessionId: order.stripe_checkout_session_id }, "storefront: order created");
    return { ...(stripManaged(created) as unknown as Order), id: created.id } as Order;
  }

  async updateOrder(id: string, patch: Partial<Order>): Promise<Order> {
    await this.admin();
    const pb = getPocketBase();
    const updated = await pb
      .collection("orders")
      .update<Record<string, unknown>>(id, stripManaged(patch as Record<string, unknown>), {
        headers: { "X-Trendy-Service": "1" },
        requestKey: null,
      });
    return { ...(stripManaged(updated) as unknown as Order), id: updated.id } as Order;
  }

  async getGa4PropertyId(): Promise<string> {
    return configGetGa4PropertyId();
  }
}
