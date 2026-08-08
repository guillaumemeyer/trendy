/**
 * Deterministic in-memory POD provider (PRD §6.1 "mocked providers OK").
 *
 * Used when no `PRINTFUL_API_TOKEN` is configured (graceful degradation) and
 * in tests: a fixed mini-catalog with retail prices that fit the §1.2 unit
 * economics guardrails (product+shipping ≤ $18), idempotent syncs, mockups
 * and create-order with stable ids.
 */

import { PrintfulProvider } from "./printful.js";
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

/** Deterministic retail catalog — one product per type, all under the cost floor. */
export const MOCK_CATALOG: CatalogProduct[] = [
  {
    id: 1,
    name: "Classic Tee",
    type: "tshirt",
    retailPriceUsd: 11.99,
    variants: [
      { id: 101, name: "S / White", color: "White", size: "S" },
      { id: 102, name: "M / White", color: "White", size: "M" },
      { id: 103, name: "L / Black", color: "Black", size: "L" },
    ],
  },
  {
    id: 2,
    name: "Ceramic Mug",
    type: "mug",
    retailPriceUsd: 9.99,
    variants: [
      { id: 201, name: "11oz White", color: "White", size: "11oz" },
      { id: 202, name: "15oz Black", color: "Black", size: "15oz" },
    ],
  },
  {
    id: 3,
    name: "Canvas Tote",
    type: "other",
    retailPriceUsd: 12.99,
    variants: [
      { id: 301, name: "Natural", color: "Natural", size: "One size" },
      { id: 302, name: "Black", color: "Black", size: "One size" },
    ],
  },
];

function clampInt(n: number): number {
  return Math.max(1, Math.floor(n));
}

export class MockPodProvider implements PodProvider {
  readonly name = "mock";

  get configured(): boolean {
    return false;
  }

  async listCatalogProducts(): Promise<CatalogProduct[]> {
    return MOCK_CATALOG.map((p) => ({ ...p, variants: p.variants.map((v) => ({ ...v })) }));
  }

  async getCatalogProduct(id: number): Promise<CatalogProduct | undefined> {
    const product = MOCK_CATALOG.find((p) => p.id === id);
    return product ? { ...product, variants: product.variants.map((v) => ({ ...v })) } : undefined;
  }

  async syncProduct(input: SyncProductInput): Promise<SyncProductResult> {
    // Deterministic sync id derived from the catalog product id.
    return {
      syncId: clampInt(input.catalogProductId) * 1000 + 1,
      externalId: input.externalId,
      status: "synced",
    };
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    return { orderId: clampInt(input.externalId.length * 7919), status: "created" };
  }

  async getOrderStatus(orderId: number): Promise<string> {
    return orderId > 0 ? "fulfilled" : "";
  }

  async generateMockup(request: MockupRequest): Promise<MockupResult> {
    return {
      taskKey: `mock-${request.productId}`,
      status: "completed",
      mockups: request.variantIds.map((variantId) => ({
        variantId,
        url: `https://images.unsplash.com/photo-${1500 + request.productId}?w=800&q=80`,
      })),
    };
  }
}

/**
 * Auto-select the POD provider: Printful when a token is configured, the
 * deterministic mock otherwise (PRD §8 mocked-provider path).
 */
export function createPodProvider(options?: { apiToken?: string }): PodProvider {
  const token = options?.apiToken ?? process.env.PRINTFUL_API_TOKEN ?? "";
  if (token) {
    return new PrintfulProvider({ apiToken: token });
  }
  return new MockPodProvider();
}
