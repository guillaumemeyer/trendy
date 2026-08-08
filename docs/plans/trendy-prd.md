# Trendy — Product Requirements Document & Technical Specification

> **Version**: 1.0 · **Status**: Draft for review · **Date**: 2026-08-08
> **Derived from**: the approved implementation plan (`docs/plans/trendy-implementation-plan.md` — kept as the short "approved draft"; this PRD is the detailed spec and stays in sync with it).
> **Document type**: Full PRD with detailed technical implementation — field-level schemas, API contracts, service definitions, cron jobs, integration payloads, acceptance criteria.

---

## 0. How to read this document

- The product is organized **by capability domain** (§4). Each capability carries a milestone tag **M1** (detection→approval pipeline), **M2** (store generation: Strategy approval → Build → Store review → operate), or **M3** (scale, sketch).
- Every capability ends with **Acceptance criteria** (numbered, testable).
- §2–§3 and §5–§6 are the shared technical foundation (architecture, data model, applications, integrations) that all capabilities build on.
- Terms in **bold** are defined in the glossary (§10.3).

---

## 1. Product overview

### 1.1 Summary

**Trendy** is an **autonomous print-on-demand (POD) eCommerce platform** that detects emerging trends and automatically creates, launches, and optimizes stores and products. POD = print-on-demand: every product is manufactured and shipped by a fulfillment partner (**Printful**) only after a customer orders it — no inventory, no upfront production; Trendy designs the products, the partner handles printing and shipping.

The platform detects trends (Google News RSS, Google Trends via SerpApi, **X API v2 trends**, and a curated seasonal events calendar), scores and analyzes them, and — through two human approval gates — designs a branded store, builds it, and runs it: product design, website, blog, SEO/AEO/GEO optimization, analytics, and a working checkout → fulfillment order pipeline. **Moat = speed**: Trendy operates at a rate no human team can match, and the whole system is designed to be operated by a single super-user.

### 1.2 Problem & opportunity

- Manual trend-driven eCommerce is slow: research → design → build → market takes weeks per store. Trendy compresses it to approvals.
- POD removes inventory risk; the platform's edge is **speed of trend capture** and **unit economics discipline**.
- **Unit-economics guardrails** (validated with real Printful quotes at M2.0):
  - Price ≥ **$29.99** · product + shipping ≤ **$18** · net margin ≥ **~35%** after Stripe fees (~2.9% + 30¢) · break-even ≈ **3 units/store** · build cost ~$15–35/store (tracked in `agent_runs`/`spend_entries`).
  - Portfolio rule: winners fund losers.

### 1.3 Goals

1. Detect emerging trends daily from multiple sources (free-first, X v2 optional-paid).
2. Score/analyze trends (potential, sensitivity, competition, lifecycle/velocity) with **per-category risk scores + one global risk score** — informational, **no block/override**.
3. Generate a complete store per approved trend: brand (3 variants), creative assets, products, site, **6 blog drafts** — all preview-only at **Strategy approval**.
4. Build the store autonomously after Strategy approval; **Store review** is the final gate before live (Printful sync, routing, checkout).
5. Operate live stores: blog 3 posts/week, weekly SEO/AEO/GEO review, GA4 analytics, and an **outcome loop** that recalibrates scoring from real KPIs.
6. **Success metric: ~10 live stores with ≥1 profitable store** (unit economics validated) by end of M2.

### 1.4 Non-goals & explicitly excluded (v1)

- **No services proxy** — Hermes talks to research APIs directly with real credentials (isolated container; no external user has access to it).
- **No Plausible / ClickHouse** — analytics are **Google Analytics 4 (GA4)**.
- **No LiteLLM** — Hermes' pinned version routes OpenAI-compatible models directly to `api.x.ai` (SpaceXAI `grok-4.5`).
- **No separate scheduler/worker service** — Hermes owns scheduling via its gateway cron (`/api/jobs`).
- **No** Etsy/Amazon channels, Upwork hiring, dropship import (Alibaba/Amazon) — M3+ only.
- **No** social channels in M1/M2 — **Pinterest** is planned but deferred to M3.
- **No** per-store domains or per-store containers — stores at `/<slug>` on the root domain; the only subdomain is the back-office (`backoffice.<domain>`).
- **No** Next.js / client-side framework — all apps are `bun serve` + templating (eta) + Tailwind + daisyUI + Alpine.js.
- **No** Meilisearch — site search is **minisearch** (in-process npm, no search service/container).
- **No** ad spend automation in M1/M2 — promotions are **suggestions only until approved**; ad tracking is manual (`spend_entries`).
- **No** blocking/overriding trends by risk — flags are informational.

### 1.5 Users & personas

| Persona | Description | Interaction |
|---|---|---|
| **Operator (super-user)** | The single back-office user (the founder). | Trends review & approval, Strategy approval (select brand variant + chat refine), Store review, promotion approval, settings. |
| **Store customer** | End buyer of a POD product. | Browsing storefronts, search, cart + checkout (Stripe), email messages. |
| **Hermes agent** | The autonomous worker. | Runs all generation/analysis stages; owns scheduling; direct access to research APIs. |

Auth: back-office login via PocketBase user/password, **restricted to super-users**.

### 1.6 Milestone map (capability → milestone)

| Capability (§4) | M1 | M2 | M3 |
|---|---|---|---|
| 4.1 Trend detection | ✅ | ✅ (daily) | — |
| 4.2 Trend scoring | ✅ | ✅ | — |
| 4.3 Marketing analysis | ✅ | ✅ | — |
| 4.4 Trends review & approval | ✅ | ✅ | — |
| 4.5 Strategy approval | stub | ✅ | — |
| 4.6 Build | — | ✅ | — |
| 4.7 Store review & go-live | — | ✅ | — |
| 4.8 Order pipeline | stub | ✅ | — |
| 4.9 Promotion & social | — | — | ✅ (Pinterest first) |
| 4.10 Operate & optimize | — | ✅ | — |
| 4.10.1 Trend reassessment | — | ✅ (weekly) | — |
| 4.11 Scale | — | — | sketch |

---

## 2. System architecture

### 2.1 Container diagram

```text
+--------------------------------------------------------------------+
|                     Docker Compose (single VPS)                     |
|                                                                    |
|  +---------------------+     +---------------------+               |
|  | Hermes agent        |     | PocketBase          |               |
|  | gateway :8643       |     | :8080               |               |
|  +---------------------+     +---------------------+               |
|                                                                    |
|  +---------------------+     +---------------------+               |
|  | cloudflared tunnel  |     | apps/backoffice     |               |
|  |                     |     | bun serve :3002     |               |
|  +---------------------+     +---------------------+               |
|                                                                    |
|  +---------------------+     +---------------------+               |
|  | apps/storefront     |     | minisearch          |               |
|  | bun serve :3001     |     | (in-process, npm)   |               |
|  +---------------------+     +---------------------+               |
+--------------------------------------------------------------------+

Edges (all nodes above live inside the compose box):

  cloudflared       --> apps/backoffice   via "backoffice.<domain>" subdomain route
  cloudflared       --> apps/storefront   via "/<slug>" path route
  apps/backoffice   --> PocketBase
  apps/storefront   --> PocketBase
  apps/storefront   --> GA4 (Google)           gtag.js (single property; store = custom dimension)
  apps/storefront   --> Stripe                 Checkout Session + cart UI
  Stripe            --> apps/storefront        webhook /webhooks/stripe
  Hermes agent      --> PocketBase
  Hermes agent      --> api.x.ai (SpaceXAI)    grok-4.5
  Hermes agent      --> SerpApi/Google Trends  direct creds
  Hermes agent      --> X API v2               direct creds (v2)
  Hermes agent      --> GCP (GA4 + Search Console APIs)   service account
  PocketBase        --> Printful               create-order + status sync
  Hermes agent      --> Unsplash               illustrations

  minisearch is not a container — it runs in-process (npm) inside
  apps/storefront (site search), so it has no edge here.
```

### 2.2 Repo layout (bun workspaces)

