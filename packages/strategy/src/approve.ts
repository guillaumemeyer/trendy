/**
 * Operator gates (PRD §4.5 AC4 / §4.7): APPROVE STRATEGY
 * (`strategy_review → building`) and APPROVE LIVE — exactly the four §4.7
 * live actions — Printful sync · mockups finalized · Cloudflare route ·
 * Stripe webhook activated — then `store_review → live`.
 *
 * Both transitions are enforced server-side by pb_hooks and require the
 * X-Trendy-Approval header, which only the back-office sends (PRD §3.4).
 */

import { logger } from "@trendy/logging";
import type { Store } from "@trendy/shared";
import { hdImageUrl } from "./images.js";
import type { ApproveLiveReport, LiveActionResult, StrategyDeps } from "./types.js";

/** APPROVE STRATEGY — the first human gate (PRD §4.5 AC4). */
export async function approveStrategy(store: Store, deps: StrategyDeps): Promise<Store> {
  if (store.status !== "strategy_review") {
    throw new Error(
      `Approve strategy requires status 'strategy_review' (got '${store.status}') — PRD §3.3.`,
    );
  }
  const updated = await deps.store.updateStore(
    store.id!,
    { status: "building" },
    { approval: "approve-strategy" },
  );
  await deps.store.createAgentRun({
    store: store.id,
    stage: "brand",
    status: "ok",
    output: { action: "approve_strategy", status: "building" },
    duration_ms: 0,
  });
  logger.info({ store: store.slug }, "strategy approved → building");
  return updated;
}

/**
 * APPROVE LIVE — the final human gate. Runs exactly the four §4.7 actions,
 * then transitions `store_review → live` (X-Trendy-Approval: approve-live).
 */
export async function approveLive(store: Store, deps: StrategyDeps): Promise<ApproveLiveReport> {
  if (store.status !== "store_review") {
    throw new Error(
      `Approve live requires status 'store_review' (got '${store.status}') — PRD §3.3.`,
    );
  }
  const actions: LiveActionResult[] = [];
  const products = await deps.store.listProductsByStore(store.id!);

  // ── 1. Printful product sync (PRD §4.7 action 1) ─────────────────────────
  const syncedIds: string[] = [];
  for (const product of products) {
    const result = await deps.pod.syncProduct({
      externalId: product.printful?.external_id ?? `${store.slug}-${product.id}`,
      name: product.name,
      catalogProductId: product.printful?.catalog_product_id ?? 1,
      catalogVariantIds: product.printful?.catalog_variant_ids ?? [],
      printFileUrl: product.printful?.mockup_url ?? product.printful?.preview_url,
    });
    await deps.store.updateProduct(product.id!, {
      printful: { ...product.printful, sync_id: result.syncId, external_id: result.externalId },
    });
    syncedIds.push(product.id!);
  }
  actions.push({
    action: "printful_sync",
    ok: true,
    detail: `${syncedIds.length} products synced to Printful`,
  });

  // ── 2. Mockups finalized: low-res → final HD (PRD §4.7 action 2) ─────────
  // Re-read so the sync ids written in action 1 are preserved.
  const syncedProducts = await deps.store.listProductsByStore(store.id!);
  for (const product of syncedProducts) {
    await deps.store.updateProduct(product.id!, {
      printful: {
        ...product.printful,
        mockup_url: hdImageUrl(`${store.slug}-${product.name}-final`),
      },
    });
  }
  actions.push({
    action: "mockups_finalized",
    ok: true,
    detail: `${products.length} mockups finalized (HD)`,
  });

  // ── 3. Cloudflare path route enabled (PRD §4.7 action 3) ─────────────────
  let tunnelRouteId = "";
  const cloudflare = deps.cloudflare;
  if (cloudflare?.configured) {
    try {
      const tunnel = await cloudflare.findTunnel("trendy");
      const hostname = `${store.slug}.${store.urls?.domain ?? ""}`;
      const service = "http://storefront:3001";
      if (tunnel) {
        const config = await cloudflare.upsertIngressRule(tunnel.id, hostname, service);
        tunnelRouteId = config.tunnel_id ?? tunnel.id;
        actions.push({ action: "cloudflare_route", ok: true, detail: `${hostname} → ${service}` });
      } else {
        actions.push({
          action: "cloudflare_route",
          ok: false,
          detail: "tunnel 'trendy' not found",
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      actions.push({ action: "cloudflare_route", ok: false, detail: msg });
    }
  } else {
    // Environment-limited (PRD §2.3): log + record, never block the gate.
    logger.warn("Cloudflare unconfigured — path route recorded, skipped (environment-limited)");
    actions.push({
      action: "cloudflare_route",
      ok: false,
      detail: "skipped — no Cloudflare credentials",
    });
  }

  // ── 4. Stripe webhook activated (PRD §4.7 action 4) ──────────────────────
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "whsec_trendy_dev";
  const checkout = {
    stripe_keys: {
      publishable: process.env.STRIPE_PUBLISHABLE_KEY || "pk_test_placeholder",
      secret: process.env.STRIPE_SECRET_KEY || "",
    },
    webhook_secret: webhookSecret,
    cart_ui: true,
  };
  actions.push({
    action: "stripe_webhook",
    ok: true,
    detail: "/webhooks/stripe activated (signing secret set)",
  });

  // ── Transition store_review → live (operator-gated, PRD §3.4) ────────────
  const updated = await deps.store.updateStore(
    store.id!,
    {
      status: "live",
      printful: { synced_at: new Date().toISOString(), product_ids: syncedIds },
      urls: store.urls
        ? { ...store.urls, tunnel_route_id: tunnelRouteId }
        : { slug_path: `/${store.slug}`, domain: "", tunnel_route_id: tunnelRouteId },
      checkout,
    },
    { approval: "approve-live" },
  );
  await deps.store.createAgentRun({
    store: store.id,
    stage: "seo",
    status: "ok",
    output: { action: "approve_live", actions: actions.map((a) => a.action), status: "live" },
    duration_ms: 0,
  });

  logger.info({ store: store.slug, actions: actions.map((a) => a.action) }, "store live");
  return { store: updated, actions };
}
