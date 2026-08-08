# Trendy — Print-on-Demand Fulfillment Providers: Complete Comparison

> **Version**: 1.0 · **Research date**: 2026-08-08 · **Status**: Reference doc (live research)
> **Scope**: All print-on-demand (POD) fulfillment providers evaluated for use by **Trendy** — an autonomous, API-first eCommerce platform (custom storefront + SnipCart checkout, no Shopify/WooCommerce).
> **Companion doc**: `docs/plans/trendy-prd.md` (§6.1 currently assumes Printful; this doc is the evidence base for multi-provider strategy and M2.0 unit-economics validation).
> **Method**: Four parallel deep-web-research passes (big-four / US-volume / EU-UK / art-premium-others) against official docs, help centers, terms of service, and 2025–2026 reviews. Anything unverified is marked **⚠️**. All prices are USD unless noted, are seller base costs (what Trendy pays), exclude tax, and are snapshots — **verify via each provider's quote API before committing**.

---

## 0. Executive summary

### 0.1 The short version

- **Only about half of the ~30 providers evaluated have a raw public fulfillment API usable from a custom storefront — and only two (Spreadconnect, merchOne) have the full automation set (API mockups + true sandbox + webhooks + US *and* EU production).** Everything else is a marketplace (Redbubble, Zazzle…), a platform that forces its own checkout (Fourthwall), or a web-UI-only shop (AOP+, Sticker Mule, Print Aura, most art labs).
- **Top picks (all score ≥4.5/5):**
  1. **Spreadconnect (ex-SPOD)** — best API mechanics: dedicated staging sandbox, published 60 req/min limit, signed webhooks, API mockup generation, US **and** EU local production, cheapest tee economics.
  2. **merchOne** — full API (products, mockups, orders, webhooks), default sandbox, owned US + EU production, solid economics.
  3. **Shirtigo** — the only provider with **GPSR wired into the API**, plus API mockup generation and webhooks; EU-native.
- **The critical 2026 fact: Printful and Printify merged into FYUL (Nov 2024).** They share ownership, leadership and compliance systems — **they are not independent fallbacks for each other.** Independent redundancy must come from Gelato, Prodigi, merchOne, Spreadconnect, or Shirtigo.
- **The autonomy gap is mockups, then sandbox.** Only Printful, Spreadconnect, Shirtigo, Gooten and merchOne offer true API-driven mockup generation. Only Spreadconnect, Prodigi, merchOne and CustomCat offer a real sandbox/staging. Printify has neither.
- **Unit economics check:** with a product+shipping ≤ **$18** ceiling, all Tier-1/Tier-2 providers pass for basic t-shirts and mugs — **except** Teemill (~$25+ shipped to EU), Contrado (premium), and Apliiq (borderline). Printful's premium tees (~$16.5 landed) sit closest to the ceiling.
- **Disqualified outright (no public API):** AOP+, Sticker Mule, Print Aura, Printique, Fracture, CanvasChamp, Woven Monkey, and the marketplace-only players.

### 0.2 Fit scores at a glance

| Provider | API | API mockups | Sandbox | Webhooks | US prod | EU prod | Tee landed (US) | Mug landed (US) | **Fit (1–5)** |
|---|---|---|---|---|---|---|---|---|---|
| **Spreadconnect (SPOD)** | ✅ | ✅ | ✅ dedicated | ✅ signed | ✅ | ✅ DE/PL/CZ | ~$10–11.75 | ~$10.20–14.25 | **5/5** |
| **merchOne** | ✅ | ✅ | ✅ default | ✅ | ✅ | ✅ DE/PL/LV | ~$13.25 | ~$11.80 | **5/5** |
| **Shirtigo** | ✅ | ✅ | ⚠️ | ✅ | ❌ | ✅ DE | ~€11–15.5 (DE/EU) | ~€10–13 (DE/EU) | **4.5/5** |
| **Printful** | ✅ | ✅ (best) | ❌ | ✅ | ✅ | ✅ LV/ES/UK | ~$16.4 | ~$12.4 | **4/5** |
| **Gelato** | ✅ | ⚠️ template-bound | ❌ | ✅ | ✅ | ✅ 32 countries | ~$13.5–14.5 | ~$12–12.5 | **4/5** |
| **Gooten** | ✅ | ✅ (2 endpoints) | ⚠️ test-flag | ✅ | ✅ network | ✅ network | ~$13.60 | ~$10.75 | **4/5** ⚠️ post-acquisition |
| **CustomCat** | ✅ | ❌ | ✅ param | ✅ | ✅ (Detroit) | ❌ | ~$14.60 Lite / $11.90 Pro | ~$11.80 / $8.75 Pro | **3/5** |
| **SwiftPOD** | ✅ | ❌ | ⚠️ test-flag | ✅ signed | ✅ | ❌ | ~$12–16 | ⚠️ | **3/5** |
| **Prodigi** | ✅ | ❌ | ✅ official | ✅ (retry ⚠️) | ✅ | ✅ NL/UK | ~$13.5–15.5 | ~$10–12 | **3/5** |
| **Printify** | ✅ | ⚠️ auto-only | ❌ | ✅ signed | ✅ 140+ | ✅ 140+ | ~$12.5–13.5 | ~$11–13 | **3/5** |
| **WHCC** | ✅ | ⚠️ Editor API | ✅ | ✅ | ✅ | ❌ weak | — (no tees) | ~$13.45 | **3/5** (art/mug lane) |
| **Apliiq** | ✅ | ✅ | ⚠️ | ✅ signed | ✅ | ❌ | ⚠️ >$18 | — (no mugs) | **3/5** |
| **Teemill** | ✅ | ⚠️ | ❌ | ❌ (polling) | ❌ | ✅ UK+EU | ~$25+ to EU ❌ | ⚠️ | **3/5** |
| **Contrado** | ✅ | ⚠️ 2D/3D | ⚠️ | ✅ | ❌ | ✅ UK | premium ❌ | premium ❌ | **2.5/5** |
| **Sinalite/Printbest** | ✅ (NA only) | ❌ | ✅ | ⚠️ | ✅ | ❌ | — | — | **2/5** |
| **Bay Photo (Sensaria)** | ⚠️ gated | ❌ | ⚠️ | ⚠️ | ✅ | ⚠️ | — | — | **2/5** |
| **AOP+ / Sticker Mule / Print Aura / Printique / Fracture / CanvasChamp / Woven Monkey** | ❌ | ❌ | ❌ | ❌ | varies | varies | varies | varies | **0–1/5** |