```
trendy/
├─ package.json  ·  bunfig.toml            # bun workspaces (bun.lock)
├─ docker-compose.yml                      # hermes · pocketbase · cloudflared (GA4/GCP are external)
├─ .env.example                            # XAI_API_KEY, SERPAPI_API_KEY?, X_API_KEY?, HERMES_API_KEY, POCKETBASE_URL,
│                                          # TRENDY_DOMAIN_NAME,
│                                          # PB_ADMIN_*, PB_ENCRYPTION_KEY, CLOUDFLARE_*, GA4_*, GCP_*, STRIPE_*
├─ Makefile                                # up / down / dev / test / lint / migrate / sync-plan
├─ external-events.json                    # seasonal curated events (seed source for PocketBase)
├─ docs/plans/trendy-implementation-plan.md  # approved short plan (mirror, kept in sync)
├─ docs/plans/trendy-prd.md                  # this PRD (mirror, kept in sync)
├─ apps/
│  ├─ backoffice/                          # bun serve + eta + Tailwind + daisyUI + Alpine.js (back-office)
│  │                                      #   → served at https://backoffice.<TRENDY_DOMAIN_NAME> (super-user auth)
│  └─ storefront/                          # bun serve + templating (e.g. eta) + Tailwind + daisyUI + Alpine.js
│                                         #   tenant by path /<slug> (M2)
├─ packages/                               # many imported/adapted from ../memo (see §10.2)
│  ├─ hermes-client/                       # POST/GET /v1/runs + /v1/chat/completions (from memo hermes-client)
│  ├─ pocketbase/                          # PocketBase SDK wrapper + typed collections (from memo pocketbase-client)
│  ├─ logging/  ·  configuration/  ·  constants/   # from memo logging/configuration/constants
│  ├─ serpapi/                             # zero-dep SerpApi client (from memo serpapi-client; cache → PocketBase/in-memory)
│  ├─ cloudflare/                          # tunnels + DNS client (from memo cloudflare-client + control-plane scripts)
│  ├─ dataforseo/                          # SEO data client (from memo dataforseo-client; M2)
│  ├─ email/                               # SMTP transactional email (from memo email; M2)
│  ├─ creative/  ·  creative-fixtures/     # creative evaluation scorer + fixtures (from memo; M2)
│  ├─ analytics/                           # GA4 client + events (adapted from memo google-analytics skill/scripts)
│  ├─ search/                              # minisearch (npm) in-process search + per-store index build
│  ├─ pod/                                 # print-on-demand, provider-agnostic: catalog · products · orders · mockups · sync + providers/printful (only adapter, M2); checkout · cart-ui
│  ├─ trend-sources/                       # google-news-rss · serpapi-trends · x-trends · external-events (reads PB)
│  ├─ shared/                              # zod schemas, enums, scoring engine, status machines
│  └─ config/                              # env loading + settings access
├─ docker/
│  ├─ hermes/                              # Dockerfile + SOUL.md + config.yaml + gateway-rules/
│  └─ pocketbase/                          # Dockerfile + pb_migrations/ (incl. external_events seed) + pb_hooks/
└─ skills/                                 # Trendy Hermes agent skills (curated from ../memo/skills — §10.1)
   ├─ runtime/  ·  trendy/  ·  marketing/  ·  google/  ·  brand/  ·  content/  ·  seo/  ·  email/
   ├─ creative/  ·  images/  ·  medias/  ·  customers/  ·  competition/  ·  design/  ·  website/
   ├─ social/  ·  files/  ·  notifications/  ·  scheduling/  ·  shared/
```

### 2.3 Docker Compose services

| Service | Image/build | Ports | Volumes | Env (key ones) | Healthcheck |
|---|---|---|---|---|---|
| `pocketbase` | Alpine + `pocketbase` binary (pin `0.39.x`); `docker/pocketbase/` | `8080` | `pb_data`, mounts `pb_migrations/` + `pb_hooks/` | `PB_ENCRYPTION_KEY` | HTTP `/_/` or TCP |
| `hermes` | `python:3.11-slim`; install `hermes-agent` (pin version tag, e.g. `v0.19.x`); sqlite ≥ 3.53 build step; `docker/hermes/` | `8643` | `$HERMES_HOME` (`/home/hermes/.hermes`), mounts `SOUL.md`, `config.yaml`, `skills/`, `gateway-rules/` | `XAI_API_KEY`, `HERMES_API_KEY`, `POCKETBASE_URL`, `PB_SERVICE_TOKEN`, `SERPAPI_API_KEY`, `X_API_KEY`, `DATAFORSEO_*` (M2), GA4/GCP service account (M2) | `GET /health` + `state.db` integrity |
| `cloudflared` | cloudflared tunnel (M2-ready) | — | tunnel token | `CLOUDFLARE_*` | process |

Notes:
- **GA4/GCP are external** — no analytics containers in compose.
- Back-office + storefront run via `bun` in dev (`make dev`); containerized at deploy time.
- `pocketbase migrate` runs on release; migrations are JS (`pb_migrations/*.js`) and include the **`external_events` seed** (data embedded from `./external-events.json`).

### 2.4 Environment variables

| Variable | Required | Scope | Notes |
|---|---|---|---|
| `TRENDY_DOMAIN_NAME` | ✅ | all | Single root domain; seeded into `settings.domains`. Stores at `/<slug>`; back-office at `backoffice.<domain>` subdomain. |
| `XAI_API_KEY` | ✅ | hermes | `grok-4.5` via `api.x.ai` (config.yaml). |
| `HERMES_API_KEY` | ✅ | backoffice/storefront → hermes | Bearer for `:8643`. |
| `POCKETBASE_URL` + `PB_SERVICE_TOKEN` | ✅ | hermes, apps | Scoped service token (not admin). |
| `PB_ADMIN_*` | ✅ | pocketbase | Initial admin bootstrap. |
| `PB_ENCRYPTION_KEY` | ✅ | pocketbase | Encryption at rest. |
| `SERPAPI_API_KEY` | optional | hermes | Graceful skip without key. |
| `X_API_KEY` | optional | hermes | X API v2 bearer (rotated — see §6.9). |
| `DATAFORSEO_*` | M2 | hermes | SEO data. |
| `GA4_*`, GCP service account | M2 | hermes, storefront, backoffice | GA4 property management + Search Console API. |
| `CLOUDFLARE_*` | M2 | backoffice/storefront scripts | Zone + tunnel token, scoped. |
| `STRIPE_*` | M2 | storefront | Checkout keys + webhook signing secret (server-side). |

### 2.5 Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Language/runtime | TypeScript strict, **bun** (bun test, bun run) | bun workspaces, `bun.lock` |
| Back-office app | `bun serve` + eta + **Tailwind + daisyUI** + **Alpine.js** (no Next.js) | `apps/backoffice` → `https://backoffice.<TRENDY_DOMAIN_NAME>` (super-user auth) — same stack as storefront |
| Storefront | **`bun serve`** + templating (e.g. eta) + **Tailwind + daisyUI** + **Alpine.js** | one app serves all stores; tenant from URL path (`/<slug>`) |
| Backend/DB | **PocketBase** (Docker, 0.39.x) | collections, auth, files, admin UI |
| Agent runtime | **Hermes agent** (Docker, pinned) | `SOUL.md`, `config.yaml`, skills, gateway :8643; **owns its cron** (`/api/jobs`) — no separate scheduler/worker |
| LLM | SpaceXAI `grok-4.5` via Hermes config | `XAI_API_KEY`; no LiteLLM |
| Analytics | **Google Analytics 4 (GA4)** | single property for all stores; each store tracked as a custom dimension; gtag.js; custom events |
| AEO/GEO | **Google Cloud Console + Search Console** | GCP project; Search Console + GA4 APIs for the SEO/AEO/GEO pass |
| Delivery | **Cloudflare tunnel** (`cloudflared`) + DNS | root domain for stores (`/<slug>` path routes); back-office at `backoffice.<domain>` subdomain; no per-store domains |
| Site search | **minisearch** (npm, in-process) | per-store indices (products, collections, blog) built from PocketBase data |
| Social (M3) | memo `social/*` + `social-publish` | **deferred to M3** — Pinterest first (1/day, suggestions until approved) |
| Sources | SerpApi Google Trends (vendored `gtrends.js`), Google News RSS (`rss-parser`), **X API v2 trends**, `external_events` (PB) | |
| Validation | zod (shared across agent skills, API, UI) | |
| Logging | pino (memo `logging` package) | structured, JSON |
| Tests | bun test (+ mocked Hermes client) | CI: typecheck + test + lint |
| CI | GitHub Actions | |
| Dev env | Docker Compose (hermes, pocketbase, cloudflared); `make dev` | |
| Deploy (later) | Docker images → single VPS (Caddy/Traefik + systemd or compose) | |

### 2.6 Delivery topology

- One root domain, always from `TRENDY_DOMAIN_NAME`.
- Back-office: `https://backoffice.<TRENDY_DOMAIN_NAME>` → `apps/backoffice` (super-user auth).
- Stores: `https://<TRENDY_DOMAIN_NAME>/<slug>` → storefront (first path segment resolves the store via PocketBase).
- Cloudflare tunnel ingress: subdomain route `backoffice.<domain>` → back-office; **path routes** `/<slug>` → storefront; reserved storefront paths: `/api`, `/admin`, `/_/`.
- No per-store domains, no per-store containers (site search runs in-process via minisearch — no search service).

### 2.7 Process overview

```text
  DETECT (News RSS, SerpApi Trends, X v2, external-events)
     |
     v
  REPORT (trendy-detection)
     |
     v
  SCORE (trendy-scoring)
     |
     v
  ANALYZE (trendy-marketing-analysis)
     |
     v
  TRENDS REVIEW (dashboard)
     |-- Dismiss --> [dismissed]
     |-- Approve -->
     v
  STRATEGY APPROVAL (brands, creatives, products, site, 6 blog drafts)
     |   ^
     |   |-- select variant + chat refine (loop)
     |-- APPROVE STRATEGY -->
     v
  BUILD (site, HD assets, blog, SEO/AEO/GEO)
     |   ^
     |   |-- revise via chat (loop)
     |-- APPROVE LIVE -->
     v
  LIVE (Printful sync, route, checkout)
     |
     v
  OPERATE & OPTIMIZE (daily detection; blog 3x/week; weekly SEO review; outcome loop)
     |
     +-- outcome loop: recalibrate SCORE (back to SCORE)
```

---

## 3. Data model (PocketBase)

All collections defined as JS migrations in `docker/pocketbase/pb_migrations/*.js`. Types: `text`, `number`, `bool`, `select`, `json`, `date`, `file`, `relation`, `autodate`.

