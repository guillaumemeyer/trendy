# Trendy — Backlog Plan: App-owned mockup generation (no provider mockup APIs)

> **Version**: 0.1 · **Status**: Backlog (proposal, not approved) · **Date**: 2026-08-08
> **Depends on**: `pod-providers-per-store.md` (print-area geometry comes from the provider abstraction) — but is independently implementable against Printful first
> **PRD impact on approval**: update §4.5/§4.6/§4.7 (mockup sourcing), §3.2 (`products` mockup fields), §2.2 (`packages/pod` description)
> **References**: `docs/plans/trendy-prd.md` §4.5, §4.6, §4.7 · `docs/pod-providers.md` §6.1, §2.1, §2.2

---

## 1. Purpose

Generate product mockups **in-app** instead of calling POD-provider mockup APIs. `docs/pod-providers.md` §6.1 calls provider mockup APIs **the autonomy bottleneck**:

- **Printful** throttles mockups to **2–10 req/min** (20,000 files/day cap) — catalog-scale generation is impractical.
- Several otherwise-viable providers have **no API mockups at all** (Prodigi, CustomCat, SwiftPOD, WHCC) — they would force a manual/UI step, which is disqualifying for an autonomous pipeline.
- **merchOne** applies daily limits to mockup-heavy integrations.
- Provider mockup APIs couple rendering to the provider's rate limits, formats, and costs, and some are template-bound (Gelato).

An in-house compositor removes rate limits, per-file costs, and provider coupling entirely — and makes **every** provider (including future ones without mockup APIs) mockup-capable with the same pipeline.

## 2. Current state

- **PRD §4.5/§4.7**: mockups are provider-generated — low-res "PREVIEW mockups" at Strategy approval, "finalized" via provider mockup API at Store review go-live.
- **Repo**: no `packages/pod` yet; design artwork comes from the xAI image API (`images/*`, `creative/*` skills, bounded-cost previews); `packages/creative` evaluation exists and is reusable as a quality gate.
- **Research facts**: every provider publishes **blank product photography** (free product images in catalog APIs) and **print-area geometry** (Printful print areas/placements, Spreadconnect views/hotspots, merchOne blueprints/variants/options, SwiftPOD print areas + DPI). These two inputs are all the compositor needs.

## 3. Design

### 3.1 Pipeline

```text
design artwork (PNG, from xAI image API / creative pkg)
  → placement geometry (provider, product, variant): print-area bbox,
    rotation, scale, DPI, technique, placement (front/back)
  → compose: blank asset + artwork overlay
    (SVG scene → rasterize with sharp; cylinder warp for mugs)
  → variants: front/back flat mockups (v1); mug wrap (v1.1);
    template lifestyle overlays (v2, bounded)
  → quality gate: packages/creative evaluation + spec checks
    (DPI, bleed, contrast, dimensions)
  → persist to PocketBase files; cache key =
    (design hash, provider, product, variant, color)
```

### 3.2 Components — `packages/pod/mockups/`

- **`geometry.ts`** — `PrintAreaSpec` zod schema: `{provider, product_type, placement (front|back), bbox {x, y, w, h}, rotation, dpi, technique}`. Populated from the provider catalog at sync time (via the `PodProvider.getPrintAreas()` method from `pod-providers-per-store.md`). This is the single source of truth for both mockups **and** print files.
- **`compositor.ts`** — pure TS: artwork PNG + blank asset + `PrintAreaSpec` → rendered PNG. Uses **sharp** (native, available in bun) with an SVG scene; **zero provider API calls**. Fully unit-testable with committed fixtures.
- **`blank-assets.ts`** — blank asset library per provider/product/variant/color. Fetched **once** from provider catalogs (public product images), stored in PocketBase files, re-fetched on a low-frequency refresh job. ToS check required (see Risks).
- **`quality.ts`** — automated verdicts: minimum DPI, bleed margins, contrast, dimensions vs spec; emits `pass/warn/fail` per mockup. Reuses `packages/creative` scoring where applicable.
- **`cli.ts`** — `bun run packages/pod/mockups/cli.ts render --store <id>` for regeneration/backfill.

### 3.3 Integration points

