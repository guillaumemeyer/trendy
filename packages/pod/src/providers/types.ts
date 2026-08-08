/**
 * Provider-agnostic POD contracts (PRD §6.1). Future providers plug in behind
 * these interfaces — only `providers/printful` is implemented for now.
 */

export interface CatalogProduct {
  id: number;
  name: string;
  type: string;
  /** Variants available for this product (size/color combos). */
  variants: CatalogVariant[];
  /** Retail price at the provider (USD) — used for margin math. */
  retailPriceUsd: number;
}

export interface CatalogVariant {
  id: number;
  name: string;
  color?: string;
  size?: string;
}

export interface SyncProductInput {
  externalId: string;
  name: string;
  /** Printful catalog product id. */
  catalogProductId: number;
  /** Printful catalog variant ids to enable. */
  catalogVariantIds: number[];
  /** Print file URL (final HD asset) for the print area. */
  printFileUrl?: string;
}

export interface SyncProductResult {
  syncId: number;
  externalId: string;
  status: string;
}

export interface OrderItemInput {
  syncVariantId: number;
  quantity: number;
}

export interface CreateOrderInput {
  externalId: string;
  recipient: {
    name: string;
    email: string;
    address1: string;
    city: string;
    stateCode?: string;
    countryCode: string;
    zip: string;
  };
  items: OrderItemInput[];
}

export interface CreateOrderResult {
  orderId: number;
  status: string;
}

export interface MockupRequest {
  productId: number;
  variantIds: number[];
  /** URL or base64 image for the print area. */
  fileUrl: string;
}

export interface MockupResult {
  taskKey: string;
  status: "queued" | "completed" | "failed";
  /** Mockup image URLs once completed. */
  mockups?: Array<{ variantId: number; url: string }>;
  error?: string;
}

export interface PodProvider {
  readonly name: string;
  listCatalogProducts(): Promise<CatalogProduct[]>;
  getCatalogProduct(id: number): Promise<CatalogProduct | undefined>;
  syncProduct(input: SyncProductInput): Promise<SyncProductResult>;
  createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
  getOrderStatus(orderId: number): Promise<string>;
  generateMockup(request: MockupRequest): Promise<MockupResult>;
}

/** Select the Printful catalog product whose retail price fits the margin floor. */
export function pickAffordableProduct(
  products: CatalogProduct[],
  options: { maxProductCost?: number } = {},
): CatalogProduct | undefined {
  const maxCost = options.maxProductCost ?? 18;
  return products
    .filter((p) => p.retailPriceUsd <= maxCost)
    .sort((a, b) => a.retailPriceUsd - b.retailPriceUsd)[0];
}
