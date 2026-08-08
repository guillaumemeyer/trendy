# Trendy — Backlog Plan: Suggest bulk preorder for fast-moving SKUs (sell-through rate)

> **Version**: 0.1 · **Status**: Backlog (proposal, not approved) · **Date**: 2026-08-08
> **Depends on**: `pod-providers-per-store.md` (per-provider bulk quotes) · in-house mockups not required
> **PRD impact on approval**: update §4.10/§4.10.1 (operate loop), §3.2 (`orders`, `products`, `refresh_proposals` specs), §1.2 (unit-economics note on bulk ordering)
> **References**: `docs/plans/trendy-prd.md` §4.10, §4.10.1, §3.2 · `docs/pod-providers.md` §6.5 (economics), §7.5 (quote validation)

---

## 1. Purpose

When a SKU demonstrates enough **sell-through (STR)**, suggest preordering it in **larger quantities** from the POD provider. A fast mover deserves: (a) cheaper per-unit cost via provider bulk tiers, (b) lower per-unit shipping, (c) supply security against trend-peak stockouts. Consistent with Trendy's operating principles, this is **suggest-only** — nothing is ordered, held, or changed on the live store until the operator approves.

This also changes Trendy's risk profile deliberately: v1 is zero-inventory POD (PRD §1.1). The plan bounds that risk with small minimums, sustained-velocity gates, per-SKU caps, and an explicit archive/dispose path.

## 2. Current state

- **No inventory in v1** — every order is manufactured on demand (PRD §1.1). There is currently no concept of held stock.
- **Data available**: `orders.items` records per-item `{product, variant, qty, unit_price}` — PocketBase orders are **authoritative** for units sold (GA4 `purchase` events exist but are analytics, not books).
- **Suggestions exist today** via `refresh_proposals.suggestions` with types `brand | store | blog | product | concept_sku` (PRD §4.10.1) — no `preorder`/inventory type yet.
- **Provider economics**: bulk tiers exist (Printful bulk pricing, merchOne volume pricing, Spreadconnect volume discounts) but are **unverified** — pod-providers.md §7.5 mandates quote-API validation before relying on them.

## 3. Design

### 3.1 Metric definitions (`packages/shared/src/preorder.ts`, pure functions)

STR is ambiguous in a zero-inventory system, so the plan defines it explicitly and makes it configurable:

- `velocity(sku, W)` = units sold in trailing window `W` (default 30d) ÷ `W` → **units/day**.
- `sell_through_rate(sku)` = units sold since last bulk receipt ÷ units received in that receipt. **Undefined until the first bulk order exists** (no received stock to sell through).
- **Trigger rule** (all must hold):
  - `velocity ≥ min_velocity` (default e.g. 0.5 units/day ≈ 3.5/wk)
  - AND (`no bulk order yet` OR `sell_through_rate ≥ min_sell_through` (default e.g. 0.8))
  - AND the condition held for `min_consecutive_weeks` (default 2) — sustained, not a spike.

Pure, unit-testable functions: `computeSkuVelocity`, `computeSellThroughRate`, `evaluatePreorder`, `recommendQuantity`, `projectSavings`.

### 3.2 Suggestion schema (`packages/shared/src/schemas.ts`)

- Extend `RefreshSuggestionSchema.type` enum: add **`preorder`**.
- New optional fields on `RefreshSuggestionSchema`:
  - `sku`, `provider` (`PodProviderId`), `provider_sku`
  - `units_sold`, `window_days`, `velocity`, `sell_through_rate`
  - `recommended_qty`, `current_unit_cost`, `bulk_unit_cost`, `projected_savings_usd`
  - `lead_time_days`, `inventory_units`, `reason`
- `recommended_qty = ceil(velocity × (lead_time_days + review_lead_days) × safety_factor)` (newsvendor-style; all inputs configurable).

### 3.3 Settings (`packages/shared/src/settings.ts`)

New key `pod.preorder`:

```jsonc
{
  "enabled": false,              // off until provider bulk tiers are verified
  "min_velocity": 0.5,           // units/day
  "min_sell_through": 0.8,
  "min_consecutive_weeks": 2,
  "window_days": 30,
  "lead_time_days": 14,          // provider production + transit
  "review_lead_days": 7,         // operator approval window
  "safety_factor": 1.5,
  "min_savings_usd": 50,         // floor for a suggestion to be worth it
  "max_units_per_sku": 100,      // per-SKU cap (risk bound)
  "bulk_tiers": {}               // per-provider bulk price tables (verified)
}
```