### 3.1 ER diagram

```text
Relationships (crow's foot notation):
  ||--o{   one-to-zero-or-more      }o--||   zero-or-more-to-one
  ||--o|   one-to-zero-or-one

  EXTERNAL_EVENTS ||--o{ EVENT_TYPES : "type ->"
  SIGNALS }o--|| TRENDS : "trend (opt)"
  TRENDS ||--o| STORES : "spawns"
  STORES ||--o{ PRODUCTS : "has"
  STORES ||--o{ BLOG_POSTS : "has"
  STORES ||--o{ CAMPAIGNS : "has"
  STORES ||--o{ ORDERS : "receives"
  STORES ||--o{ REFRESH_PROPOSALS : "receives"
  CUSTOMERS ||--o{ ORDERS : "places"
  PRODUCTS ||--o{ ORDERS : "referenced in items"
  AGENT_RUNS }o--|| TRENDS : "trend?"
  AGENT_RUNS }o--|| STORES : "store?"

  EXTERNAL_EVENTS {
    text title
    date start_date
    date end_date
    select tier
  }
  TRENDS {
    text title
    text slug
    select status
    json report
    number score_velocity
    number score_sensitivity
    number score_competition
    number score_sustainability
    number total_score
    json evaluation
    json analysis
    number risk_copyright
    number risk_political
    number risk_adult
    number risk_health
    number risk_sensitivity
    number risk_score
    json risk_evaluation
    json risk_factors
  }
  STORES {
    text name
    text slug
    select status
    json branding
    json selection
    json refinements
    json analytics
  }
  ORDERS {
    text stripe_checkout_session_id
    json items
    json amounts
    select status
  }
  REFRESH_PROPOSALS {
    text period
    json trend_evolution
    json suggestions
    select status
    date applied_at
  }
```

### 3.2 Collection field specs

#### auth (system) — `dashboard_user`
PocketBase built-in `users` collection, extended:
| Field | Type | Rules |
|---|---|---|
| `email`, `password` | text | login |
| `role` | select (`super_user`) | only super-users can access the dashboard |

#### `external_events` (seeded via migration)
Seeded from `./external-events.json` (collection export). Refreshed by the `external-events-manager` skill.
| Field | Type | Notes |
|---|---|---|
| `title` | text | required |
| `description` | text | |
| `start_date` / `end_date` | date | |
| `primary_angle` | text | |
| `target_audience` | text | |
| `channels` | json | |
| `key_hooks` | json | |
| `risks` | json | |
| `type` | relation → `event_types` | seeded relation target |
| `tags` | json | |
| `tier` | select (`Tier 1/2/3`) | |

#### `event_types`
| Field | Type | Notes |
|---|---|---|
| `name` | text, unique | e.g. holiday, cultural, sports, TV/film |

#### `signals`
| Field | Type | Notes |
|---|---|---|
| `source` | select (`google_news` \| `serpapi_trends` \| `x_trends` \| `external_events`) | |
| `source_ref` | text, unique | dedup key |
| `title` | text | |
| `url` | text | |
| `volume` | number (opt) | |
| `geo` | text (opt) | |
| `detected_at` | date | |
| `trend` | relation → `trends` (opt) | assigned after clustering |

#### `trends`
| Field | Type | Notes |
|---|---|---|
| `title` | text | |
| `slug` | text, unique | |
| `category` | text | |
| `tags` | json | |
| `source` | select (`detected` \| `manual`) | manual entry analyzed like a detected one |
| `geography` | select (`WW` \| `local`) | |
| `geography_detail` | text | |
| `demographics` | json | |
| `status` | select (`identified` \| `reported` \| `scored` \| `analyzed` \| `ready` \| `approved` \| `dismissed`) | |
| `identification_date` | date | |
| `report` | json | signal/issue/interpretability + rationale, sustainability, vibe, **flags `{copyright, political, adult, health, sensitivity}`** |
| `score_velocity` | number 0–10 | dimension score — stored separately |
| `score_sensitivity` | number 0–10 | dimension score — stored separately |
| `score_competition` | number 0–10 | dimension score — stored separately |
| `score_sustainability` | number 0–10 | dimension score — stored separately |
| `total_score` | number 0–10 | **global score** = weighted sum of the dimension scores (weights from `settings.scoring.weights`) |
| `evaluation` | json | per-dimension rationale `{velocity, sensitivity, competition, sustainability}`, potential (`challenge`\|`standard`\|`hi_po`), lifecycle (`ascending`\|`peaking`\|`declining`), rationale — merged from former `trend_evaluations` |
| `analysis` | json | geo_targets, channel_targets, personas, avg_income, market `{tam, sam, som, method, sources[]}`, gtm_recommendations — merged from former `marketing_analyses` |
| `risk_copyright` / `risk_political` / `risk_adult` / `risk_health` / `risk_sensitivity` | number 0–10 | **per-category risk scores — stored separately** |
| `risk_score` | number 0–10 | **global risk score** = max of the category scores |
| `risk_evaluation` | json | per-category rationale `{copyright, political, adult, health, sensitivity}` + flag |
| `risk_factors` | json | list of factors + rationale |
| `dismissed_at` / `approved_at` | date (opt) | |
| timestamps | autodate | |

#### `stores`
| Field | Type | Notes |
|---|---|---|
| `trend` | relation → `trends` | |
| `name` | text | |
| `slug` | text, unique | → path `/<slug>` |
| `status` | select (`strategy_review` \| `building` \| `store_review` \| `live` \| `paused` \| `archived`) | advances only on Strategy approval / Store review approval |
| `branding` | json | **variants[3]** — each `{name, slug, logo, colors, DESIGN.md}` + `selected_variant` |
| `selection` | json | `{brand_variant, asset_ids, product_ids, blog_ids, site_review}` |
| `refinements` | json | `[{stage, chat_feedback, at}]` (replaces former `revisions`) |
| `tone` | select (`conservative` \| `catchy` \| `aggressive`) | |
| `urls` | json | `{slug_path: "/<slug>", domain (from TRENDY_DOMAIN_NAME), tunnel_route_id}` |
| `analytics` | json | `{store_dimension: "<slug>", events: [product_view, add_to_cart, checkout_started, purchase, newsletter_subscribe, blog_view, promo_click, search_used]}` (replaces former `plausible`) |
| `search` | json | `{minisearch_index}` |
| `checkout` | json | `{stripe_keys, webhook_secret, cart_ui}` |
| `printful` | json | `{synced_at, product_ids}` — **populated only after Store review approval** |
| timestamps | autodate | |

#### `products`
| Field | Type | Notes |
|---|---|---|
| `store` | relation → `stores` | |
| `name` | text | |
| `type` | select (`tshirt` \| `mug` \| `other`) | |
| `printful` | json | product/variant ids, sync ids — **populated at Store review approval** |
| `pricing` | json | `{base, compare_at, discount_pct}` (min $29.99, ≥35% margin floor) |
| `mockups` | file(s) | **low-res preview first → finalized at live** |
| `pdp` | json | `{title, description, copy}` |
| `status` | select | |

#### `blog_posts`
| Field | Type | Notes |
|---|---|---|
| `store` | relation → `stores` | |
| `title` | text | |
| `slug` | text | |
| `content` | text (markdown) | rendered via `files/md-to-html` |
| `illustration` | file/url | Unsplash source |
| `status` | select (`draft` \| `final` \| `published`) | 6 drafts at Strategy approval → final at Build → published 3/week after live |
| `seo` | json | title/meta/schema per article |
| `published_at` | date (opt) | |

#### `customers`
| Field | Type | Notes |
|---|---|---|
| `name` | text | |
| `email` | text, unique | |
| `addresses` | json | |
| `created` | autodate | Split out of `orders` so repeat buyers are identifiable across stores. |

#### `orders`
| Field | Type | Notes |
|---|---|---|
| `store` | relation → `stores` | |
| `stripe_checkout_session_id` | text, unique | |
| `customer` | relation → **customers** | |
| `items` | json | `[{product, variant, qty, unit_price}]` |
| `amounts` | json | `{subtotal, shipping, tax, total}` |
| `status` | select (`created` \| `submitted` \| `fulfilled` \| `failed` \| `refunded`) | |
| `printful` | json | `{order_id, status}` |
| timestamps | autodate | Written by the Stripe webhook → order service (M2). |

#### `refresh_proposals`
| Field | Type | Notes |
|---|---|---|
| `store` | relation → `stores` | |
| `trend` | relation → `trends` | |
| `period` | text | e.g. `2026-W32` (ISO week) |
| `trend_evolution` | json | re-scored dimensions + `total_score`, per-category risks + `risk_score`, lifecycle delta, KPI deltas |
| `suggestions` | json | `[{type (brand\|store\|blog\|product\|concept_sku), summary, rationale, assets[] (low-res previews)}]` |
| `status` | select (`proposed` \| `approved` \| `applied` \| `dismissed`) | **suggest-only** until operator approval |
| `applied_at` | date (opt) | |
| timestamps | autodate | |

#### `campaigns`
| Field | Type | Notes |
|---|---|---|
| `store` | relation | |
| `product?` | relation | |
| `channel` | select (`meta` \| `google` \| `pinterest`) | |
| `budget_usd` | number | |
| `status` | select | |
| `period` | text | M2/M3 |

