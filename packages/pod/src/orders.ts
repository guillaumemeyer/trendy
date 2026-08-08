/**
 * Order pipeline (PRD §4.8): Stripe `checkout.session.completed` webhook →
 * PocketBase `orders` (idempotent on `stripe_checkout_session_id`) + upsert
 * `customers` by email + Printful create-order → `orders.submitted`.
 *
 * The storefront app wires these pure functions to PocketBase via the
 * `OrderStore` interface; providers are mocked in tests.
 */

import { logger } from "@trendy/logging";
import { advanceOrderStatus, type Order, type OrderStatus } from "@trendy/shared";
import type { PodProvider } from "./providers/types.js";

export interface OrderStore {
  findOrderBySession(sessionId: string): Promise<Order | undefined>;
  createOrder(order: Order): Promise<Order>;
  updateOrder(id: string, patch: Partial<Order>): Promise<Order>;
}

export interface CustomerStore {
  upsertByEmail(input: { name?: string; email: string }): Promise<{ id: string }>;
}

export interface CheckoutWebhookPayload {
  id: string;
  object?: string;
  type?: string;
  data?: {
    object?: {
      id?: string;
      metadata?: Record<string, string>;
      customer_details?: { name?: string; email?: string };
      customer_email?: string;
      amount_total?: number;
      currency?: string;
      payment_status?: string;
      line_items?: { data?: Array<{ description?: string; quantity?: number }> };
    };
  };
}

export interface ProcessWebhookDeps {
  orders: OrderStore;
  customers: CustomerStore;
  pod: PodProvider;
  /** Map a product name/description → sync variant id for Printful. */
  resolveSyncVariantId: (description: string) => Promise<number | undefined>;
}

export interface ProcessWebhookResult {
  ok: boolean;
  order?: Order;
  duplicate?: boolean;
  error?: string;
}

/** Extract the line items summary from a completed checkout session. */
export function parseLineItems(payload: CheckoutWebhookPayload): Order["items"] {
  const items = payload.data?.object?.line_items?.data ?? [];
  return items.map((item) => ({
    product: item.description ?? "product",
    variant: item.description ?? "default",
    qty: item.quantity ?? 1,
    unit_price: 0,
  }));
}

/**
 * Handle a `checkout.session.completed` webhook: create/update the order
 * (idempotent on the session id), upsert the customer, then submit the order
 * to the POD provider.
 */
export async function processCheckoutSessionCompleted(
  payload: CheckoutWebhookPayload,
  deps: ProcessWebhookDeps,
): Promise<ProcessWebhookResult> {
  const session = payload.data?.object;
  const sessionId = session?.id ?? payload.id;
  if (!sessionId) {
    return { ok: false, error: "Missing checkout session id" };
  }

  // Idempotency: a replayed webhook must not create a duplicate order.
  const existing = await deps.orders.findOrderBySession(sessionId);
  if (existing) {
    logger.info({ sessionId }, "Duplicate webhook delivery — order already exists");
    return { ok: true, duplicate: true, order: existing };
  }

  const email = session?.customer_details?.email ?? session?.customer_email;
  if (!email) {
    return { ok: false, error: "Checkout session has no customer email" };
  }

  const customer = await deps.customers.upsertByEmail({
    name: session?.customer_details?.name ?? "",
    email,
  });

  const items = parseLineItems(payload);
  const amountTotal = session?.amount_total ?? 0;
  const order: Order = {
    store: session?.metadata?.store_id ?? "",
    stripe_checkout_session_id: sessionId,
    customer: customer.id,
    items,
    amounts: { subtotal: amountTotal / 100, shipping: 0, tax: 0, total: amountTotal / 100 },
    status: "created",
    printful: { status: "" },
  };
  const created = await deps.orders.createOrder(order);

  try {
    // Submit each item to the POD provider (mocked in tests).
    const syncVariantIds: number[] = [];
    for (const item of created.items) {
      const syncVariantId = await deps.resolveSyncVariantId(item.product);
      if (syncVariantId === undefined) {
        throw new Error(`No sync variant mapped for "${item.product}"`);
      }
      syncVariantIds.push(syncVariantId);
    }
    const providerResult = await deps.pod.createOrder({
      externalId: created.id ?? sessionId,
      recipient: {
        name: session?.customer_details?.name ?? "Customer",
        email,
        address1: "N/A",
        city: "N/A",
        countryCode: "US",
        zip: "00000",
      },
      items: syncVariantIds.map((syncVariantId, i) => ({
        syncVariantId,
        quantity: created.items[i]?.qty ?? 1,
      })),
    });

    const next = advanceOrderStatus("created", "submitted");
    const updated = await deps.orders.updateOrder(created.id!, {
      status: next,
      printful: { order_id: providerResult.orderId, status: providerResult.status },
    });
    return { ok: true, order: updated };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ error: msg, sessionId }, "Printful create-order failed");
    await deps.orders.updateOrder(created.id!, { status: "failed" as OrderStatus });
    return { ok: false, error: msg, order: created };
  }
}