---

## 1. Trendy's selection criteria (the filter)

A provider must satisfy, in order of importance:

1. **Raw public REST API** — catalog lookup, product/variant sync, product creation, create-order, order status. No Shopify/Etsy-only integrations.
2. **API-driven mockup generation** (strongly preferred) — Trendy generates art itself (xAI image API) and needs rendered product mockups + print specs programmatically. Web-UI-only mockups break the autonomous pipeline.
3. **Webhooks** for order status (polling is acceptable but costly and laggy).
4. **Sandbox / staging** for test-first development.
5. **Unit economics**: product + shipping ≤ **$18**; retail ≥ **$29.99**; ≥35% net margin (cost ceiling ≈ $19.49 pre-processing, platform budget = $18).
6. **Geographies**: Worldwide with US/FR/UK/DE defaults → US **and** EU local production are strongly preferred (customs, speed, margin).
7. **GPSR** (EU General Product Safety Regulation, enforceable since Dec 2024): API-wired or at least a documented free EU Responsible Person.
8. **Account/IP risk**: low probability of automated flagging or account termination — Trendy feeds many designs with no per-order human review.

---

## 2. Tier 1 — Recommended providers (detailed profiles)

### 2.1 Spreadconnect (formerly SPOD) — Spread Group, Leipzig DE — **5/5**

| Aspect | Detail |
|---|---|
| Status 2026 | Active. SPOD rebranded to **Spreadconnect** (2024–25); same entity (Spreadshirt Print On Demand GmbH, part of Spread Group / sprd.net AG). Group acquired BerlinTextil (Nov 2024). |
| API | `https://api.spreadconnect.app` — ReDoc docs; auth `X-SPOD-ACCESS-TOKEN`. Full product creation (`POST /articles`, async 202), `GET /productTypes` (250+ blanks incl. apparel/mugs), `POST /designs/upload`, `POST /productTypes/{id}/previews`, `POST /orders` (multi-step confirm), shipping types, shipments/tracking, webhooks/subscriptions. |
| Mockups | ✅ **API-driven** via the previews endpoint and article creation; full control via views/hotspots/custom positions. |
| Sandbox | ✅ **Dedicated staging** (`login.spreadconnect-staging.app`, separate account) with `simulate` endpoints for order-processed/shipment-sent/cancelled — best-in-class for autonomous testing. |
| Webhooks | ✅ Signed (`X-SPRD-SIGNATURE` HMAC); events `Article.*`, `Order.cancelled/processed/needs-action`, `Shipment.sent`; at-least-once with `202 accepted` ack. |
| Rate limits | ✅ 60 calls/min per integration (429 + retry headers). |
| Economics | Tee (Gildan 64000/5000): $6.39–8.17 incl. one print area + $3.57 US ship ≈ **$9.96–11.74**. 11oz mug: $3.70–7.73 + $6.50 ≈ **$10.20–14.23**. Extra print areas ~$5. |
| Shipping | Local production **US (Las Vegas)** + **EU (Leipzig DE, Krupka CZ, Legnica PL)**; ~48h production; EU ship ~€3.99–4.99; UK ships from EU (customs risk >£135, 1–2 weeks). |
| GPSR | ⚠️ Manual — merchant responsible; Spreadshirt Print On Demand GmbH (Leipzig) details commonly listed. No API-wired GPSR (unlike Shirtigo). |
| Onboarding / risk | Free, self-serve, instant; strict-but-standard content policy; low termination reputation. |
| Verdict | The most "autonomous-friendly" provider evaluated: staging sandbox + rate limits + webhooks + API mockups + US/EU production + cheapest tee economics. Smallest catalog (~200–250 products) is the trade-off. |