#### `spend_entries`
Manual ad-spend log: `channel`, `date`, `amount_usd`, `store?`, `note`.

#### `agent_runs`
| Field | Type | Notes |
|---|---|---|
| `trend?` / `store?` | relation (opt) | |
| `stage` | select (`detect` \| `cluster` \| `report` \| `score` \| `analyze` \| `brand` \| `assets` \| `products` \| `site` \| `copy` \| `seo` \| `aeo_geo` \| `blog` \| `ads`) | |
| `status` | select | |
| `hermes_run_id` | text | |
| `output` | json | zod-validated |
| `duration_ms` | number | |
| `error` | text (opt) | |
| `feedback` | json (opt) | revision notes when a stage re-runs |
| `created` | autodate | audit trail |

#### `settings`
| Field | Type | Notes |
|---|---|---|
| `key` | text, unique | |
| `value` | json | |
| `updated` | autodate | |

Keys: `scoring.weights`, `sources.enabled` (`google_news`, `serpapi_trends`, `x_trends`, `external_events`), `llm.model`, `domains` (seeded from `TRENDY_DOMAIN_NAME` on boot), `cloudflare.*`, `analytics.*` (GA4 + GCP), `search.*` (minisearch). **Schedule cadences live in the Hermes gateway cron (`/api/jobs`), not in settings.**

### 3.3 Status machines

```text
  [*] --> identified
              |
              v
           reported
              |
              v
            scored
              |
              v
           analyzed
              |
              v
            ready
           /      \
   Approve/        \Dismiss
         v            v
      approved    [dismissed]
         |
         v
   strategy_review
         |
         v
       building
         |
         v
     store_review
         |
         v
        live
       /     \
 Pause/       \Archive
     v           v
  paused     [archived]
     |
     v  (Resume -> live)
    live
```

Transitions:
- `ready → approved` only via dashboard **Approve** (Trends Approval).
- `approved → strategy_review` auto (build-check job generates the preview package).
- `strategy_review → building` only via **APPROVE STRATEGY**.
- `building → store_review` auto when build completes.
- `store_review → live` only via **APPROVE LIVE** (Printful sync, route, checkout).
- Failures surface in the dashboard with retry; jobs idempotent (keyed `(stage, trend_id)` / `(stage, store_id)`).

### 3.4 `pb_hooks` rules (enforced server-side)

- Only `ready` trends can be approved; only `approved` trends can spawn stores.
- Store stages advance only on **Strategy approval** / **Store review approval**.
- `orders` can only be created by the webhook route (service token).
- `customers.email` unique; upsert on order.
- Slug sanitization + collision check against reserved storefront paths (`/api`, `/admin`, `/_/`).
- Files (mockups/logos) readable by public storefront; write restricted to service token / dashboard super-user.

---

## 4. Capabilities

### 4.1 Trend detection — [M1]

**Purpose**: Continuously collect signals about emerging trends and cluster them into candidate trends.

**Actors**: Hermes agent (owner), cron, manual "Run detection now".

**Sources** (direct from Hermes, no proxy):
| Source | Auth | Cadence | Degradation |
|---|---|---|---|
| Google News RSS | none | daily + manual | parser isolated; graceful |
| Google Trends via SerpApi | `SERPAPI_API_KEY` | daily + manual | skip source if no key |
| **X API v2 trends** | `X_API_KEY` (bearer) | daily + manual | skip source if no key; budget-aware |
| `external_events` (PocketBase) | service token | refresh on change | tier filter |

**Flow**:
```text
  Hermes cron     Hermes agent   trend-sources pkg   PocketBase
  (/api/jobs)
       |                |                 |                 |
       |                |  daily detection job
       |--------------->|                 |                 |
       |                |                 |                 |
       |                |  fetch signals (all enabled sources)
       |                |---------------->|                 |
       |                |                 |                 |
       |                |                 |  upsert signals (source_ref unique)
       |                |                 |---------------->|
       |                |                 |                 |
       |                |  read signals -> cluster/dedup (normalize -> keyword buckets)
       |                |---------------------------------->|
       |                |                 |                 |
       |                |  create trends(identified) + agent_runs(detect/cluster)
       |                |---------------------------------->|
       |                |                 |                 |
       |                |  +--------------------------------------------+
       |                |  | trendy-detection run -> Trend Report (self) |
       |                |  +--------------------------------------------+
       |                |                 |                 |
       |                |  trends(identified -> reported) + agent_runs(report)
       |                |---------------------------------->|
       |                |                 |                 |
```

**Technical implementation**:
- `packages/trend-sources`: `google-news-rss`, `serpapi-trends` (vendored `gtrends.js`), `x-trends` (v2 adapter), `external-events` (reads PB).
- `skills/trendy/trendy-detection` (adapted from memo `marketing/trends-monitor`): researcher stage → Trend Report (category, tags, geo, demography, signal/issue/interpretability, sustainability, vibe, flags `{copyright, political, adult, health, sensitivity}`).
- Hermes cron: daily detection; dashboard "Run detection now" fires a run via `packages/hermes-client`.
- Manual trend entry: `POST /api/trends` → analyzed exactly like a detected one (report → score → analyze).

**Acceptance criteria**:
1. A real detection run creates candidate trends with complete `report` fields in PocketBase.
2. `signals` upsert is idempotent (`source_ref` unique); no duplicates across runs.
3. Missing keys (SerpApi/X) degrade gracefully — remaining sources still produce candidates, status `degraded` noted.
4. Manual trend entry flows through report → score → analyze identically to a detected trend.
5. `external_events` seeds from `./external-events.json` via migration (CI-validated).

---

### 4.2 Trend scoring — [M1]

**Purpose**: Score each trend on weighted dimensions and produce per-category risk scores + one global risk score.

**Technical implementation**:
- `skills/trendy/scoring` + `packages/shared` scoring engine. **Each dimension is scored and stored separately** on the trend (`score_velocity`, `score_sensitivity`, `score_competition`, `score_sustainability`, each 0–10); weights from `settings.scoring.weights` (editable).
- Dimensions: **velocity/lifecycle** (`ascending`/`peaking`/`declining`, from SerpApi + Google News volume direction), sensitivity, competition, sustainability: **ascending trends build first** (fast-tracked in M2).
- Output → **one global score** `trends.total_score` (0–10) = weighted sum of the dimension scores + `trends.evaluation` (per-dimension rationale, potential bucket `challenge|standard|hi_po`, lifecycle).
- **Per-category risk scores 0–10** (`risk_copyright`, `risk_political`, `risk_adult`, `risk_health`, `risk_sensitivity`) **+ global `risk_score`** (= max of the categories) **+ `risk_evaluation`/`risk_factors` + flag** written back to the trend — informational, **no block/override**.

**Acceptance criteria**:
1. Trends carry separate per-dimension scores + a weighted `total_score`; math unit-tested.
2. Weight change in settings → rescore works (all `analyzed`+ trends).
3. Per-category risk scores, global risk score/flag, per-dimension scores, and `total_score` persisted with rationale.
4. Ascending lifecycle trends are flagged fast-track for M2 build order.

---

### 4.3 Marketing analysis — [M1]

**Purpose**: Produce go-to-market intelligence per trend: audiences, personas, TAM/SAM/SOM, GTM recommendations.

**Technical implementation**:
- `skills/trendy/marketing-analysis` (loads `shared/agents/marketing-strategist` + `audience-segment-icp-persona` + `audience-discovery` + `customers/customers-pipeline`).
- Optional SerpApi web search (direct; LLM-only if no key).
- Output → `trends.analysis` (geo_targets, channel_targets, personas, avg_income, market `{tam, sam, som, method, sources[]}`, gtm_recommendations).
- Status `analyzed → ready`.

**Acceptance criteria**:
1. `ready` trends have a complete `analysis` document.
2. Analysis is zod-validated; malformed output triggers retry-with-feedback.

---

### 4.4 Trends review & approval — [M1]

**Purpose**: The super-user triages trends in the back-office: review report/evaluation/analysis/risk, then **Dismiss** or **Approve** (Trends Approval). Manual trend entry also lives here.

**Technical implementation**:
- Back-office (`apps/backoffice`, bun serve) at `https://backoffice.<TRENDY_DOMAIN_NAME>`, PocketBase super-user auth.
- API routes: `/api/trends` (+filters), `/api/trends/[id]`, `POST /api/trends` (manual entry), dismiss, approve, `/api/spend`, `/api/settings`, `/api/agent-runs`.
- Trends page: last-24h default filter; geography/sensitivity/score filters; category tag cloud (weight by count, color by avg sensitivity); row actions **Dismiss / Approve** (keyboard-first for fast triage).
- Trend detail: report, per-dimension scores + `total_score`, evaluation, analysis, agent runs, **per-category risk scores + global `risk_score` + flag** (informational).

**Acceptance criteria**:
1. Full loop: run detection → review in dashboard → dismiss one, approve another.
2. Adding a trend manually triggers report → score → analyze.
3. `/check-work` review at this gate (M1 exit gate).

---

### 4.5 Strategy approval — [M2]

**Purpose**: For each approved trend, generate a **preview-only** strategy package; the operator selects a brand variant and refines via chat before anything is built or costs money.