### 3.4 Bulk quotes — `packages/pod/providers/<x>/bulk.ts`

- Per-provider `getBulkQuote(sku, qty)` using verified tier tables (from `pod-providers-per-store.md` Phase 5 quote validation).
- Suggestion is emitted only if `projected_savings ≥ min_savings_usd` **and** the landed cost at bulk price still respects the ≤$18 guardrail (PRD §1.2).

### 3.5 Job + approval flow

- **New Hermes cron job** (weekly, per live store — sibling of §4.10.1 trend reassessment): skill `trendy/sku-preorder-analysis` reads orders (last 90d) → groups by SKU → computes metrics → writes qualifying SKUs as `preorder` suggestions into a `refresh_proposals` row (`period` = ISO week).
- **Back-office**: preorder suggestions render in the existing refresh-proposals UI (quantity, cost per unit, savings, lead time).
- **Approval** → `packages/pod` bulk order on the store's provider (mocked in tests) → on receipt, record **inventory** on `products.pod.inventory: {units, received_at, unit_cost, order_id}` → subsequent STR is computed against received units.
- **Idempotency**: one suggestion per `(store, sku, period)`; duplicate approvals no-op.
- New `AGENT_RUN_STAGES` value: **`preorder`** for the analysis/execution stage audit trail.

## 4. Implementation steps

| Phase | Scope | Exit check |
|---|---|---|
| **1. Metrics** | `preorder.ts` pure functions + unit tests | Math green (velocity, STR, qty, savings) |
| **2. Schema + settings** | `preorder` suggestion type, fields, `pod.preorder` settings, migration | Zod round-trip green |
| **3. Bulk quotes** | Per-provider tier tables + `getBulkQuote` (verified numbers) | Quotes match provider docs/sandbox |
| **4. Weekly job** | `sku-preorder-analysis` skill, cron entry, suggestions into `refresh_proposals` | Suggestions appear only for qualifying SKUs |
| **5. Approval → bulk order → inventory** | Back-office action, bulk order via provider (mocked), inventory record, STR-after-receipt | End-to-end mocked test passes |
| **6. Docs** | Update PRD §4.10/§3.2; runbook for dispose/archive path | `make sync-plan` consistent |

## 5. Acceptance criteria

1. Metric math is unit-tested (velocity, sell-through rate, recommended quantity, projected savings).
2. The weekly job creates `preorder` suggestions **only** for SKUs passing all thresholds; suggestions are **suggest-only** — no order is placed without operator approval.
3. Approval creates exactly one bulk order on the store's provider (mocked); duplicate approval is idempotent.
4. Received inventory is recorded on `products.pod.inventory`; STR is computed against received units thereafter.
5. Projected savings respect both `min_savings_usd` and the ≤$18 landed-cost guardrail at bulk prices.
6. Nothing on the live storefront changes without operator action.
7. Full test suite (typecheck + lint + test) passes.

## 6. Risks & open items

- **STR definition needs a decision**: velocity-based vs received-based. The plan defaults to both (velocity for the first order, STR-after-receipt for reorders) and keeps every threshold configurable — flag for operator confirmation at approval.
- **Holding inventory breaks the "zero inventory" v1 model** (PRD §1.1). Mitigations: small minimum qty (20–50), sustained-velocity gate, per-SKU cap, and an archive/dispose path for unsold stock (markdown → donate/dispose, recorded as a cost entry).
- **Bulk availability is provider-dependent**: Printful/merchOne support bulk/volume ordering; verify Spreadconnect's volume-discount flow before enabling for it. Disable per provider if unsupported.
- **Bulk tier numbers are unverified** — `pod.preorder.enabled` stays `false` until quote-API validation (pod-providers.md §8) completes.
- **Unit-economics guardrail** is defined for single-item economics; bulk orders change per-unit cost — re-evaluate margin at the bulk price before suggesting (done in §3.4).

## 7. References

- PRD §4.10/§4.10.1 (operate loop, refresh proposals), §3.2 (`orders`, `products`, `refresh_proposals`), §1.2 (unit economics)
- `docs/pod-providers.md` §6.5 (landed costs), §7.5 (multi-provider quote validation)
- `pod-providers-per-store.md` §3.1 (`PodProvider.getBulkQuote()`), §3.6 (quote validation + drift check)
- `packages/shared/src/schemas.ts` (`RefreshSuggestionSchema`, `OrderItemSchema`), `packages/shared/src/settings.ts`