Sources: [API docs](https://api.spreadconnect.app/docs/) · [staging FAQ](https://faq.spreadconnect.app/hc/en-us/articles/10416399512732) · [pricing review](https://merchtitans.com/blog/spod-print-on-demand-review-2026) · [EU production](https://faq.spreadconnect.app/hc/en-us/articles/360020925779) · [shipping](https://www.spreadshop.com/helpcenter/production-shipping/what-are-spreadconnects-shipping-times-and-prices/)

### 2.2 merchOne (Picanova GmbH / The Customization Group) — Cologne DE — **5/5**

| Aspect | Detail |
|---|---|
| Status 2026 | Active, independent; operated by Picanova GmbH (The Customization Group). Wall-art/home-decor heritage with growing apparel. |
| API | `docs.merchone.com` (v1 + beta, `llms.txt` available, PHP/Laravel/JS SDKs). Auth: HTTP Basic (API user + key). Endpoints: `/blueprints`+variants+options, `/products` (create/list w/ SKUs), `/orders` (create w/ `is_test`, accept, update-address, cancel), `/shipping/rates`, `/library` (image upload), `/countries`. |
| Mockups | ✅ **API-driven** (mockup/preview generation is an API feature; 100 req/min; daily limits for mockup-heavy integrations). |
| Sandbox | ✅ **Stores default to sandbox mode** (no fulfillment) — test-first by default. |
| Webhooks | ✅ `shipment_sent`, `shipment_tracking_event`, `order_canceled`, `order_failed`, `order_commented`; 60s timeout, retries. |
| Rate limits | ✅ 60 calls/min account-level; mockups 100 req/min; 99 items/order; 40MB images. |
| Economics | Tee Gildan 5000: $8.79 NA / €7.85 EU + $4.45 ship ≈ **$13.24** NA. Classic 11oz mug: $4.90 + $6.90 ≈ **$11.80** (EU €6.06 + ~€3.99). |
| Shipping | **Owned production US (Miami, Columbus OH) + EU (Cologne, Poland, Latvia)**; 48h fulfillment emphasis; US 2–5 biz days. |
| GPSR | Moderate; German-law terms; seller bears responsibility; DMCA process. |
| Onboarding / risk | Free account → create store → sandbox by default → self-serve credentials. No aggressive ban reputation found. |
| Verdict | Only provider matching Spreadconnect on completeness (products + mockups + orders + signed webhooks + default sandbox + documented limits) with the best dual-region *owned* production footprint. |

Sources: [docs.merchone.com](https://docs.merchone.com/) · [webhooks](https://docs.merchone.com/webhooks) · [tee](https://merchone.com/apparel/unisex-t-shirt-gildan-5000/) · [mug](https://merchone.com/home-decor-accessories/classic-mug/) · [ToS](https://merchone.com/terms-of-service/)

### 2.3 Shirtigo (POD One GmbH) — Cologne DE — **4.5/5**

| Aspect | Detail |
|---|---|
| Status 2026 | Active; Shirtigo GmbH merged with Boender & Beutel (Shirtee/X-Print) into **POD One GmbH** (~2024). Shirtigo brand + Cockpit API platform continue. |
| API | Cockpit REST API v1.0 (downloadable OpenAPI spec); auth API-Key **or** OAuth2; official Python/JS/PHP clients. Endpoints: `/base-products` (variants, per-variant stock, print areas/processing methods, HS codes, **mockup templates** w/ SVG cutouts, prices), `/orders` (+calculate-price, cancel, invoice, address update), Design-API (file/base64/URL), Product-API (create, `PUT …/product-mockups`), Image-API (**`generate-mockup-images`**, AI media generation, background removal, upscaling), Webhook-API (full CRUD + `/webhooks/test`), **GPSR-API** (`/api/user/gpsr-address`; order fields `gpsr-manufacturer`/`gpsr-representative`). |
| Mockups | ✅ **API-driven** (Image-API generate-mockup-images + catalog mockup templates). Best-in-class for this requirement alongside Printful. |
| Sandbox | ⚠️ Not documented as a dedicated environment. |
| Webhooks | ✅ Order created/updated/shipped, product updated, clarifications (bad address/print file); test endpoint. |
| Rate limits | ⚠️ Not published. |
| Economics | Tee base ~€7–9 (premium/organic ~€13+); mug ~€5–6; ship DE ~€3.95 / EU ~€4–6.50 → **tee DE/EU ≈ €11–15.50 (~$12–17) ✅ within budget**. |
| Shipping | In-house production Cologne + Wuppertal (20k+ prints/day group-wide); 2–5 biz days; fast DE/EU transit, no customs within EU. |
| GPSR | ✅ **Native/API-wired** — Shirtigo GmbH acts as manufacturer/RP; GPSR fields exist in the API itself. The only provider with this. |
| Onboarding / risk | Free Cockpit account, but API access requires a human step (tech-support@shirtigo.de); German-rooted, mature security posture (bug bounty). |
| Verdict | Best all-round EU fit, and the GPSR API is a genuine differentiator for an autonomous EU platform. Dings: no documented sandbox/rate limits, manual API approval, smaller global footprint. |

Sources: [developers](https://cockpit.shirtigo.com/en/developers) · [REST API docs](https://cockpit.shirtigo.com/docs/rest-api/) · [OpenAPI spec](https://cockpit.shirtigo.com/docs/redocusaurus/plugin-redoc-0.yaml) · [pricing](https://cockpit.shirtigo.com/en/pricing) · [POD One](https://www.pod-one.com/en/wir-sind-pod-one)

### 2.4 Printful — Riga LV / Los Angeles — **4/5**

| Aspect | Detail |
|---|---|
| Status 2026 | Operating as a standalone brand under **FYUL** (merged with Printify Nov 2024 — see §6.2). No forced migration as of mid-2026; IPO/deeper integration flagged as future risk. |
| API | `https://api.printful.com` (v1 stable + v2 beta). Auth: bearer token (+`X-PF-Store-Id`), OAuth for public apps. v2: catalog-products, mockup-styles, **mockup-tasks (async)**, order-estimation-tasks; v1: `store/products` (sync — **v1 only**, a real wrinkle), `/orders`, `/shipping/rates`. |
| Mockups | ✅ **Strongest of all providers** — true async mockup-task API with styles (on-model/flat/hanger/lifestyle), placements, techniques, format/width control. ⚠️ Aggressive rate limits for catalog-scale generation. |
| Sandbox | ❌ **None** — test via draft/unconfirmed orders + a webhook simulator in the docs. |
| Webhooks | ✅ Order created/updated/failed/cancelled/hold/refunded, stock (~5 min), `mockup_task_finished`; v2 improved with signing. |
| Rate limits | ✅ ~120 req/min general; **mockups 2 req/min new stores, 10/min after $10+ fulfilled, 20,000 files/day**. |
| Economics | Tee (Bella+Canvas 3001) $11.69 + $4.75 US ≈ **$16.44** (closest to the $18 ceiling); budget Gildan ~$9.25–9.44. Mug $5.95 + $6.49 ≈ **$12.44**. Growth plan $24.99/mo (free after $12K/yr) for up to ~33% off. |
| Shipping | In-house US/MX/LATAM/EU/UK/JP/AU + ~140 partners; EU production Riga + Barcelona; UK-only from Wolverhampton (won't ship UK→EU); DDP for UK only; intra-EU no customs. |
| GPSR | ✅ Free EU Responsible Person provided (Sinden Ventures Ltd, Cyprus). |
| Onboarding / risk | Self-serve, minutes. Moderate-strict IP: order-level holds for copyright checks, reported false positives, slow support resolution — holds need human intervention (operational risk for automation). |
| Verdict | The mockup-API benchmark and most mature docs, but no sandbox, v1/v2 split, highest tee cost, and FYUL concentration risk. |

Sources: [API docs](https://developers.printful.com/docs/) · [v2 beta](https://developers.printful.com/docs/v2-beta/) · [merger](https://www.printful.com/news/merger) · [GPSR](https://help.printful.com/hc/en-us/articles/17146629877788) · [pricing](https://www.printful.com/pricing)

### 2.5 Gelato — Oslo NO — **4/5**

| Aspect | Detail |
|---|---|
| Status 2026 | Active, independent (privately held). 250+ local production partners in 32 countries; ~87% of orders produced same-country-as-delivery. |
| API | `order.gelatoapis.com`, `product.gelatoapis.com`, `shipment.gelatoapis.com`, `ecommerce.gelatoapis.com`. Auth: `X-API-KEY`. v4 orders: `POST /v4/orders` (draft or order), `:quote`, split orders, cancel pre-production; product UIDs encode size/color/material/print area. |
| Mockups | ⚠️ **Template-bound** — mockup generation is coupled to product creation via dashboard-defined templates (`create-from-template`); no standalone "render my design" endpoint; Magic Mockups AI is web/premium-only. Partial fit for autonomous style variation. |
| Sandbox | ❌ None for the main API — test via a separate no-payment-method account (orders auto-cancelled). GelatoConnect (enterprise) has real test/live environments. |
| Webhooks | ✅ Order status events; retry 3×/5s. |
| Rate limits | ✅ docs: up to 100 RPS/key; ⚠️ one third-party source claims ~5,000 calls/day default — conflicting, confirm with Gelato. |
| Economics | Tee ~$9.08–10 (+Gelato+ ~$7.50) + US ship $3.99–5 ≈ **$13.5–14.5**; mug ~$6.26 + ~$5–6 ≈ **$12**. Gelato+ $29.99/mo ($19.99 annual). |
| Shipping | **The strongest EU play** — 87% same-country, 99% same-region; DE 8 hubs, UK 17; 3–6 day delivery in covered markets; **economy shipping is DDP-guaranteed** for EU/UK/NO/US/CA/AU/NZ/SG. |
| GPSR | ✅ Free EU Responsible Person (Gelato Estonia OÜ, Tallinn) + product safety spreadsheet. |
| Onboarding / risk | Fully self-serve; **lightest IP-enforcement reputation** of the big four (no mass-ban history). |
| Verdict | Best EU/local + DDP economics and low ban risk, but mockups are not fully autonomous and there's no real sandbox. |

Sources: [dashboard docs](https://dashboard.gelato.com/docs/) · [local production](https://support.gelato.com/en/articles/8996076-where-do-you-print-locally) · [DDP](https://support.gelato.com/en/articles/8996183) · [GPSR](https://support.gelato.com/en/articles/10272622) · [plans](https://www.gelato.com/subscription-plans)

---

## 3. Tier 2 — Viable with caveats

### 3.1 Gooten (Taylor Corporation / OrderMesh) — **4/5** ⚠️
- **API**: ✅ Full REST (`gooten.com/api-documentation` + Postman); auth `recipeId` + secret `PartnerBillingKey`; endpoints: product variants (prices), `shippingprices`, `orders` (submit/search/update), `producttemplates`, stock. **Webhooks**: ✅ but a single endpoint per account, query-param based. **Sandbox**: ⚠️ `IsInTestMode: true` flag only. **Rate limits**: ⚠️ not documented.
- **Mockups**: ✅ API-driven — *Simple Product Preview* + *Pro Preview* (`previews.gooten.com`). Strongest mockup API of its tier.
- **Economics**: Tee (B+C 3001) ~$8.65–8.84 + $4.95 ≈ **$13.60–13.79**; mug $5.25–5.99 + $5.49 ≈ **$10.74–11.48**. No fees/subscription.
- **Shipping**: Global routing network (US/UK/EU/CA/AU); EU local production via partners.
- **Onboarding/IP**: Low friction; manual review of first ~3–5 orders (IP screening); moderate risk.
- **⚠️ The caveat**: acquired by **Taylor Corporation (Oct 2025)** with a strategic shift toward **OrderMesh**; temporary order delays/OOS reported Oct–Dec 2025. Watch before committing; no true sandbox.
- Sources: [API getting started](https://gooten.com/api-documentation/getting-started/) · [preview API](https://gooten.com/api-documentation/getting-product-preview-image/) · [acquisition](https://www.taylor.com/blog/taylor-corporation-acquires-gooten) · [OrderMesh](https://www.gooten.com/blog/gooten-to-ordermesh/)

### 3.2 Prodigi (ex-Pwinty) — UK — **3/5**
- **API**: ✅ Clean v4 (`api.prodigi.com` + **official sandbox** `api.sandbox.prodigi.com`); `X-API-Key`; `/products/{sku}` (⚠️ no list-all endpoint), `/orders` (idempotencyKey), `/quotes`, actions; granular status object. **Webhooks**: ✅ CloudEvents 1.0 but **retry policy undocumented** ⚠️. **Rate limits**: ⚠️ not published.
- **Mockups**: ❌ **None via API** — web tools only (blank product photography provided; bring your own compositor).
- **Economics**: Tee Gildan 5000 from £6.86 (~$9.11) + ship ≈ **$13.5–15.5**; mug from £3.64 ≈ **$10–12**. Prodigi Pro ~£35–40/mo.
- **Shipping**: Venlo NL (EU), Alton UK, Charlotte NC + 70+ partner labs; no DDP guarantee (customs to end customer).
- **GPSR**: ⚠️ Not officially provided as RP — seller lists self; more homework than peers.
- **Verdict**: Cleanest API + real sandbox + lowest ban reputation, but zero API mockups, apparel is a secondary category, and EU RP is unofficial. Best as the **art/wall-art lane** or sandbox-first development reference.
- Sources: [Print API](https://www.prodigi.com/print-api/) · [docs reference](https://www.prodigi.com/print-api/docs/reference/) · [mockup generator](https://www.prodigi.com/mockup-generator/) · [GPSR](https://www.prodigi.com/gpsr/)

### 3.3 Printify — **3/5** (FYUL sibling of Printful)
- **API**: ✅ `api.printify.com/v1`; PAT (self-serve, 1-yr expiry) or OAuth (app review ~1 wk); 600 req/min global, 100/min catalog, 200 publish/30min; advanced image positioning (scale/x/y/angle); GPSR endpoint.
- **Mockups**: ⚠️ **No standalone endpoint** — auto-generated on product create; mockups are read-only in the API and **selection/control is UI-only** (Mockup Library). Docs explicitly suggest your own generator for high-volume mockups.
- **Sandbox**: ❌ **None at all** — confirmed. Significant friction for test-first development.
- **Webhooks**: ✅ HMAC-signed (`X-Pfy-Signature`); 3 retries then **1h block** on failure.
- **Economics**: Tee Gildan 5000 $8.39 free / $5.92 Premium + $4.50–5 ≈ **$12.5–13.5**; mug $4.93 + $6–7 ≈ **$11–13**. Premium rose to **$39/mo** (Feb 2026).
- **Shipping**: 140+ providers incl. DE/FR/UK/CZ/PL; Printify Choice global routing (⚠️ limited eligibility); quality varies by provider.
- **GPSR**: ✅ Default EU RP provided.
- **IP risk**: ⚠️ **Harshest reputation of the big four** — lifetime bans for repeated IP flags, active new-account detection, opaque notices, false positives. Highest account-termination risk for an autonomous high-volume design feeder.
- Sources: [developers](https://developers.printify.com/) · [pricing 2026](https://mydesigns.io/blog/printify-pricing-changes-2026/) · [IP policy](https://printify.com/intellectual-property-policy/)

### 3.4 CustomCat (MyLocker) — **3/5**
- **API**: ✅ self-documenting `customcat-beta.mylocker.net/api/v1`; `api_key` param; `/catalog`, `/product`, `/design`, `/order` (create/status/cancel), `/shipping`, `/webhook` (order-shipped, partial-shipment, design-rejected). **Sandbox**: ✅ `"sandbox":"1"` param. **Rate limits**: ⚠️ not explicit; orders batch ~2h.
- **Mockups**: ❌ **Not API** — you supply `mockup_url`; placement via `preset_id`; product creation for uploaded designs is app-only.
- **Economics**: Tee Gildan G500 $9.58 Lite / $6.90 Pro + $4.99 ≈ **$14.57 / $11.89**; mug $6.82 / $3.75 + $4.99 ≈ **$11.81 / $8.74**. Pro $30/mo.
- **Shipping**: **US-only production (Detroit)**; no EU local production → wrong for FR/UK/DE defaults.
- **IP risk**: ⚠️ Automated flagging of known copyrighted/trademarked designs → Error Queue/"Banned Designs"; broad at-will termination clause. Risky for autonomous ingestion.
- Sources: [API getting started](https://help.customcat.com/getting-started-with-customcat-api) · [interactive docs](https://customcat-beta.mylocker.net/api/v1/) · [design flags](https://customcat.com/guides/resources/pending-order-queue/) · [ToS](https://customcat.com/knowledge/reference/terms-of-service/)

### 3.5 SwiftPOD — **3/5**
- **API**: ✅ `docs.swiftpod.com`; Bearer; `/v1/catalogs` (SKUs, print prices, stock, print areas, DPI), `/v1/orders` (+bulk), `/v1/webhooks/subscribe` (signed `X-Swiftpod-Signature`). **Sandbox**: ⚠️ `test_order: true` flag. **Rate limit**: ✅ 150 req/10s (aggressive but clear).
- **Mockups**: ❌ **Not API** — pass your own `preview_files`; catalog returns blank images + print-area geometry for external compositing.
- **Economics**: Tees ~$7–11.30 + $4.75 ≈ **$12–16**; ⚠️ direct-API pricing opaque, mug unverified. Also a Printify provider (#39).
- **Shipping**: US + Mexico production only; EU/UK from US/MX (+$3.50 surcharge, 10–30 biz days, customs risk) → fails FR/UK/DE defaults.
- Sources: [docs.swiftpod.com](https://docs.swiftpod.com/) · [facilities](https://www.swiftpod.com/facilities) · [Printify rates](https://printify.com/shipping-rates/swiftpod/)

### 3.6 WHCC (White House Custom Colour) — **3/5** (US art/mug lane)
- **API**: ✅ Order Submit API (consumer_key/secret → ~1h bearer; `/api/catalog`, `/api/OrderImport` + Submit) + Editor API (white-label design editors). **Sandbox**: ✅ `sandbox.apps.whcc.com`. **Webhooks**: ✅ via `/api/callback/create` (Status + Event). **Rate limits**: ⚠️ not published.
- **Mockups**: ⚠️ Editor API provides white-label product-creation experiences; no documented "generate mockup PNG" endpoint.
- **Economics**: Mug $5.50 + drop-shipping fee ~$7.95 ≈ **$13.45** ✅. **No apparel at all** — t-shirts are a core Trendy product → kills it as a primary.
- **Shipping**: US/CA-centric; weak EU.
- Sources: [developer docs](https://www.whcc.com/developer/docs/) · [mugs](https://www.whcc.com/products/coffee-mugs/) · [integrations](https://www.whcc.com/ordering/integrations/)

### 3.7 Apliiq — **3/5**
- **API**: ✅ `api.apliiq.com/v1`; HMAC (`x-apliiq-auth`); `/api/Product` (blanks/styles/variants), `/v1/Artwork`, `/v1/Design` (**API mockups**), `/v1/Order`, signed webhooks. Self-serve keys. **Rate limits**: ⚠️ not published.
- **Economics**: ⚠️ Premium blanks — tee base ~$12–20 → landed likely **> $18**, breaking the guardrail. **No mugs.** US-only production.
- Verdict: genuinely API-first with API mockups, but economics and catalog don't fit. Consider only for a premium/quality differentiator line.
- Sources: [API overview](https://help.apliiq.com/portal/en/kb/articles/apliiq-api-overview) · [create order](https://help.apliiq.com/portal/en/kb/articles/create-order)

### 3.8 Teemill — Isle of Wight UK — **3/5**
- **API**: ✅ `api.teemill.com`; API key + `?project=` param; catalog, orders (create/confirm), custom product endpoint (`/omnis/v3/product/create` → hosted buy URL). **Webhooks**: ❌ **None — polling only**. **Sandbox**: ❌ None (confirming charges real payment). **Rate limits**: ⚠️ unpublished.
- **Economics**: ⚠️ Tee base ~£13.50–15.30 + EU ship £6–7 ≈ **£19.50–22 (~$25–28) → fails the $18 budget**. Mugs ⚠️ limited/unverified.
- **GPSR**: ✅ Strong — Teemill acts as manufacturer with EU RP via **Obelis s.a. (Brussels)**.
- Verdict: great sustainability/GPSR story, wrong economics and polling-only status sync.
- Sources: [API docs](https://teemill.com/api-docs/) · [profit](https://teemill.com/profit/) · [shipping](https://teemill.com/blog/international-shipping-and-fulfilment/)

---

## 4. Tier 3 — Not viable for Trendy

### 4.1 No public API (hard disqualifiers)

| Provider | Why not |
|---|---|
| **AOP+** (London) | ❌ No public API — Shopify/Etsy/CSV only. Premium AOP economics (>$18). **1/5** |
| **Sticker Mule** | ❌ No API (official FAQ; a Canny request has been "in progress" for years). Sticker-centric catalog. **1/5** |
| **Print Aura** | ❌ Public API **removed** (docs 404); only a legacy undocumented endpoint. Unreliable for autonomous operation. **1/5** |
| **Printique** (AdoramaPix) | ❌ No public API — private B2B partnerships only; premium pricing; US-centric. **1/5** |
| **Fracture** | ❌ No API — manual B2B quoting; glass prints $60–150+; US-only. **1/5** |
| **CanvasChamp** | ❌ No API — CSV bulk upload only; no webhooks. Cheap but manual. **1/5** |
| **Woven Monkey** (UK) | ❌ No API; fabric-printing niche, not finished-goods POD. **0/5** |

### 4.2 API exists but fails on geography or economics

| Provider | Why not |
|---|---|
| **Sinalite / Printbest** | ✅ Real sandboxed API (api.sinalite.com / api.sinaliteuppy.com sandbox) but **Canada/US only** — no EU shipping. **2/5** |
| **Bay Photo (Sensaria OnePoint)** | ⚠️ API is partner-gated (not self-serve); photo/wall-art only — no t-shirts or mugs. **2/5** |
| **Contrado (Helix API)** | ✅ Genuine API (100 req/min, webhooks, 2D/3D renders, GPSR RP Dublin) but premium pricing — tee from ~$22, bone-china mug from ~$42 → **fails unit economics by a wide margin**. **2.5/5** |

### 4.3 Marketplaces / platforms — not fulfillment backends

| Platform | Why not |
|---|---|
| **Redbubble** | ❌ No public API of any kind; fulfillment internal ("Redbubble Foundry"). 2025 artist tiers/fees added. |
| **TeePublic** | ❌ Redbubble-owned; no fulfillment API. |
| **Zazzle** | ❌ "Create-a-Product API" is a royalty/linkover API — checkout stays on Zazzle. Not a fulfillment backend. |
| **CafePress** | ❌ No fulfillment API; declining (PlanetArt/Claranova since 2020). |
| **Threadless** | ❌ No open fulfillment API; marketplace model. |
| **Bonfire** | ❌ No general-purpose API; nonprofit integration widgets only. |
| **Fourthwall** | ⚠️ Has a headless Storefront API but **forces its hosted checkout** → conflicts with Trendy's SnipCart checkout. Partial fit only. |

---

## 5. Watchlist & emerging (M2.5+ candidates)

| Provider | Status | Note |
|---|---|---|
| **T-Pop** (France, eco POD) | No API yet — order-management API **on public roadmap ("in progress")** | Best EU-coverage watch item; revisit when API ships. |
| **Tunetoo** (France) | API advertised, **docs not public** ⚠️ | 450–700 items; FR production; needs direct contact to verify. |
| **DropShipPrint.fr** (France) | ✅ Live "Web To Print" API (`/products`, `/products/{id}/prices`, `/orders`, status/tracking) | 100% French production, Colissimo shipping, apparel-focused; GPSR ⚠️ unverified; mugs ⚠️ uncertain. |
| **PrintKK** (China) | ✅ Public REST API docs (api-docs.printkk.com) | Low-cost lane; long transit + EU customs. |
| **JetPrint** (China) | ✅ API keys in dashboard | In-house factory; 650–700+ products. |
| **Merchize** (Vietnam/China) | ✅ REST API + webhooks + bulk artwork | Low cost; EU customs. |
| **Yoycol** (China) | ✅ OpenAPI/Redoc docs | All-over-print specialist. |
| **CJDropshipping** | ✅ Public developer API | POD products/orders; dropshipping-focused. |
| **Artelo** (US) | ✅ Open REST API | Fine-art/giclée niche; no apparel/mugs. |
| **PrintShrimp** (2024–25 entrant) | ✅ REST API for orders/tracking | Posters only. |
| **Papello** (UK) | ✅ Open REST API | Art prints, framed posters, **apparel + mugs**; UK-centric — possible EU-apparel option. |
| **Cloudprinter.com** | ✅ Global print API, 170+ partners, PHP/Node SDKs, webhooks | Enterprise-ish; scalability option. |
| **BaiJi** | ⚠️ **Could not be verified as a POD provider** | Likely a dead lead (name collides with unrelated firms). |

**China lane guidance:** per the PRD's M3 sketch and its "no Alibaba/Amazon dropship import in M1/M2" decision, the China lane is **deferred**. When considered, it trades 30–50% lower base costs against 10–30-day transit, EU customs, and quality variance — a poor fit for fast-moving trend stores.

---

## 6. Cross-cutting analysis

### 6.1 Mockup generation — the autonomy bottleneck

| Capability | Providers |
|---|---|
| **Full API-driven** (async tasks / dedicated endpoints) | **Printful** (async mockup-tasks, styles, placements), **Spreadconnect** (`/previews`, article creation), **Shirtigo** (`generate-mockup-images`, AI tools), **Gooten** (Simple + Pro Preview), **merchOne** (API feature, 100 req/min) |
| **Partial / auto-generated** | **Printify** (auto on product create, no selection control, publish rate-limited), **Gelato** (dashboard-template-bound), **Apliiq** (design flow), **Contrado** (2D/3D images returned), **Teemill** ⚠️ |
| **None via API** (web tools / bring your own compositor) | **Prodigi** (blank assets provided), **CustomCat**, **SwiftPOD**, **WHCC** (Editor API instead), Sinalite, all Tier-3 |

**Implication:** if mockup automation is non-negotiable (it is — see §4.5/§4.6 of the PRD), the shortlist for *primary* is effectively **Printful, Spreadconnect, Shirtigo, Gooten, merchOne**. For the others, Trendy must build its own compositor from blank assets (a real scope addition).

### 6.2 Sandbox / staging

| Capability | Providers |
|---|---|
| **True sandbox/staging** | **Spreadconnect** (dedicated staging + event simulation), **Prodigi** (official), **merchOne** (stores default to sandbox), **Sinalite** (separate URL), **WHCC** (sandbox.apps), **CustomCat** (`sandbox:1` param) |
| **Test-flag only** | Gooten (`IsInTestMode`), SwiftPOD (`test_order`), Pixartprinting (`fakeOrder`) |
| **None** | Printful (drafts + webhook simulator), **Printify (none)**, Gelato (no-payment account), Shirtigo ⚠️, Teemill ⚠️ |

### 6.3 Webhooks & reliability

| Provider | Signature | Retry policy | Notes |
|---|---|---|---|
| Spreadconnect | ✅ HMAC `X-SPRD-SIGNATURE` | At-least-once, 202 ack | Best documented |
| Printify | ✅ `X-Pfy-Signature` | 3 retries → **1h block** | Block on failure is a risk |
| merchOne | events documented | 60s timeout, retries | |
| Gelato | — | 3 retries / 5s | |
| Contrado | — | Max 3, exponential | |
| SwiftPOD | ✅ `X-Swiftpod-Signature` | — | |
| Apliiq | ✅ HMAC-SHA256 | — | |
| Printful (v2) | ✅ (v2) | ⚠️ undocumented | |
| Prodigi | CloudEvents 1.0 | ⚠️ undocumented | Queued callbacks |
| Gooten | — | ⚠️ single endpoint/account | |
| WHCC | — | ⚠️ undocumented | |
| Teemill | ❌ no webhooks | n/a | Polling only |

**Rule for Trendy:** always build idempotent webhook receivers (`snipcart_token`-style keys) + a polling fallback, since several providers don't document retry guarantees.

### 6.4 Rate limits (documented ones)

| Provider | Limit |
|---|---|
| Spreadconnect | 60 req/min per integration |
| merchOne | 60 req/min; mockups 100 req/min |
| Printify | 600 req/min global; 100/min catalog; 200 publish/30min |
| Printful | ~120 req/min; **mockups 2–10/min, 20k files/day** |
| Gelato | up to 100 RPS/key (⚠️ conflicting 5k/day source) |
| Contrado | 100 req/min |
| SwiftPOD | 150 req/10s |
| Not published | Gooten, WHCC, Apliiq, Teemill, Prodigi, CustomCat, Shirtigo ⚠️ |

### 6.5 Unit economics (landed product + shipping, single item, basic tee / 11oz mug)

| Provider | Tee (US) | Mug (US) | Tee (EU) | ≤$18? |
|---|---|---|---|---|
| Spreadconnect | ~$10–11.75 | ~$10.20–14.25 | ~€13–16 | ✅ |
| merchOne | ~$13.25 | ~$11.80 | ~€12–14 | ✅ |
| Shirtigo | — (DE/EU only) | — | ~€11–15.50 | ✅ |
| Printful | ~$16.4 | ~$12.4 | ~$16.5 | ⚠️ tee near ceiling |
| Gelato | ~$13.5–14.5 | ~$12–12.5 | ~€13–15 | ✅ |
| Gooten | ~$13.60 | ~$10.75 | similar | ✅ |
| Prodigi | ~$13.5–15.5 | ~$10–12 | similar | ✅ |
| Printify | ~$12.5–13.5 | ~$11–13 | similar | ✅ |
| CustomCat | ~$14.60 / $11.90 Pro | ~$11.80 / $8.74 | n/a (US only) | ✅ |
| SwiftPOD | ~$12–16 | ⚠️ | n/a (US/MX) | ✅/⚠️ |
| WHCC | — no tees | ~$13.45 | n/a | mug ✅ |
| Apliiq | ⚠️ >$18 | — no mugs | n/a | ❌ |
| Teemill | ~$25+ (EU) | ⚠️ | ~$25–28 | ❌ |
| Contrado | from ~$22 | from ~$42 | premium | ❌ |

**Margin check at $29.99 retail:** all ✅ providers clear the ≥35% net-margin floor before payment processing (gross margins ~45–63%). Printful's premium tees (~$16.5) are the least comfortable.

### 6.6 EU & GPSR

| Provider | EU production | GPSR / Responsible Person |
|---|---|---|
| Shirtigo | ✅ DE (Cologne/Wuppertal) | ✅ **API-wired** (Shirtigo GmbH as manufacturer/RP) |
| Spreadconnect | ✅ DE/CZ/PL | ⚠️ Manual (manufacturer details provided; not API-wired) |
| merchOne | ✅ DE/PL/LV | Moderate (seller responsible) |
| Printful | ✅ LV/ES (+UK) | ✅ Free RP (Sinden Ventures, Cyprus); DDP UK-only |
| Gelato | ✅ 32 countries, 87% same-country | ✅ Free RP (Gelato Estonia OÜ); DDP EU/UK/US/CA/AU/NZ/SG |
| Printify | ✅ via 140+ providers | ✅ Default RP (affiliate) |
| Prodigi | ✅ NL/UK | ⚠️ RP unofficial — seller lists self |
| Teemill | ✅ UK + EU partners | ✅ Obelis s.a. (Brussels) |
| Contrado | ✅ UK | ✅ Free RP (Dublin) |

**Implication:** for an autonomous EU operator, prefer API-wired (Shirtigo) or free-RP (Printful/Gelato) providers, and keep a `gpsr_manufacturer` / `gpsr_representative` field pair in the `products` schema (the seller is always the legal manufacturer regardless of provider).

### 6.7 IP / account-termination risk (reputation)

| Provider | Risk profile |
|---|---|
| **Printify** | ⚠️ **Highest** — lifetime bans for repeated IP flags, new-account detection, opaque notices, false positives |
| **CustomCat** | ⚠️ High for autonomous ingestion — automated flagger → "Banned Designs", at-will termination |
| **Printful** | Moderate-strict — order-level holds (need human unblock), false positives reported |
| **Gooten** | Moderate — manual review of first ~3–5 orders |
| **merchOne** | Moderate — German-law terms, seller responsibility |
| **Spreadconnect** | Standard — strict content policy, low termination reputation |
| **Gelato** | **Lightest** — no mass-ban history |
| **Prodigi** | **Lowest ban history** |
| **Shirtigo** | Standard |

**Implication:** Trendy's risk-flag model (PRD §4.2/§7 — `copyrighted` flag is informational, no block) is incompatible with the two providers that aggressively auto-flag at scale (Printify, CustomCat). Either make the copyright flag a hard gate for those providers, or keep high-risk designs off them. **Printful's order-holds are the operational risk** — they stall automation until a human unblocks.

---

## 7. Recommended provider strategy for Trendy

1. **Abstraction first (no vendor lock-in):** the `packages/ecommerce/printful` module becomes a **provider-agnostic fulfillment interface** (catalog lookup · mockup task · create product · create order · status webhook receiver · GPSR fields) with pluggable implementations. This is a prerequisite, not a nice-to-have — several 2026 providers (Gooten→OrderMesh, Printful/Printify→FYUL) are in flux.
2. **Primary recommendation:**
   - **Spreadconnect** as the default (EU-first, staging sandbox, API mockups, webhooks, cheapest tee economics, US+EU production).
   - **merchOne** as the second leg (owned US+EU production, default sandbox, full API).
   - **Shirtigo** where GPSR-native flows matter (DE/EU).
3. **Capability lanes:**
   - **Mockup-heavy automation**: Printful (best mockup API) — but budget for the 2–10 req/min mockup throttle and no sandbox.
   - **EU DDP + margin**: Gelato (independent of FYUL — the cleanest third leg for redundancy).
   - **Art/home-decor line (M2.5+)**: Prodigi (official sandbox, global labs) or WHCC (US mugs).
4. **Redundancy model:** FYUL (Printful+Printify) is *one* risk cluster. Independent legs: **Gelato** (independent), **merchOne/Spreadconnect/Shirtigo** (independent EU), **Prodigi** (independent UK). Never run on FYUL alone.
5. **M2.0 validation change:** the PRD's "unit economics validated with real Printful quotes" becomes **multi-provider quote validation** — same SKU quoted on 2–3 providers; let the ≤$18 guardrail pick the provider per store/region. Add a **catalog-price drift check** (Printful, Printify, Gelato all change base prices regularly; the margin floor silently breaks otherwise).
6. **Sandbox rule:** any provider integrated into the autonomous pipeline must be developed against its staging/sandbox first. This rules out Printify (none) as a solo primary and favors Spreadconnect/merchOne/Prodigi.
7. **GPSR:** carry `gpsr_manufacturer`/`gpsr_representative` on every product regardless of provider; prefer API-wired (Shirtigo) where possible.

---

## 8. Open items to verify (before integration)

- ⚠️ Shirtigo: dedicated sandbox existence; rate limits.
- ⚠️ Gooten: OrderMesh migration timeline; API rate limits; post-acquisition stability.
- ⚠️ Gelato: conflicting rate-limit claims (100 RPS vs ~5,000/day); mockup template autonomy limits.
- ⚠️ Printify: whether mockup selection control has shipped (currently UI-only); "custom API integration" Enterprise gating.
- ⚠️ Prodigi: webhook retry policy; rate limits; GPSR RP standing.
- ⚠️ SwiftPOD: direct-API (non-Printify) pricing; mug costs.
- ⚠️ Teemill: mug catalog; API access gating level; mockup capability.
- ⚠️ Tunetoo, DropShipPrint.fr (GPSR/mugs), Papello: docs depth before adding to shortlist.
- ⚠️ All base prices: snapshots as of 2026-08; confirm via each provider's quote API at M2.0 and add drift monitoring.

---

## 9. Consolidated sources

**Big four:** [Printful docs](https://developers.printful.com/docs/) · [Printful v2 beta](https://developers.printful.com/docs/v2-beta/) · [FYUL merger](https://www.printful.com/news/merger) · [Printify developers](https://developers.printify.com/) · [Printify pricing 2026](https://mydesigns.io/blog/printify-pricing-changes-2026/) · [Gelato docs](https://dashboard.gelato.com/docs/) · [Gelato local production](https://support.gelato.com/en/articles/8996076-where-do-you-print-locally) · [Prodigi Print API](https://www.prodigi.com/print-api/)

**US/volume:** [Spreadconnect API](https://api.spreadconnect.app/docs/) · [SPOD review 2026](https://merchtitans.com/blog/spod-print-on-demand-review-2026) · [merchOne docs](https://docs.merchone.com/) · [Gooten API](https://gooten.com/api-documentation/getting-started/) · [Taylor acquires Gooten](https://www.taylor.com/blog/taylor-corporation-acquires-gooten) · [CustomCat API](https://help.customcat.com/getting-started-with-customcat-api) · [SwiftPOD docs](https://docs.swiftpod.com/) · [AOP+](https://aop.plus/) · [Sticker Mule API FAQ](https://www.stickermule.com/support/faq/ordering/do-you-offer-an-api-for-placing-orders) · [Print Aura (404 API)](https://printaura.com/api/)

**EU/UK:** [Shirtigo developers](https://cockpit.shirtigo.com/en/developers) · [Shirtigo REST docs](https://cockpit.shirtigo.com/docs/rest-api/) · [POD One](https://www.pod-one.com/en/wir-sind-pod-one) · [Spreadconnect staging FAQ](https://faq.spreadconnect.app/hc/en-us/articles/10416399512732) · [Teemill API](https://teemill.com/api-docs/) · [Contrado Helix](https://api.contrado.app/helix/docs) · [SinaLite API](https://api.sinalite.com/) · [DropShipPrint.fr docs](https://dropshipprint.fr/en/documentation/open) · [T-Pop roadmap](https://help.tpop.com/roadmap)

**Art/premium/others:** [WHCC developer](https://www.whcc.com/developer/) · [Sensaria OnePoint](https://www.sensaria.com/integration/onepoint/) · [Printique](https://www.printique.com/) · [Fracture](https://fractureme.com/) · [CanvasChamp](https://www.canvaschamp.com/) · [Printbest](https://printbest.com/) · [Apliiq API](https://help.apliiq.com/portal/en/kb/articles/apliiq-api-overview) · [PrintKK API](https://api-docs.printkk.com/) · [JetPrint](https://help.jetprintapp.com/) · [Merchize](https://merchize.com/api-integration/) · [CJDropshipping](https://developers.cjdropshipping.com/) · [Cloudprinter](https://www.cloudprinter.com/) · [Redbubble tiers](https://blog.redbubble.com/2025/08/artist-account-tiers-and-fees/) · [Zazzle developers](https://www.zazzle.com/sell/developers) · [Fourthwall storefront](https://docs.fourthwall.com/storefront/overview)

**GPSR:** [Printful GPSR](https://help.printful.com/hc/en-us/articles/17146629877788) · [Gelato GPSR](https://support.gelato.com/en/articles/10272622-general-product-safety-regulation-gpsr-in-the-eu) · [Prodigi GPSR](https://www.prodigi.com/gpsr/)
