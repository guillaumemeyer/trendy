/**
 * Minimal Stripe client (checkout sessions + webhook signature verification).
 * No SDK dependency — REST + HMAC, fully testable with fixtures (PRD §6.2).
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const STRIPE_API_BASE = "https://api.stripe.com";

export interface StripeLineItem {
  price_data: {
    currency: string;
    product_data: { name: string };
    unit_amount: number; // cents
  };
  quantity: number;
}

export interface CreateCheckoutSessionInput {
  successUrl: string;
  cancelUrl: string;
  lineItems: StripeLineItem[];
  /** Idempotency key — reuse to avoid duplicate sessions. */
  idempotencyKey?: string;
  metadata?: Record<string, string>;
}

export interface CheckoutSession {
  id: string;
  url: string;
  status: string;
  amount_total: number;
  currency: string;
  customer_email?: string;
  customer_details?: { name?: string; email?: string };
  metadata?: Record<string, string>;
}

export function stripeConfigured(secretKey?: string): boolean {
  const key = secretKey ?? process.env.STRIPE_SECRET_KEY ?? "";
  return key.length > 0 && !key.startsWith("sk_test_placeholder");
}

export async function createCheckoutSession(
  input: CreateCheckoutSessionInput,
  secretKey?: string,
): Promise<{ ok: boolean; session?: CheckoutSession; error?: string }> {
  const key = secretKey ?? process.env.STRIPE_SECRET_KEY ?? "";
  if (!stripeConfigured(key)) {
    return { ok: false, error: "STRIPE_SECRET_KEY not configured" };
  }
  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("success_url", input.successUrl);
  body.set("cancel_url", input.cancelUrl);
  for (const item of input.lineItems) {
    body.append("line_items[0][quantity]", String(item.quantity));
    body.append("line_items[0][price_data][currency]", item.price_data.currency);
    body.append("line_items[0][price_data][unit_amount]", String(item.price_data.unit_amount));
    body.append("line_items[0][price_data][product_data][name]", item.price_data.product_data.name);
  }
  if (input.metadata) {
    for (const [k, v] of Object.entries(input.metadata)) {
      body.append(`metadata[${k}]`, v);
    }
  }
  try {
    const res = await fetch(`${STRIPE_API_BASE}/v1/checkout/sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/x-www-form-urlencoded",
        ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
      },
      body,
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `Stripe HTTP ${res.status}: ${text.slice(0, 300)}` };
    }
    const data = (await res.json()) as Record<string, unknown>;
    return {
      ok: true,
      session: {
        id: String(data.id),
        url: String(data.url),
        status: String(data.status),
        amount_total: Number(data.amount_total),
        currency: String(data.currency),
        customer_email: (data.customer_email as string) ?? undefined,
        metadata: (data.metadata as Record<string, string>) ?? undefined,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Verify a Stripe webhook signature (HMAC-SHA256, `t=...,v1=...` scheme).
 * Returns the parsed JSON payload when valid.
 */
export function verifyWebhookSignature(
  payload: string | Buffer,
  signatureHeader: string,
  secret: string,
  toleranceSeconds = 300,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const header = parseSignatureHeader(signatureHeader);
  if (!header) {
    return { ok: false, error: "Malformed Stripe-Signature header" };
  }
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - header.timestamp) > toleranceSeconds) {
    return { ok: false, error: "Webhook timestamp outside tolerance" };
  }
  const signedPayload = `${header.timestamp}.${payload.toString()}`;
  const expected = createHmac("sha256", secret).update(signedPayload).digest("hex");
  const provided = header.signatures.find((sig) => {
    try {
      const a = Buffer.from(expected);
      const b = Buffer.from(sig);
      return a.length === b.length && timingSafeEqual(a, b);
    } catch {
      return false;
    }
  });
  if (!provided) {
    return { ok: false, error: "Webhook signature mismatch" };
  }
  try {
    return { ok: true, data: JSON.parse(payload.toString()) as Record<string, unknown> };
  } catch {
    return { ok: false, error: "Webhook payload is not valid JSON" };
  }
}

function parseSignatureHeader(header: string): { timestamp: number; signatures: string[] } | null {
  const parts = header.split(",");
  let timestamp = 0;
  const signatures: string[] = [];
  for (const part of parts) {
    const [key, value] = part.split("=");
    if (key === "t") timestamp = Number.parseInt(value ?? "0", 10);
    if (key === "v1") signatures.push(value ?? "");
  }
  if (!timestamp || signatures.length === 0) return null;
  return { timestamp, signatures };
}

/** Build a `Stripe-Signature` header for tests (signing with the secret). */
export function signWebhookPayload(
  payload: string,
  secret: string,
  timestamp = Math.floor(Date.now() / 1000),
): string {
  const signed = `${timestamp}.${payload}`;
  const sig = createHmac("sha256", secret).update(signed).digest("hex");
  return `t=${timestamp},v1=${sig}`;
}
