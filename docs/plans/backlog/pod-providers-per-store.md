# Trendy — Backlog Plan: Configurable POD providers per store (trial: Spreadconnect + merchOne)

> **Version**: 0.1 · **Status**: Backlog (proposal, not approved) · **Date**: 2026-08-08
> **Depends on**: none (independent; sequenced before or parallel to `in-house-mockup-generation.md`)
> **PRD impact on approval**: update §3.2 (`stores`/`products`/`orders` field specs), §6.1 (provider table), §2.4 (env vars), §5.2 (webhook route)
> **References**: `docs/plans/trendy-prd.md` §6.1, §3.2 · `docs/pod-providers.md` §2.1, §2.2, §7

---

## 1. Purpose

Give Spreadconnect and merchOne a real trial by making the POD layer **provider-agnostic with per-store provider selection**. Today the PRD models only **Printful** (`packages/pod/providers/printful` — "the only provider for now"). The provider research (`docs/pod-providers.md`) ranks **Spreadconnect (5/5)** and **merchOne (5/5)** as the only providers that match Printful's automation set (raw API + API mockups + webhooks + US *and* EU production) — and they are **independent of the FYUL risk cluster** (Printful + Printify merged Nov 2024). A trial on these two providers validates the multi-provider strategy, unit economics per region, and redundancy before M2 volume locks in Printful assumptions.

The "trial" is first-class here: **validate in each provider's sandbox/staging before any production integration** (Spreadconnect has a dedicated staging environment with event simulation; merchOne stores default to sandbox mode).

## 2. Current state

- **PRD §6.1** — `packages/pod` core is described as provider-agnostic (catalog · products · orders · mockups · sync) with a single `providers/printful` adapter. Store/product/order payloads are Printful-shaped: `stores.printful`, `products.printful`, `orders.printful`.
- **Repo** — `packages/pod` does **not exist yet** (only `packages/shared` schemas are scaffolded, pre-M2). This is the right moment to introduce the provider registry and per-store config *before* any adapter ships, so Printful is written against the shared interface from day one.
- **Research facts** (pod-providers.md):

| | Spreadconnect (ex-SPOD) | merchOne |
|---|---|---|
| API | `api.spreadconnect.app`; `X-SPOD-ACCESS-TOKEN` | `docs.merchone.com`; HTTP Basic (API user + key) |
| Sandbox | ✅ dedicated staging + `simulate` endpoints | ✅ stores default to sandbox |
| Webhooks | ✅ signed HMAC `X-SPRD-SIGNATURE` | ✅ events, 60s timeout + retries |
| Rate limits | ✅ 60 req/min | ✅ 60 req/min (mockups 100/min) |
| Production | US (Las Vegas) + EU (DE/CZ/PL) | US (Miami/Columbus) + EU (DE/PL/LV) |
| Tee landed (US) | ~$10–11.75 | ~$13.25 |
| GPSR | ⚠️ manual (merchant responsible) | moderate (German law, seller responsible) |

## 3. Design

### 3.1 Provider abstraction — `packages/pod`

- `packages/pod/types.ts`
  - `PodProviderId = "printful" | "spreadconnect" | "merchone"` (shared zod enum, exported from `packages/shared/src/schemas.ts` as `POD_PROVIDERS` / `PodProvider` so backoffice and agent skills share it).
  - `PodProvider` interface (one implementation per provider):
    - `listCatalog()` / `getProductType(id)` — catalog lookup
    - `createProduct(spec)` — product/variant sync
    - `createOrder(order)` / `getOrderStatus(orderId)` — order lifecycle
    - `verifyWebhook(headers, rawBody)` — signature verification (HMAC where supported)
    - `getPrintAreas(productTypeId)` — placement geometry (feeds the in-house compositor — see `in-house-mockup-generation.md`)
    - `getBulkQuote(sku, qty)` — bulk pricing tiers (feeds `sku-preorder-suggestion.md`)
    - `sandboxBaseUrl` / `productionBaseUrl` + credential loading from env
- `packages/pod/registry.ts` — `getProvider(store, settings)` factory; validates credentials at boot; fails loud on an unconfigured provider.

### 3.2 Configuration model

- **Settings** (new keys in `packages/shared/src/settings.ts` + zod in `schemas.ts`):
  - `pod.providers` — `Record<PodProviderId, {enabled, sandbox, credentialRefs, webhook_secret_ref}>`. Secrets are **not stored in PocketBase**; settings hold references to env vars (e.g. `credentialRefs: {token: "SPREADCONNECT_API_TOKEN"}`), consistent with the PRD's server-side-only secrets rule.
- **Env vars** (PRD §2.4 additions):
  - `PRINTFUL_API_TOKEN` (existing plan) · `SPREADCONNECT_API_TOKEN` (+ optional `SPREADCONNECT_STAGING=1`)
  - `MERCHONE_API_USER` + `MERCHONE_API_KEY` (+ `MERCHONE_SANDBOX=true` default)