| PRD stage | Today (provider API) | After (in-app) |
|---|---|---|
| Strategy approval §4.5 | Printful previews (throttled) | Low-res renders (instant, unlimited, free) |
| Build §4.6 | — | **Print files** (artwork at required DPI per print-area spec) + HD mockups from the same geometry |
| Store review / live §4.7 | "Mockups finalized" via provider | Final mockups already in hand; go-live has **no provider-mockup dependency** |
| Refresh proposals §4.10.1 | low-res previews via image gen | Concept previews reuse the same compositor |

- New `AGENT_RUN_STAGES` value: **`mockups`** (alongside `assets`/`products`) so rendering is auditable and retryable like other stages.
- **Cache & idempotency**: render keyed on `(design hash, provider, product, variant, color)`; regenerate only when the design or spec changes. Refinements (chat, refresh proposals) reuse the cache.

### 3.4 What we stop doing

- Stop calling provider preview/mockup endpoints (`/previews`, `generate-mockup-images`, mockup tasks, etc.). Provider APIs remain for **catalog, products, orders, webhooks** — never for rendering.
- `products.mockups` stays as the storage field; `stores.printful`-era mockup assumptions are replaced by the compositor pipeline.

## 4. Implementation steps

| Phase | Scope | Exit check |
|---|---|---|
| **1. Geometry + blanks** | `PrintAreaSpec` schema; blank-asset fetch/store; populate spec from Printful catalog (then Spreadconnect/merchOne) | Specs match provider docs for ≥10 products |
| **2. Compositor** | sharp-based renderer, front/back flat mockups; fixtures + unit tests | Rendering works with no network calls (mocked test) |
| **3. Quality + cache + CLI** | spec checks, cache keying, persistence, regeneration CLI | Verdicts persisted; re-render is a cache hit |
| **4. Wire into stages** | Strategy preview → Build → Live; new `mockups` agent-run stage | Pipeline consumes in-app mockups end-to-end |
| **5. Mug wrap + placements (v1.1)** | Cylinder projection for mugs; multi-placement (front/back/sleeve) | Mug mockups pass quality gate |
| **6. Lifestyle (v2, optional)** | Template-based lifestyle overlays, bounded cost | Not blocking; tracked separately |

## 5. Acceptance criteria

1. A full mockup renders end-to-end with **zero provider mockup API calls** (verified by a network-mocked test that fails if any mockup endpoint is hit).
2. The same design renders on **≥2 providers / products / variants** from the same compositor; output dimensions and DPI match each provider's print-area spec.
3. Rendering is **rate-limit independent** (no throttling, no per-file cost); regeneration is cached and idempotent.
4. The quality gate catches at least: wrong DPI, missing bleed, low contrast; verdicts are persisted per mockup.
5. Strategy preview → Build → Live all consume in-app mockups; go-live does not depend on provider mockup availability.
6. Print files (Build §4.6) are produced from the same geometry as mockups, at the provider's required DPI.
7. Full test suite (typecheck + lint + test) passes.

## 6. Risks & open items

- **Blank-asset licensing**: confirm each provider permits storing and re-using their product photography (most do — it's the standard POD integration pattern); fallback is a small internal blank-photo shoot for the top ~20 SKUs.
- **3D/mug rendering** needs cylinder projection — keep flat-lay correctness as the floor; mug warp is a stretch goal with its own fixtures.
- **sharp native deps under bun** — verify runtime in the bun image; fallback is SVG→PNG via `resvg`/`@napi-rs/canvas` if sharp is unavailable.
- **Geometry accuracy** — Printful print areas are per-product via API; Spreadconnect exposes views/hotspots and merchOne exposes options; field mapping must be verified per provider in the Phase 1 spike.
- **Cost of a different kind**: in-app rendering moves work on-box; bounded by caching + fixture-driven tests. No financial cost per render.

## 7. References

- PRD §4.5 (strategy package), §4.6 (build assets/print files), §4.7 (go-live), §4.10.1 (refresh previews)
- `docs/pod-providers.md` §6.1 (mockup autonomy bottleneck), §6.2 (sandbox), §2.1/§2.2 (provider mockup capabilities)
- `pod-providers-per-store.md` §3.1 (`PodProvider.getPrintAreas()`), §3.3 (adapters)