**Flow**:
```text
  Hermes cron     Hermes agent     Dashboard         PocketBase
  (build-check    (operator)
  /15min)
       |                |                 |                 |
       |                |  approved trend without store
       |--------------->|                 |                 |
       |                |                 |                 |
       |                |  create stores(strategy_review) + agent_runs
       |                |---------------------------------->|
       |                |                 |                 |
       |                |  +----------------------------------------------------+
       |                |  | brand/* skills -> 3 variants; creative/* + images/* |
       |                |  | -> 6 concepts/brand (LOW-RES); printful previews;   |
       |                |  | site preview; blog 6 drafts (self)                  |
       |                |  +----------------------------------------------------+
       |                |                 |                 |
       |                |  persist branding/selection/products/blog_posts(draft)/
       |                |  site preview + GA4 property
       |                |---------------------------------->|
       |                |                 |                 |
       |                |                 |  +----------------------------------+
       |                |                 |  | review package (previews only,   |
       |                |                 |  | nothing live) (self)             |
       |                |                 |  +----------------------------------+
       |                |                 |                 |
       |                |<-- select brand variant + chat ---|
       |                |    (/v1/chat/completions with trend context)
       |                |                 |                 |
       |                |  apply refinements -> re-run affected stages
       |                |---------------------------------->|
       |                |                 |                 |
       |                |                 |  APPROVE STRATEGY -> status building
       |                |                 |---------------->|
       |                |                 |                 |
```

**Package contents** (all preview-only, nothing live):
1. **Branding**: 3 brand variations per trend — each `{name, slug, logo, colors, DESIGN.md}` — covering tones Conservative / Catchy / Aggressive.
2. **Creatives**: **6 illustration concepts per brand variant** (×3 brands = 18) → image gen (xAI image API) → **LOW-RES previews**.
3. **Products**: Printful catalog variant selection → **PREVIEW mockups only (NO sync yet)** → pricing (compare + % off, min $29.99 / ≥35% margin floor) → PDP copy.
4. **Site**: storefront preview at `/<slug>` (path **NOT** routed live) with GA4 custom events (single shared property), Stripe keys + cart UI, minisearch indices, SEO/AEO/GEO meta, sitemap.
5. **Blog**: **6 DRAFT articles** (Unsplash illustrations, SEO/AEO/GEO meta).

**Technical implementation**:
- `stores.status = strategy_review`; `selection.brand_variant`, `refinements[]` (chat feedback), `analytics.store_dimension`.
- Chat: dashboard proxies operator messages to Hermes **`/v1/chat/completions`** with the trend's full context; replies can trigger stage re-runs (`agent_runs.feedback`).
- Skills: `brand/*`, `creative/*` + `creative-chat`, `images/*`, `packages/pod/providers/printful`, `content/organic-content-pipeline`.

**Acceptance criteria**:
1. Approving a trend generates all 5 package parts; nothing is live, no Printful sync, no route.
2. Operator can select exactly one brand variant; selection persisted.
3. Chat refinement updates creatives/products/site/blog drafts; affected stages re-run and are recorded in `agent_runs`.
4. APPROVE STRATEGY transitions `strategy_review → building`.

---

### 4.6 Build — [M2]

**Purpose**: Actually build the site and final deliverables after Strategy approval — autonomously.

**Technical implementation**:
- **Storefront** (`apps/storefront`): one Bun server (`bun serve`) + templating (e.g. eta) + **Tailwind + daisyUI** + **Alpine.js**; multi-tenant by **first URL path segment**; homepage (hero seasonal, featured/recent/top), collections, PDPs; reserved paths enforced.
- **Search**: **minisearch** (npm, in-process) per-store indices (products, collections, blog) built from PocketBase data via `packages/search` (built at build time, refreshed on publish); search UI + `search_used` event.
- **Assets**: final **HIGH-DEF assets + print files** (front/back, correct DPI per Printful specs; `media-asset-tagging`).
- **Blog**: final blog posts from the 6 drafts.
- **Legal pages**: `/terms` + `/privacy` at the domain root (static eta templates, tenant-agnostic), linked in every store's footer.
- **SEO/AEO/GEO**: first optimization pass — meta/tags/sitemap/programmatic pages, schema markup, **Google Search Console + Cloud Console data** (`seo/*`, `aeo-geo/aeo-geo-optimization`).
- **Analytics**: GA4 gtag + custom events (`product_view`, `add_to_cart`, `checkout_started`, `purchase` (revenue), `newsletter_subscribe`, `blog_view`, `promo_click`, `search_used`).
- **Checkout**: Alpine.js **cart UI** → **Stripe Checkout** (hosted page) → Stripe webhook route (`/webhooks/stripe`) → PocketBase `orders` → **Printful create-order** + fulfillment sync (`packages/pod/orders`) — **webhook activated only at live**; Stripe keys wired.
- **Messages**: abandoned cart, after-sell + promo (draft) via `packages/email` + `email/email-sequences`.
- **Design pass**: `design/impeccable` critique/polish before store review.
- Status: `building`; progress/errors surface in dashboard with retry.

**Acceptance criteria**:
1. Site renders at `/<slug>` (local/dev) with homepage/collections/PDPs and working search.
2. Final HD assets + print files generated per Printful specs; tagged.
3. Final blog posts written; sitemap + schema present.
4. GA4 events fire (verified via GA4 debug/test property).
5. SEO/AEO/GEO pass runs with Search Console/Cloud Console data.
6. Status transitions `building → store_review` on completion.

---

### 4.7 Store review & go-live — [M2]

**Purpose**: Final human gate. Review the **built store** (brand, assets, products, blog, site preview), refine via chat, then **APPROVE LIVE**.

**On APPROVE LIVE (only now)**:
1. **Printful product sync** (products populated; `stores.printful` written).
2. **Mockups finalized** (low-res → final).
3. **Cloudflare path route** enabled (`/<slug>` → storefront via `packages/cloudflare`).
4. **Stripe webhook activated** → checkout live.

**Acceptance criteria**:
1. Dashboard shows the built store with all elements + risk flag + promotion suggestions.
2. APPROVE LIVE performs exactly the 4 live actions; nothing goes live before.
3. Store reachable at `https://<TRENDY_DOMAIN_NAME>/<slug>` after go-live.

---

### 4.8 Order pipeline — [M2]

**Purpose**: Convert a checkout into a fulfilled order end-to-end.

**Flow**:
```text
 Customer        Storefront      Stripe          PocketBase      Printful
     |                |               |               |              |
     |                |  POST /api/checkout (cart items)
     |--------------->|               |               |              |
     |                |               |               |              |
     |                |  create Stripe Checkout Session (line items, success/cancel URLs)
     |                |-------------->|               |              |
     |                |               |               |              |
     |                |               |  hosted Checkout page — customer pays
     |                |               |               |              |
     |                |               |  webhook /webhooks/stripe (checkout.session.completed)
     |                |<--------------|               |              |
     |                |               |               |              |
     |                |               |  create/update orders(created) + upsert customers
     |                |               |------------------------------>|
     |                |               |               |              |
     |                |               |  create-order (per item, mapped SKUs)
     |                |               |------------------------------->|
     |                |               |               |              |
     |                |               |<-- order_id + status ---------|
     |                |               |               |              |
     |                |               |  orders(submitted) + printful {order_id}
     |                |               |------------------------------>|
     |                |               |               |              |
     |                |               |<-- fulfillment status events ------------|
     |                |               |               |              |
     |                |               |  orders(fulfilled | failed | refunded)
     |                |               |------------------------------>|
     |                |               |               |              |
```

**Technical implementation**:
- `packages/pod/checkout` + `orders`; Stripe webhook signature validation (signing secret).
- `customers` upsert by email (unique).
- Printful create-order + status sync; retry with backoff; `orders.printful` updated.
- Webhook route enabled only when store is `live`.

**Acceptance criteria**:
1. Webhook → order → customer → Printful create-order (mocked in tests) works end-to-end.
2. Status transitions tracked; failures retried and surfaced.
3. Duplicate webhook deliveries are idempotent (`stripe_checkout_session_id` unique).

---

### 4.9 Promotion & social — [M3]

**Purpose**: Organic social (**Pinterest first**) and promotion tracking. **Moved to M3** — no social channel operates in M1/M2; `campaigns` + `spend_entries` remain available for manual spend logging at any time.

**Technical implementation**:
- **Pinterest**: pins generated from product assets at launch (`social/pinterest` + `packages/social-publish`), then **1/day**; posts are **suggestions only until approved** (approve → publish).
- **Promotion**: `campaigns` + `spend_entries` for approved suggestions only (manual).
- GA4 `promo_click` event tracks promo performance.

**Acceptance criteria**:
1. Pinterest pins generated at launch and 1/day per live store; all unpublished until approved.
2. `spend_entries` logged manually; dashboards reflect spend.

---

### 4.10 Operate & optimize — [M2]

**Purpose**: Autonomous operation of live stores + outcome loop.

**Scheduled ops (Hermes cron)**:
| Job | Schedule | Action |
|---|---|---|
| Trend detection | daily | §4.1 |
| Blog writing | 3/week/store | publish 1 post (from pipeline; Unsplash illustration) |
| SEO/AEO/GEO review | 1/week/store | `seo/daily-seo-analysis` + `aeo-geo/aeo-geo-optimization` + Search Console/Cloud Console data |
| Build-check | every 15 min | §4.5 kick-offs + retry failed stages |
| Trend reassessment | 1/week (all live stores) | §4.10.1 — re-score each live store's trend, propose store refreshes |