- **Per-store config** (schema renames, pre-live so breaking changes are free):
  - `stores.provider: PodProviderId` (default `"printful"`)
  - `stores.printful` → `stores.pod` — `{provider, synced_at, product_ids}`
  - `products.printful` → `products.pod` — `{provider, catalog_product_id, catalog_variant_ids, sync_id, external_id, print_areas[]}`
  - `orders.printful` → `orders.pod` — `{provider, order_id, status, raw}`
  - Migration: simple rename migration (nothing is live; no backfill needed beyond defaults).

### 3.3 Adapters

- `packages/pod/providers/{printful,spreadconnect,merchone}.ts` — each implements `PodProvider`; each ships `__tests__` with mocked `fetch` (bun) covering: catalog fetch, product create, order create + status, webhook verification, rate-limit (429 + `Retry-After`) handling.
- **Trial spike (Phase 1, before writing adapters)**: manual sandbox walkthroughs against real accounts to verify auth, quote API, catalog shape, order simulation, and webhook delivery. Findings update the interface if needed (e.g. merchOne's `is_test` flag, Spreadconnect's async article creation with `202`).

### 3.4 Webhook dispatch

- Single storefront route **`POST /webhooks/pod`** replaces provider-specific receivers (PRD §5.2). Dispatch: look up the store by `external_id`/order ref → verify signature with that store's provider + secret → call the adapter's status handler → update `orders.pod`.
- **Idempotency**: key on provider event id; duplicate deliveries no-op (mirrors `stripe_checkout_session_id` uniqueness pattern, PRD §4.8 AC3).
- `/webhooks/stripe` unchanged.

### 3.5 Back-office

- Settings page: enable/disable each provider, toggle sandbox, show credential status (set/not set, from env refs).
- Store detail: **provider selector** (disabled for `live` stores without a re-sync flow), sync status.
- API: `GET/PUT /api/settings/pod/providers`; `PATCH /api/stores/[id]` with `{provider}` → triggers a `products` agent-run stage for re-sync; recorded in `agent_runs`.

### 3.6 Unit-economics validation (pod-providers.md §7.5)

- Same SKU quoted across **≥2 providers** at M2.5; let the ≤$18 landed-cost guardrail pick the provider per store/region.
- **Catalog-price drift check** job: weekly re-quote of live SKUs; surface margin-floor violations in the ops dashboard (Printful/Gelato/Spreadconnect change base prices regularly).

## 4. Implementation steps

| Phase | Scope | Exit check |
|---|---|---|
| **0. Trial spike** | Create Spreadconnect staging + merchOne sandbox accounts; verify auth, catalog, quote, order simulation, webhooks by hand | Written findings; interface finalized |
| **1. Interface + config** | `PodProviderId` enum, `PodProvider` interface, registry, settings keys + zod, env vars, schema migration | `bun test` green; settings round-trip |
| **2. Spreadconnect adapter** | Staging-first implementation + mocked tests | Order lifecycle simulated on staging |
| **3. merchOne adapter** | Sandbox-first implementation + mocked tests | Order lifecycle simulated in sandbox |
| **4. Webhook dispatch + back-office** | `/webhooks/pod`, store provider selector, settings UI | Cross-provider webhook test passes |
| **5. Unit-economics + drift** | Multi-provider quote validation, drift-check job | Guardrail report per provider |
| **6. Docs** | Update PRD §6.1/§3.2/§2.4, pod-providers.md status | `make sync-plan` consistent |

## 5. Acceptance criteria

1. `stores.provider` accepts `printful | spreadconnect | merchone`; persisted and zod-validated.
2. A store configured on each provider completes catalog lookup → create product → create order → status update via the **same caller code** (only the provider id differs), passing mocked tests and staging/sandbox smoke tests.
3. Webhooks from each provider are verified by signature and dispatched to the correct adapter; duplicate deliveries are idempotent.
4. Switching a store's provider re-syncs products and is recorded in `agent_runs` (store must be non-live or use the explicit re-sync flow).
5. The same SKU is quoted on ≥2 providers; the ≤$18 guardrail is evaluated per provider; the drift-check job surfaces price changes.
6. No provider secret is stored in PocketBase (env refs only).
7. Full test suite (typecheck + lint + test) passes.

## 6. Risks & open items

- **Spreadconnect catalog is small** (~200–250 products) — product-type coverage must be checked for t-shirts/mugs before committing a store.
- **merchOne daily limits** on mockup-heavy integrations — largely moot once in-house mockup generation ships (see `in-house-mockup-generation.md`); order/catalog limits are the ones that matter here.
- **Manual onboarding** once per provider (create account, obtain token) — document steps in the ops runbook.
- **GPSR**: both providers are manual (merchant is responsible) — keep `gpsr_manufacturer` / `gpsr_representative` on every product regardless of provider (pod-providers.md §7.7).
- **Provider churn** (Gooten→OrderMesh precedent) — the registry is the hedge; never hard-code provider specifics outside adapters.

## 7. References

- PRD §6.1 (Printful integration contract), §3.2 (collections), §5.2 (webhook route), §1.2 (unit economics)
- `docs/pod-providers.md` §2.1 (Spreadconnect), §2.2 (merchOne), §7 (recommended provider strategy), §8 (open items)
- `packages/shared/src/schemas.ts`, `packages/shared/src/settings.ts` (current schema/settings)
