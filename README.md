# Trendy

An autonomous print-on-demand (POD) eCommerce platform. Trendy watches trend
signals daily, scores them for eCommerce potential, generates complete
branded stores (products, blog, search, analytics), and serves them as
multi-tenant storefronts — with checkout and fulfillment wired through
Stripe and a POD provider (Printful), all behind a back-office you approve
at every gate.

Built per the detailed spec in [`docs/plans/trendy-prd.md`](docs/plans/trendy-prd.md)
(M1 + M2 scope). M3 items (paid-ads automation, social publishing, advanced
KPI dashboards) are explicitly out of scope.

## Architecture

```
detection ─▶ scoring ─▶ review ─▶ strategy ─▶ build ─▶ approve ─▶ live storefront
   ▲           │          │         │          │           │            │
   └───────────┴──────────┴─────────┴──────────┴───────────┴────────────┘
            Hermes gateway cron drives the pipeline stages
```

| Service | Where | Port |
|---|---|---|
| PocketBase (data + rules) | Docker (`make up`) | :8080 |
| Hermes agent (LLM + cron) | Docker (`make up`) | :8643 |
| cloudflared (tunnel) | Docker (`make up`, env-limited) | — |
| Back-office | `bun` (`make dev-backoffice`) | :3002 |
| Storefront (multi-tenant) | `bun` (`make dev-storefront`) | :3001 |

Per PRD §2.3 the back-office and storefront run as `bun` dev apps;
containerization happens at deploy time (later).

- **Back-office** (`apps/backoffice`) — super-user dashboard: trend review,
  approve/dismiss with risk display, store generation and review, chat
  refinement, live approvals, orders, weekly reassessment.
- **Storefront** (`apps/storefront`) — one codebase, any number of stores,
  routed by first path segment: `/<slug>` serves that store's homepage,
  collections, PDPs, minisearch, blog, cart and checkout. GA4 gtag wired per
  store (`store_dimension`); JSON-LD schema + sitemap built at the build stage.
- **Packages** (`packages/*`) — pure, unit-tested logic: shared schemas and
  scoring engine, strategy/build pipelines, operate (reassessment +
  outcome-loop), POD provider abstraction (Printful + deterministic mock),
  Stripe helpers, minisearch index, PocketBase wrapper, Hermes client,
  analytics, config.

## Quickstart

Requirements: [Bun ≥ 1.3](https://bun.sh), Docker with Compose.

```bash
# 1. Configure (placeholders are fine — missing keys trigger mocked paths)
cp .env.example .env

# 2. Start the Docker stack (pocketbase + hermes + cloudflared)
make up            # docker compose up -d --build
curl http://localhost:8080/api/health        # → 200
curl -fsS -H "Authorization: Bearer ${HERMES_API_KEY}" http://localhost:8643/health

# 3. Run the apps
make dev           # back-office :3002 + storefront :3001 (background)

# 4. Log in to the back-office
#    http://localhost:3002  (PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD from .env)
```

### Driving the pipeline

- Run detection manually: `bun run m1 detect` (Hermes cron also runs it
  daily, plus build-check every 15 min, trend reassessment weekly, etc. —
  see `GET /api/jobs` on Hermes).
- Approve a `ready` trend in the back-office → **Generate store** → select a
  brand variant → **Approve strategy** → **Build** → **Approve live**.
- The live store appears at `http://localhost:3001/<slug>`.

## Make targets

| Target | What it does |
|---|---|
| `make up` / `make down` / `make logs` | Docker stack lifecycle |
| `make dev` | Run back-office + storefront via bun (background) |
| `make test` | Full test suite (`bun test`) |
| `make lint` | Biome across every workspace |
| `make typecheck` | TypeScript strict (`tsc --noEmit`) |
| `make install` | `bun install` |
| `make migrate` | Apply PocketBase migrations |
| `make sync-plan` | Re-sync the implementation-plan mirror from the PRD |

## Environment

See `.env.example` (git-ignored `.env` is created from it). Every variable
can be left as a placeholder:

- `PB_ADMIN_*`, `POCKETBASE_URL` — PocketBase bootstrap.
- `HERMES_API_KEY` — bearer for the Hermes gateway.
- `XAI_API_KEY` — enables real LLM stages via Hermes; without it stages run
  on deterministic fixtures (PRD §8 mocked-Hermes path).
- `SERPAPI_API_KEY`, `X_API_KEY` — optional detection sources; detection
  degrades gracefully to Google News RSS + curated events without them.
- `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` — without them checkout
  returns a deterministic mock session and webhooks stay mock-signed.
- `PRINTFUL_API_TOKEN` — without it the mock POD provider is used.
- `CLOUDFLARE_*`, `GA4_*`, `DATAFORSEO_*`, `SMTP_*` — M2 integrations; each
  degrades to a recorded skip when absent.

**Never commit real credentials.** Secrets are environment-only (PRD §7);
the secret-leak test (`tests/secret-leak.test.ts`) fails the build on any
real-looking credential in tracked files or captured logs.

## Testing

```bash
make test        # 150+ unit + route + stage tests (bun test)
make lint        # Biome: format + lint, all workspaces
make typecheck   # tsc --noEmit
```

The suite covers: scoring math and lifecycle buckets, status machines,
slug/path sanitization, trend-source ingestion idempotency, the M1 pipeline
stages (mocked Hermes), the strategy/build/operate packages, the back-office
and storefront HTTP surfaces (including signed Stripe webhooks and
idempotent order creation), the mock POD provider, and the secret-leak scan.
Integration runs are exercised live against the Docker stack; unit tests use
in-memory stores so they are deterministic and fast.

## Repository layout

```
apps/backoffice        # super-user dashboard (:3002)
apps/storefront        # multi-tenant storefront (:3001)
packages/*             # shared, pipeline, strategy, operate, pod, search,
                       # analytics, pocketbase, hermes-client, config, ...
docker/pocketbase      # image, migrations, pb_hooks rules
docker/hermes          # image, SOUL.md, config.yaml, skills mounts
skills/                # Trendy stage skills (adapted per PRD §10)
docs/plans/            # PRD + approved implementation-plan mirror
tests/                 # repo-wide scans (secret-leak)
.github/workflows/     # CI (typecheck + test + lint)
```

## Security & secrets (PRD §7)

- Secrets are environment-only: `.env` is git-ignored; `.env.example` ships
  placeholders.
- PocketBase business collections are super-user-only; order writes require
  the service path; store stage transitions require approval headers —
  enforced in `docker/pocketbase/pb_hooks`.
- Upstream research keys live in the Hermes container only, never in browser
  bundles or the dashboard.
- The X v1.1 credentials from the original notes are **compromised** —
  rotated/deleted; v2 bearer is used via `X_API_KEY`. The secret-leak test
  carries the compromised values and scans for them.
- `ADAPTATIONS.md` / `IMPORTED.md` document memo imports; `sync-memo.sh`
  re-syncs vendored files; `sync-plan.sh` keeps the implementation-plan
  mirror in sync with the PRD.