**Outcome loop**: store KPIs (GA4 + orders + customers) feed back into the trend's per-dimension scores + `total_score` — recalibrate dimension weights (`settings.scoring.weights`) from evidence of what converts.

**Dashboards**: GA4 + Search Console dashboards wired into the ops dashboard (incl. custom-event KPIs).

**Acceptance criteria**:
1. Scheduled jobs run on schedule (verified over a 24h smoke test) and are idempotent.
2. Outcome loop writes recalibration suggestions (dimension weights / scores) from real KPIs.

### 4.10.1 Trend reassessment (weekly) — [M2]

**Purpose**: Every week, re-evaluate the trend behind each live store and propose updates so the store stays aligned with how the trend evolved. **Suggest-only**: nothing on a live store changes until the operator approves a proposal.

**Flow** (`trendy/trend-reassessment`, scheduled 1/week covering all live stores):
1. For each live store: pull its trend + current store state (brand, products, blog, KPIs).
2. Re-check trend signals on current data (SerpApi / Google News / X / external events + GA4, Search Console, orders KPIs): re-score the dimensions + `total_score`, re-evaluate lifecycle, re-score per-category risks.
3. Write a **refresh proposal** per store (`refresh_proposals`): trend-evolution summary + suggestions.
4. Suggestions cover: brand copy/visual tweaks, store page updates, blog topics, product additions/retirements, **new products** and **new concept+SKU combinations** — each new concept includes a **LOW-RES preview** (image gen, bounded cost); final HD assets only after approval.
5. Operator reviews proposals in the back-office: approve → affected build stages re-run (same mechanics as Strategy-approval chat refinement, recorded in `agent_runs`); dismiss → recorded.

**Technical implementation**:
- `refresh_proposals`: `{store, trend, period, trend_evolution, suggestions[{type, summary, rationale, assets[]}], status (proposed|approved|applied|dismissed), applied_at}`.
- Reuses: detection sources, `packages/shared` scoring engine, `packages/creative` evaluation, `images/image-preview-generation` (low-res), `packages/pod` (new product / SKU mapping).
- Proposals feed the **outcome loop** (what converts → recalibrate dimension weights).

**Acceptance criteria**:
1. Weekly run covers all live stores; each produces a `refresh_proposals` row.
2. Proposals are suggest-only; approval triggers re-runs recorded in `agent_runs`; the live store is untouched until then.
3. New-concept suggestions ship with low-res previews; HD generation happens only post-approval.

---

### 4.11 Scale — [M3, sketch]

- Meta/Google Ads APIs: templated campaigns, A/B assets, assessment ($5/d/product) → 4-day loop (budget up/pause suggestions) via `google/google-ads`, `meta/meta-ads`, `paid-media/*`; `nango` for OAuth.
- Pinterest (launch pins + 1/day, suggestions until approved — §4.9), then additional social channels.
- Analytics dashboards: real KPIs/ROAS/cohorts from GA4 + checkout data (triplewhale/hyros patterns).
- **Archive/discontinue**: remove store path route, discontinue SKUs, archive page.

---

## 5. Applications

### 5.1 Back-office (`apps/backoffice`, `bun serve` + eta + Tailwind + daisyUI + Alpine.js)

| Route | Method | Purpose |
|---|---|---|
| `/` (app) | GET | login (PocketBase super-user), overview — served at `https://backoffice.<TRENDY_DOMAIN_NAME>` |
| `/api/trends` | GET/POST | list+filters / manual trend entry |
| `/api/trends/[id]` | GET/PATCH | detail / dismiss, approve |
| `/api/stores/[id]/strategy` | POST | select variant, approve strategy |
| `/api/stores/[id]/chat` | POST | chat refinement (proxy → Hermes `/v1/chat/completions`) |
| `/api/stores/[id]/review` | POST | store review actions, approve live |
| `/api/spend` | GET/POST | spend entries |
| `/api/settings` | GET/PUT | scoring weights, sources, GA4/GCP, cloudflare |
| `/api/agent-runs` | GET | audit trail |
| — (webhook) | POST | order webhook — lives on the storefront at `/webhooks/stripe` (§5.2), enabled at live |

UI: Tailwind + daisyUI + Alpine.js; trends list (filters, tag cloud), trend detail (report/scores/evaluation/analysis/runs/risk), strategy package viewer (brand variants, previews, blog drafts), chat panel, store review screen, settings, overview (top 5, KPIs, spend).

### 5.2 Storefront (`apps/storefront`, `bun serve`)

- **Tenant resolution**: first URL path segment → `stores.slug` via PocketBase; reserved: `/api`, `/admin`, `/_/`, `/terms`, `/privacy`.
- **Rendering**: eta templates server-side from PocketBase data; Tailwind + daisyUI styling; Alpine.js interactivity (cart, search, filters).
- **Routes**: `/` (homepage: hero seasonal, featured/recent/top), `/collections/[slug]`, `/products/[slug]` (PDP), `/blog` + `/blog/[slug]`, `/search` (minisearch), `/cart` (Alpine.js cart UI), `/api/checkout` (POST → Stripe Checkout Session), `/webhooks/stripe`, **`/terms` + `/privacy` (root legal pages — static eta templates, linked in every store footer)**.
- **GA4**: one gtag.js property for all stores; store identified by custom dimension (`stores.analytics.store_dimension`); custom events.
- **Checkout**: custom cart UI (Alpine.js) + Stripe keys/webhook secret from `stores.checkout` (server-side); redirect to Stripe hosted Checkout page.

### 5.3 Hermes agent runtime (`docker/hermes`)

- **Image**: `python:3.11-slim`; `hermes-agent` pinned (e.g. `v0.19.x`); sqlite ≥ 3.53; `HERMES_HOME=/home/hermes/.hermes`.
- **Config**: `SOUL.md` (Trendy identity + runtime contract: `runtime/kernel` + `runtime/chat`; `runtime/rag` deferred) + `config.yaml` (SpaceXAI: provider `openai`, model `grok-4.5`, `base_url https://api.x.ai/v1`, `api_key ${XAI_API_KEY}`).
- **API**: `API_SERVER_ENABLED=true`, port `8643` (`hermes gateway run --accept-hooks`); `POST /v1/runs` (fire-and-forget), `GET /v1/runs/{id}`, `/v1/chat/completions` (chat), `/api/jobs` (cron), `/health`. Auth: `HERMES_API_KEY` bearer.
- **Skills wiring**: see §10.1 for the full curated inventory. Key stage skills: detection (`trendy/trendy-detection`), scoring (`trendy/scoring`), analysis (`trendy/marketing-analysis`), strategy package (`brand/*`, `creative/*`, `images/*`, `content/*`), build (`website/*`, `seo/*`, `aeo-geo/*`, `google/*`), ops (`seo/daily-seo-analysis`, `trendy/trend-reassessment`, `scheduling`).
- **Cron jobs** (Hermes owns scheduling — no separate worker): see §4.10 table (incl. weekly trend reassessment) + §4.5 build-check.

---

## 6. Integrations & contracts

### 6.1 Printful
| Aspect | Spec |
|---|---|
| Use | catalog lookup, mockup generation (async tasks, throttled ~10/min), product sync, create-order + status |
| Auth | API token (server-side, M2.0) |
| Contract | products → `products.printful`; orders → `orders.printful`; sync only after Store review approval |
| Impl | `packages/pod` core (provider-agnostic: catalog/products/orders/mockups/sync) + `providers/printful` adapter — the only provider for now; future providers plug in behind the same interfaces |
| Errors | throttling → poll task; failure → retry with backoff, surface in dashboard |

### 6.2 Stripe (checkout & payments)
| Aspect | Spec |
|---|---|
| Use | custom cart UI (Alpine.js) + Stripe Checkout (hosted page); webhook `/webhooks/stripe` → orders |
| Auth | secret keys + webhook signing secret (server-side only) |
| Contract | Checkout Session → `checkout.session.completed` webhook → `orders` (idempotent on `stripe_checkout_session_id`) → upsert `customers` |
| Activation | webhook route enabled only at live |

### 6.3 Google Analytics 4 (GA4)
| Aspect | Spec |
|---|---|
| Use | single property for all stores; each store tracked as a custom dimension (store slug); gtag.js; custom events |
| Events | `product_view`, `add_to_cart`, `checkout_started`, `purchase` (revenue), `newsletter_subscribe`, `blog_view`, `promo_click`, `search_used` |
| Access | GA4 Management/Data API via GCP service account (`packages/analytics` + adapted memo `google/google-analytics` skill) |
| Reporting | ops dashboard KPIs; outcome loop input |

### 6.4 Google Cloud Console + Search Console (GCP)
| Aspect | Spec |
|---|---|
| Use | SEO/AEO/GEO optimization: search-performance data (queries, impressions, clicks) for the weekly review |
| Access | GCP project; Search Console API + GA4 API via service account |
| Skills | `google/google-search-console`, `google/google-analytics`, `seo/daily-seo-analysis`, `aeo-geo/aeo-geo-optimization` |

