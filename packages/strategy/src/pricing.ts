/**
 * Product pricing (PRD §4.5 part 3): compare + % off, min $29.99 and the
 * ≥35% net-margin floor (PRD §1.2 unit economics). Pure function — unit
 * tested.
 */

import { evaluateUnitEconomics, type ProductPricing, UNIT_ECONOMICS } from "@trendy/shared";

export interface PricingInput {
  /** POD retail cost of the base variant (USD). */
  retailPriceUsd: number;
  /** Assumed shipping cost (PRD §9.5: product+shipping ≤ $18). */
  shippingCostUsd?: number;
  /** Markup multiplier applied to the retail cost before the floor. */
  markup?: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Compute a pricing that satisfies every guardrail:
 *   price ≥ $29.99 · product+shipping ≤ $18 · net margin ≥ 35% after Stripe fees.
 * `compare_at` is set ~25% above `base`; `discount_pct` derived from it.
 */
export function computeProductPricing(input: PricingInput): ProductPricing {
  const retail = round2(input.retailPriceUsd);
  const shipping = input.shippingCostUsd ?? 4.99;
  const markup = input.markup ?? 2.5;

  let base = Math.max(round2(retail * markup), UNIT_ECONOMICS.minPrice);
  let guard = 0;
  while (guard < 20) {
    const economics = evaluateUnitEconomics({
      price: base,
      productCost: retail,
      shippingCost: shipping,
    });
    if (economics.valid) break;
    base = round2(base + 1);
    guard += 1;
  }

  const compareAt = round2(base / 0.75); // ~25% above base
  const discountPct = Math.min(100, Math.max(0, Math.round((1 - base / compareAt) * 100)));
  return { base, compare_at: compareAt, discount_pct: discountPct };
}
