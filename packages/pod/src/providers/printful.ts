/**
 * Printful provider adapter (PRD §6.1) — the only POD provider for now.
 * Real HTTP against https://api.printful.com; missing PRINTFUL_API_TOKEN
 * degrades to `configured: false` so callers can mock.
 */

import { logger } from "@trendy/logging";
import type {
  CatalogProduct,
  CreateOrderInput,
  CreateOrderResult,
  MockupRequest,
  MockupResult,
  PodProvider,
  SyncProductInput,
  SyncProductResult,
} from "./types.js";

const PRINTFUL_API_BASE = "https://api.printful.com";

export interface PrintfulProviderOptions {
  apiToken?: string;
  apiBaseUrl?: string;
  /** Rate-limit delay between mockup submissions (ms). */
  mockupRateLimitMs?: number;
}

interface PrintfulResponse<T> {
  code: number;
  result: T;
}

export class PrintfulProvider implements PodProvider {
  readonly name = "printful";
  private readonly apiToken: string;
  private readonly apiBaseUrl: string;
  private readonly mockupRateLimitMs: number;

  constructor(options: PrintfulProviderOptions = {}) {
    this.apiToken = options.apiToken ?? process.env.PRINTFUL_API_TOKEN ?? "";
    this.apiBaseUrl = (options.apiBaseUrl ?? PRINTFUL_API_BASE).replace(/\/+$/, "");
    this.mockupRateLimitMs = options.mockupRateLimitMs ?? 6_000;
  }

  get configured(): boolean {
    return this.apiToken.length > 0;
  }

  async listCatalogProducts(): Promise<CatalogProduct[]> {
    const data =
      await this.request<PrintfulResponse<{ items?: Array<{ id: number; name?: string }> }>>(
        "/products",
      );
    const items = data?.result?.items ?? [];
    const out: CatalogProduct[] = [];
    for (const item of items) {
      const full = await this.getCatalogProduct(item.id).catch(() => undefined);
      if (full) out.push(full);
    }
    return out;
  }

  async getCatalogProduct(id: number): Promise<CatalogProduct | undefined> {
    const data = await this.request<
      PrintfulResponse<{
        sync_product?: { id?: number; name?: string };
        variants?: Array<{
          id: number;
          name?: string;
          color?: string;
          size?: string;
          retail_price?: string;
        }>;
      }>
    >(`/products/${id}`);
    const result = data?.result;
    if (!result?.sync_product) return undefined;
    const variants = (result.variants ?? []).map((v) => ({
      id: v.id,
      name: v.name ?? "",
      color: v.color,
      size: v.size,
    }));
    const retailPriceUsd = Number.parseFloat(result.variants?.[0]?.retail_price ?? "0");
    return {
      id: result.sync_product.id ?? id,
      name: result.sync_product.name ?? `Product ${id}`,
      type: "tshirt",
      variants,
      retailPriceUsd,
    };
  }

  async syncProduct(input: SyncProductInput): Promise<SyncProductResult> {
    const data = await this.request<
      PrintfulResponse<{
        sync_product?: { id?: number; external_id?: string; status?: string };
      }>
    >("/store/products", {
      method: "POST",
      body: JSON.stringify({
        sync_product: {
          external_id: input.externalId,
          name: input.name,
          thumbnail: input.printFileUrl,
        },
        sync_variants: input.catalogVariantIds.map((variantId) => ({
          variant_id: variantId,
          external_id: `${input.externalId}-${variantId}`,
          files: input.printFileUrl ? [{ type: "default", url: input.printFileUrl }] : [],
        })),
      }),
    });
    return {
      syncId: data?.result?.sync_product?.id ?? 0,
      externalId: data?.result?.sync_product?.external_id ?? input.externalId,
      status: data?.result?.sync_product?.status ?? "synced",
    };
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const data = await this.request<
      PrintfulResponse<{
        id?: number;
        status?: string;
      }>
    >("/orders", {
      method: "POST",
      body: JSON.stringify({
        external_id: input.externalId,
        recipient: input.recipient,
        items: input.items.map((i) => ({
          sync_variant_id: i.syncVariantId,
          quantity: i.quantity,
        })),
      }),
    });
    return { orderId: data?.result?.id ?? 0, status: data?.result?.status ?? "created" };
  }

  async getOrderStatus(orderId: number): Promise<string> {
    const data = await this.request<PrintfulResponse<{ status?: string }>>(`/orders/${orderId}`);
    return data?.result?.status ?? "";
  }

  async generateMockup(request: MockupRequest): Promise<MockupResult> {
    if (!this.configured) {
      return { taskKey: "", status: "failed", error: "PRINTFUL_API_TOKEN not configured" };
    }
    // Throttle submissions per Printful's ~10/min limit.
    await new Promise((r) => setTimeout(r, this.mockupRateLimitMs));
    try {
      const data = await this.request<
        PrintfulResponse<{
          task_key?: string;
          status?: string;
        }>
      >("/mockup/generate", {
        method: "POST",
        body: JSON.stringify({
          variant_ids: request.variantIds,
          format: "jpg",
          files: [{ placement: "front", image_url: request.fileUrl }],
        }),
      });
      return {
        taskKey: data?.result?.task_key ?? "",
        status: (data?.result?.status as MockupResult["status"]) ?? "queued",
      };
    } catch (err) {
      logger.warn({ error: String(err) }, "Printful mockup generation failed");
      return { taskKey: "", status: "failed", error: String(err) };
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!this.configured) {
      throw new Error("Printful API token not configured (PRINTFUL_API_TOKEN)");
    }
    const res = await fetch(`${this.apiBaseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.apiToken}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Printful HTTP ${res.status}: ${text.slice(0, 300)}`);
    }
    return (await res.json()) as T;
  }
}