### 6.5 minisearch (site search)
| Aspect | Spec |
|---|---|
| Use | site search per store; indices: products, collections, blog |
| Impl | **`minisearch` npm package, in-process** inside `apps/storefront` (no search service/container) |
| Sync | `packages/search` (index helpers); index built from PocketBase data on build + refreshed on publish |
| Event | `search_used` GA4 event |

### 6.6 Cloudflare
| Aspect | Spec |
|---|---|
| Use | root domain for stores (`/<slug>` path routes) + `backoffice.<domain>` subdomain route → back-office |
| Auth | zone + tunnel token, scoped |
| Impl | `packages/cloudflare` (memo `cloudflare-client` + `control-plane` scripts, idempotent create-or-update) |
| Guard | slug sanitization + reserved-path collision checks before route writes |

### 6.7 SerpApi (Google Trends)
| Aspect | Spec |
|---|---|
| Use | trending/timeseries/related queries (vendored `gtrends.js`) |
| Auth | `SERPAPI_API_KEY` (Hermes, direct) |
| Cache | Hermes in-memory TTL + PocketBase `signals` dedup |
| Degradation | graceful skip without key |

### 6.8 X API v2 trends
| Aspect | Spec |
|---|---|
| Use | trending topics as a detection source |
| Auth | `X_API_KEY` bearer (v2). **The v1.1 keys in the notes are compromised — rotate/delete before shipping.** |
| Cost | paid tier; budget per month; free sources remain primary; graceful skip without key |
| Impl | `packages/trend-sources/x-trends` + `skills/trendy/x-trends` |

### 6.9 Unsplash
| Aspect | Spec |
|---|---|
| Use | blog illustrations (URL pattern from memo `design/impeccable/references/brand.md`; `images/images-generation` stock lane) |

### 6.10 xAI image API + SpaceXAI
| Aspect | Spec |
|---|---|
| Image gen | M2 creative concepts + final assets (xAI image API) |
| LLM | `grok-4.5` via Hermes config (`api.x.ai`) |

---

## 7. Security & secrets

- **Rotate X/Twitter credentials** (v1.1 key/secret/bearer were shared in plaintext — treat as compromised; delete the app in the X developer console; use v2 creds).
- Secrets via environment only: `.env` (git-ignored) + `.env.example`. `XAI_API_KEY`, `HERMES_API_KEY`, `PB_ENCRYPTION_KEY`, `X_API_KEY`, `CLOUDFLARE_API_TOKEN`, `TRENDY_DOMAIN_NAME`, `GA4_*` + GCP service account, Stripe keys + webhook secret are **server/container-side only**, never in browser bundles.
- **Upstream research keys (`SERPAPI_API_KEY`, `X_API_KEY`, `DATAFORSEO_*`) live in the Hermes container only** (direct access, no proxy) — the dashboard never sees them.
- Hermes authenticates to PocketBase with a scoped `PB_SERVICE_TOKEN` (not admin).
- Cloudflare token scoped to the Trendy zone + tunnel only.
- Slug sanitization + reserved-path collision checks before route writes.
- PocketBase auth for dashboard login (super-users only); `pb_hooks` enforce collection rules.
- **Per-category risk scores + global risk score + risk flags** (copyright/political/adult/health/sensitivity) surfaced in the dashboard — informational, no block/override; the two approval gates (**Strategy approval**, **Store review**) are the control before anything goes live or costs money.

---

## 8. Testing & verification

- **Unit (bun test)**: scoring math & bucket thresholds; clustering normalization; zod schema rejection of malformed Hermes output; slug/path sanitization; settings defaults; imported package smoke tests (`serpapi` shapes, `cloudflare` URL builders, `email` mocks).
- **Agent/stage tests**: deterministic with a **mocked Hermes client** (fixture JSON per stage); assert persisted documents + `agent_runs` + status transitions.
- **Integration**: Docker Compose up (hermes + pocketbase); real-source fetch tests marked `@slow`; mocked Hermes; **secret-leak test** (no upstream keys in Hermes logs/agent outputs); Stripe webhook → order → Printful create-order (mocked); Cloudflare/DNS + Printful in dry-run/stub mode until M2.
- **E2E smoke**: scripted demo pipeline; dashboard route smoke; M2: approve → store live at `/<slug>` → checkout smoke on a test store.
- **Gates**: `/check-work` at Phase 5 exit and at M1/M2 completion; every phase exit requires `make test && make lint` output (evidence before claims).
- Acceptance criteria per capability in §4 are the source of truth for each gate.

---

## 9. Delivery plan

### 9.1 M1 checklist (from the approved plan)
1. Scaffolding: bun workspaces, compose (hermes, pocketbase, cloudflared), back-office skeleton (bun serve + eta + Tailwind + daisyUI + Alpine.js), Hermes cron smoke, `.env.example`, Makefile, CI. **Exit**: `make up` → PocketBase admin UI + Hermes `/health` green.
2. PocketBase schema + `external_events` seed migration; super-user auth; `settings`.
3. `packages/shared` schemas (Signal, TrendReport, Trend w/ per-dimension scores + total_score + evaluation/analysis + per-category risk scores + risk_score + risk_evaluation, Customer, Store, Product, Order, RefreshProposal), scoring engine, status machines.
4. Hermes stage runner (cron-driven, zod validation, `agent_runs`, idempotency, manual triggers).
5. Trend detection (real sources incl. X v2) → scoring → marketing analysis → back-office (trends review & approval, manual entry, risk display).
6. Hardening: retries, logging, `ADAPTATIONS.md`/`IMPORTED.md`/`sync-memo.sh`, security pass. **Exit**: clean `make test` + `make lint`; 24h scheduled-run smoke.

### 9.2 M2 checklist
- **M2.0** Accounts & infra: Printful, Stripe, Cloudflare, **GA4 (single property) + GCP project**; `stores`/`products`/`blog_posts`/`customers`/`campaigns`/`orders`/`refresh_proposals` collections; M2 packages imported (incl. `minisearch` via `packages/search`, `packages/pod`); **unit economics validated with real Printful quotes**.
- **M2.1** Strategy approval: 3 brand variants, **6 low-res creatives per brand**, product previews (no sync), site preview, **6 blog drafts**, chat refinement, APPROVE STRATEGY.
- **M2.2** Build: storefront (bun serve + eta + Tailwind + daisyUI + Alpine), minisearch indices, final HD assets + print files, final blog posts, first SEO/AEO/GEO pass (Search Console + Cloud Console), GA4 events, checkout wiring.
- **M2.3** Store review & live: built-store review, chat, APPROVE LIVE (Printful sync · mockups finalized · Cloudflare route · Stripe webhook activated).
- **M2.4** Operate: GA4 + Search Console dashboards, scheduled ops (detection daily, blog 3/week, SEO review weekly, trend reassessment weekly), outcome loop.
- **Exit**: a trend walks Strategy approval → Build → Store review and produces a live store at `https://<TRENDY_DOMAIN_NAME>/<slug>` with real products, working checkout → Printful pipeline, GA4, SEO/AEO/GEO, blog — tracked end-to-end in `agent_runs`; **~10 live stores, ≥1 profitable**.

### 9.3 M3 (sketch)
Ads APIs + budget loop, more social channels, advanced dashboards, archive/discontinue. See §4.11.

### 9.4 Risks & open questions

| Risk | Mitigation |
|---|---|
| SerpApi free tier quota (250/mo) | Hermes in-memory TTL cache + `signals` dedup; Google News RSS + `external_events` key-free; paid tier later |
| Hermes version drift | Pin version in Dockerfile; upgrade consciously |
| Skills/packages adaptation drift | Vendored copies + `ADAPTATIONS.md`/`IMPORTED.md` + `sync-memo.sh` |
| Cloudflare tunnel/DNS write errors | Idempotent scripts, rollback, collision checks |
| `external_events` seed (relation to event-types) | Migration embeds the export + relation target; CI-validated |
| Google News RSS structure changes | Isolated parser with graceful degradation |
| LLM structured outputs occasionally malformed | zod validation + retry-with-error-feedback; human-editable fields |
| Printful mockup rate limits (~10/min) | Throttled async queue |
| X API cost/terms | Paid tier; budget/month; free sources primary; graceful skip |
| Compliance (adult/political/health/copyright) | Per-category risk scores + global risk score + flags (informational); **Strategy approval** + **Store review** gates |

**Open questions** (flag if you have answers): Printful mockup dimensions target set (tshirt/mug SKUs); X API v2 tier/budget; whether blog should also auto-publish to Pinterest as pins (M3).

### 9.5 Assumptions
Single super-user dashboard; image gen in M2 via xAI image API; default currencies USD; default geos WW/US/FR/UK/DE; SerpApi key optional (LLM-only strategist if absent); **no Next.js** — two Bun apps: `apps/storefront` (all stores via path routing on the root domain) + `apps/backoffice` (subdomain), no per-store containers, no client framework (Alpine.js only, Tailwind + daisyUI styling); site search via **minisearch** (in-process); storefront templates render PocketBase data server-side (`bun serve` + eta); unit economics price ≥ $29.99 / product+shipping ≤ $18 / net margin ≥ ~35% / break-even ≈ 3 units (validated at M2.0); **no LiteLLM, no proxy, no Plausible** — Hermes talks to research APIs directly (isolated container), analytics are GA4; domain always from `TRENDY_DOMAIN_NAME` (root for stores at `/<slug>`; back-office at `backoffice.<domain>`), seeded into `settings.domains` on boot; Hermes gateway `/v1/runs` + `/api/jobs` as implemented in the pinned version; Printful is the only POD provider (provider-agnostic `packages/pod` core — more providers later); weekly trend reassessment is **suggest-only** (no auto-changes to live stores).

