# ADAPTATIONS.md — Deviations from memo sources

This file documents every intentional change made while adapting memo code and
skills into Trendy (PRD §10.1/§10.2). `IMPORTED.md` lists what was imported;
`sync-memo.sh` re-syncs vendored files.

## Skills

### `skills/trendy/*` are Trendy-native rewrites

The memo skills are coupled to the Memo platform (Memo API, `data-access/*`,
`ORGANIZATION_SLUG`/`VIRTUAL_API_KEY` envs, `memo_api.py`, heymemo.ai deep
links, freshness gates, silent delivery). Trendy has no Memo platform — it has
PocketBase, `packages/trend-sources`, `packages/shared`, and the Hermes gateway
cron. Per PRD §10.1 the action for most memo skills is **Adapt**; the concrete
adaptation is a rewrite of the *instructions* into Trendy-native skills that
keep the memo skills' methodology (evidence rules, scoring guidance,
anti-slop) but target Trendy's own persistence and packages:

| Memo skill | Trendy skill | Adaptation |
|---|---|---|
| `marketing/trends-monitor` | `skills/trendy/trendy-detection` | Memo API + brand context → PocketBase `signals`/`trends`/`agent_runs`; X excluded in memo → X included per PRD §4.1; adds `external_events` source |
| *(new)* | `skills/trendy/scoring` | Written per PRD §4.2 (4 dimensions, weighted `total_score`, risk max, informational flag) |
| `shared/agents/marketing-strategist` + audience/customers skills | `skills/trendy/marketing-analysis` | Collapsed the memo skill stack into one Trendy stage per PRD §4.3; loads the vendored `shared/agents/marketing-strategist.md` for framing |
| *(new)* | `skills/trendy/google-news-rss` | Key-free source per PRD §4.1/§6.6 |
| *(new)* | `skills/trendy/x-trends` | X API v2 per PRD §4.1/§6.8 (memo trends-monitor excluded X in v1) |
| *(new)* | `skills/trendy/external-events-manager` | Curated events per PRD §4.1/§5.4 |
| `brand/brand-strategy` | `skills/brand/brand-strategy` | 3 brand variants (conservative/catchy/aggressive) per PRD §4.4 |
| `creative/creative-concepts` | `skills/creative/creative-concepts` | 6 concepts × 3 variants (18/trend) at Strategy, single dominant motif per PRD §4.4 |
| `creative/creative-image-art-direction` | `skills/creative/creative-image-art-direction` | Art direction consistent with the selected brand variant's DESIGN.md |
| `creative/creative-image-tech-specs` | `skills/creative/creative-image-tech-specs` | Printful production specs (DPI, format, size, safe zones) per product type, used by Build (PRD §4.6 AC2) |
| `creative/creative-brief-organic` | `skills/creative/creative-brief-organic` | Organic blog brief: angle, audience, SEO target, CTA laddering to store products |
| `images/images-generation` | `skills/images/images-generation` | LOW-RES previews at Strategy, HIGH-DEF + print files at Build, bounded cost (previews first) |
| `medias/media-asset-tagging` | `skills/medias/media-asset-tagging` | Per-asset store/trend/product-type/usage tags, queryable across stores and stages |
| `seo/daily-seo-analysis` | `skills/seo/daily-seo-analysis` | Weekly post-live SEO/AEO review per store; fixes written back to the store's seo fields |
| `aeo-geo/aeo-geo-optimization` | `skills/aeo-geo/aeo-geo-optimization` | AEO/GEO pass at Build: schema markup, structured Q&A, entity coverage |
| `google/google-analytics` | `skills/google/google-analytics` | GA4 wiring contract: shared property, gtag.js, store custom dimension, 8 custom events (PRD §6.3) |
| `design/impeccable` | `skills/design/impeccable` | Design critique/polish pass before a store moves to store review |
| `content/organic-content-pipeline` | `skills/content/organic-content-pipeline` | 6 drafts at Strategy → final at Build → publish 3/week after live, each with SEO/AEO/GEO meta |

Rationale: vendoring ~100 Memo-platform-coupled skills wholesale would import
dead references (none of their `data-access`/`scheduling`/`devops` dependencies
exist in Trendy) and fail the "clean source" gate. The M1+M2 Trendy skills are
self-contained and reference only Trendy packages + vendored reference docs;
`tests/skill-refs.test.ts` enforces that no `dependencies:` reference dangles.

### Vendored references

`skills/marketing/trends-monitor/references/*` (signal-scoring, sources-and-
budget, semantic-domain-extraction, report-template, trends-report.v1.schema
.json, document-outputs) are vendored **as-is** as methodology references —
they are not executed by Hermes cron.

## Packages

| Package | Change vs memo |
|---|---|
| `packages/logging` | Adapted from memo pino proxy: kept pino, root logger defaults, added `@trendy/configuration` dependency for env-driven settings; no other changes. |
| `packages/configuration` | Trimmed to Trendy's env surface (PRD §2.4): `requireEnv`/`optionalEnv`/`intEnv`/`boolEnv`/`listEnv` + nodeEnv/logLevel/logFileTransportEnabled. Memo-specific envs dropped. |
| `packages/constants` | Trimmed to Trendy constants: product name, ports (backoffice 3002, storefront 3001, hermes 8643), reserved storefront paths. |
| `packages/hermes-client` | Env names memo `MEMO_*` → `HERMES_*`; logging dependency `memo-logging` → `@trendy/logging`; adds `hermes-runs-client` (POST/GET `/v1/runs` + polling) and `hermes-cron-client` (`/api/jobs` list/create) per PRD §5.3. |
| `packages/pocketbase` | Memo `pocketbase-client` was a wrapper over the official SDK; Trendy version uses the SDK + a thin typed wrapper (`open`, `listAll`, `findFirst`, `upsertByUnique`) with a global `EventSource` polyfill for realtime. Typed collections for Trendy schemas live in `packages/shared`/app code. |
| `packages/serpapi` | **Dropped Redis cache** per PRD §10.2 → in-memory TTL cache; added graceful skip without `SERPAPI_API_KEY`. |
| `packages/cloudflare` | Memo `cloudflare-client` used Nango OAuth; Trendy uses the Cloudflare API token (env `CLOUDFLARE_API_TOKEN`) directly; adds `upsertIngressRule`/`upsertCnameRecord` store-path helpers; scripts ported from `control-plane/cloudflare/scripts` (tunnels.js). |
| `packages/email` | Memo used Resend; Trendy uses nodemailer SMTP (PRD §6.9) with graceful skip when unconfigured. |
| `packages/creative` + `creative-fixtures` | Kept evaluation scorer + fixtures; adapted to `@trendy/*` imports and TS strict. |

## New packages (no memo source)

`packages/shared` (zod schemas, scoring engine, status machines, clustering,
slug), `packages/analytics` (GA4 gtag helpers), `packages/search` (minisearch
wrapper), `packages/pod` (provider-agnostic POD: Printful + Stripe + orders),
`packages/config` (settings access), `packages/trend-sources` (signal
aggregation). Per PRD §10.2 these are marked **new**.

## Environment

Memo env names were renamed to PRD §2.4: `HERMES_*` (base URL, API key),
`POCKETBASE_URL`, `PB_SERVICE_TOKEN`, `PB_ADMIN_*`, `PB_ENCRYPTION_KEY`,
`SERPAPI_API_KEY`, `X_API_KEY`, `STRIPE_*`, `PRINTFUL_*`, `CLOUDFLARE_*`,
`SMTP_*`, `TRENDY_DOMAIN_NAME`. See `.env.example`.