---

## 10. Appendices

### 10.1 Memo skills inventory (curated for the Trendy Hermes agent)

| Trendy stage | Skill(s) | Action |
|---|---|---|
| Agent runtime | `runtime/kernel`, `runtime/chat` | **Adapt** (Trendy identity) |
| **Detection** | `marketing/trends-monitor` (anchor: sources, clustering, scoring, `trends-report.v1.schema.json`, `signal-scoring.md`, `sources-and-budget.md`) | **Adapt** → PocketBase |
| | `google/google-trends` (+ `gtrends.js`, SerpApi) | **Vendor** (direct — Hermes holds the SerpApi key) |
| | `social/social-content` → `references/listening.md` | **Adapt** (optional lane) |
| | `marketing/creative-external-events-context` | **Adapt** (M2) |
| | *(new)* `trendy/google-news-rss`, *(new)* `trendy/external-events-manager`, *(new)* `trendy/x-trends` (X API v2) | **Write** |
| **Scoring** | *(new)* `trendy/scoring` (per-dimension scores + weighted `total_score` + per-category risk scores + global `risk_score`; informed by `signal-scoring.md`) | **Write** |
| **Marketing analysis** | `shared/agents/marketing-strategist` (profile) | **Vendor as-is** |
| | `marketing/audience-segment-icp-persona`, `customers/audience-discovery`, `customers/audience-attention-map`, `customers/customer-research`, `customers/customers-pipeline`, `marketing/marketing-psychology`, `marketing/launch-strategy`, `marketing/marketing-ideas`, `competition/competition-identification`, `content/executive-summary` | **Adapt** |
| **Branding (M2)** | `brand/brand-dna`, `brand/brand-strategy`, `brand/brand-positioning-signal-lenses`, `brand/brand-messaging`, `brand/brand-verbal-identity`, `brand/brand-visual-identity`, `brand/brand-pricing`, `brand/brand-website-ux`, `brand/brand-governance`, `brand/brand-presence` | **Adapt** |
| **Assets (M2)** | `creative/creative-concepts`, `creative/creative-ai-concept-panel`, `creative/creative-image-art-direction`, `creative/creative-image-tech-specs` (**print-file specs — DPI/placement for Printful**), `creative/creative-image-shot-list`, `creative/creative-strategy`, `creative/creative-evaluate`, `images/images-generation`, `images/image-preview-generation`, `images/photography-prompt-engineer`, `medias/media-asset-tagging`, `medias/vision-analyze-user-images` | **Adapt** |
| **PDP/copy (M2)** | `creative/creative-brief-organic`, `content/copywriting`, `content/copy-editing`, `content/humanizer`, `content/creative-ideation`, `content/executive-summary`, **`creative/creative-chat`** (chat-based refinement for the Strategy approval chat) | **Adapt** |
| **SEO/AEO/GEO + blog (M2)** | `seo/seo-audit` (+ `references/ecommerce-seo.md`), `seo/seo-keywords`, `seo/seo-content`, `seo/seo-technical-audit`, `seo/seo-monitoring`, `seo/seo-rankings`, **`seo/daily-seo-analysis`**, `seo/schema-markup`, `seo/programmatic-seo`, `seo/seo-pipeline`, `aeo-geo/aeo-geo-optimization` (+ `references/page-templates.md`), `content/organic-content-pipeline` (**`platforms/blog.md`**), `content/copywriting`, `content/copy-editing`, `content/creative-ideation`, `content/humanizer`, `content/executive-summary`, **Unsplash for blog illustrations** (`design/impeccable/references/brand.md`), `scheduling`, `google/google-search-console`, **`google/google-analytics`** (GA4), **Google Cloud Console (GCP) project** (Search Console + GA4 APIs) | **Adapt** |
| **Trend reassessment (M2)** | *(new)* `trendy/trend-reassessment` (weekly: re-evaluate each live store's trend — re-score dims/risk/lifecycle from current signals + GA4/Search Console/orders KPIs; output **suggest-only** refresh proposals with low-res previews for new concepts) | **Write** |
| **Email (M2)** | `email/email-sequences`, `email/email-best-practices`, `email/send-email`, `email/react-email`, `email/resend` + `resend-cli` | **Adapt** |
| **Storefront design (M2)** | `design/impeccable` (+ `shared/agents/design-engineer`), `design/frontend-design`, `design/design-md`, `website/website-architecture-analysis`, `website/website-performance-analysis` | **Adapt** |
| **Analytics (M2)** | **`google/google-analytics`** (GA4: single property, stores as custom dimension, gtag.js, custom events), `website/website-analytics-tracking` (GA4/GTM references) | **Adapt** |
| **Content files (M1/M2)** | `files/markdown`, `files/md-to-html`, `files/svg`, `files/xlsx` | **Adapt** |
| **Ops alerts (optional)** | `notifications/slack-notification`, `notifications/microsoft-teams-notification` | **Adapt** |
| **Social acquisition (M3)** | `social/social-content`, `social/pinterest` (+ `content/organic-content-pipeline` platforms/pinterest) | **Adapt** (Pinterest first; publish via `packages/social-publish`) |
| **Store ops / ads (M3)** | `shopify/shopify-admin`, `google/google-ads`, `google/google-ads-transparency-center`, `meta/meta-ads`, `meta/meta-ads-library`, `paid-media/*`, `dataforseo`, `stripe/*`, `retention/churn-prevention`, `triplewhale`, `hyros`, `sales/sale-product-lift-analysis`, `demand-planning/*` | **Defer** (M3) |
| Not reused | `data-access/*`, `collaboration/*`, `crm/*`, `finance/*`, `files/docx|pptx|pdf`, `here-now/*`, `actions/*`, `marketing/*calendar*`, `runtime/rag` | — |

### 10.2 Memo code/packages inventory

| Memo source | Trendy target | Adaptation |
|---|---|---|
| `packages/hermes-client` | `packages/hermes-client` | swap `memo-logging` → `trendy/logging`; env names → `HERMES_*` |
| `packages/pocketbase-client` | `packages/pocketbase` | keep generated types + client; regen for Trendy collections |
| `packages/logging` (pino) | `packages/logging` | as-is (dep: `configuration`) |
| `packages/configuration` | `packages/configuration` | as-is |
| `packages/constants` | `packages/constants` | trim to Trendy constants |
| `packages/serpapi-client` | `packages/serpapi` | **drop Redis cache** → in-memory TTL / PocketBase |
| `minisearch` (npm) | `packages/search` | **new** wrapper: per-store in-process indices built from PocketBase data |
| — (new) | `packages/pod` | **new** provider-agnostic POD package: catalog/products/orders/mockups/sync + checkout/cart-ui; provider adapters — only `providers/printful` implemented (M2), future providers plug in |
| `packages/cloudflare-client` | `packages/cloudflare` | as-is; add store-path helpers |
| `packages/dataforseo-client` | `packages/dataforseo` | drop Redis; M2 SEO |
| `packages/email` | `packages/email` | as-is; M2 messages |
| `packages/creative` + `creative-fixtures` | `packages/creative` + `creative-fixtures` | as-is; M2 asset evaluation |
| `packages/social-publish` | `packages/social-publish` | as-is; **M3** (Pinterest first) |
| `packages/instrumentation` | `packages/instrumentation` | optional (telemetry) |
| `control-plane/cloudflare/scripts/tunnels.js` + `remove-tunnel-route.py` | `packages/cloudflare/scripts` | as-is; per-store path routes |
| `apps/loki` + `promtail` + `prometheus` | deploy-time | optional monitoring (later) |
| `apps/nango` (OAuth broker) | — | **defer** to M3 (Meta/Google OAuth) |
| Not reused | — | `packages/cache`, `queues`, `redis`, `process-manager`, `integration-catalog`, `tag`, `thinking-orb`, `demand-planning-*`, `gorgias-client`, `klaviyo-client`, `scrapecreators-client` (M3) |

### 10.3 Glossary

| Term | Definition |
|---|---|
| POD | Print-on-demand — products manufactured/shipped by a partner only after a customer orders |
| `packages/pod` | Provider-agnostic POD package (catalog/products/orders/mockups/sync + checkout/cart-ui); only the **Printful** adapter is implemented for now, future providers plug in |
| Hermes agent | The autonomous worker container (NousResearch/hermes-agent) that runs all stages |
| Strategy approval | First approval gate: select a brand variant + chat-refine the preview package |
| Store review | Second approval gate: approve the built store → live |
| Trends Approval | Dashboard action that marks a trend `approved` |
| AEO/GEO | Answer engine optimization / generative engine optimization (visibility in AI answers) |
| `agent_runs` | Audit collection: one row per Hermes stage run |
| minisearch | In-process (npm) full-text search library for store search — no search service/container |
| Outcome loop | Store KPIs → recalibrate dimension weights / `total_score` |
| Refresh proposal | Weekly trend-reassessment output per live store: trend-evolution analysis + **suggest-only** brand/store/blog/product updates (low-res previews for new concepts), applied only after operator approval |
