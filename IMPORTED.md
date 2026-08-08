# IMPORTED.md — Memo source inventory

This file tracks every file imported from the memo monorepo
(`/home/guillaume/code/memo`) into Trendy, per PRD §10.1/§10.2. Regenerate or
update with `./sync-memo.sh`. Drift and deviations are documented in
[`ADAPTATIONS.md`](./ADAPTATIONS.md).

## Skills (PRD §10.1 — curated)

| Trendy path | Memo source | Action |
|---|---|---|
| `skills/marketing/trends-monitor/references/document-outputs.md` | `skills/marketing/trends-monitor/references/document-outputs.md` | Vendor as-is |
| `skills/marketing/trends-monitor/references/report-template.md` | `skills/marketing/trends-monitor/references/report-template.md` | Vendor as-is |
| `skills/marketing/trends-monitor/references/semantic-domain-extraction.md` | `skills/marketing/trends-monitor/references/semantic-domain-extraction.md` | Vendor as-is |
| `skills/marketing/trends-monitor/references/signal-scoring.md` | `skills/marketing/trends-monitor/references/signal-scoring.md` | Vendor as-is |
| `skills/marketing/trends-monitor/references/sources-and-budget.md` | `skills/marketing/trends-monitor/references/sources-and-budget.md` | Vendor as-is |
| `skills/marketing/trends-monitor/references/trends-report.v1.schema.json` | `skills/marketing/trends-monitor/references/trends-report.v1.schema.json` | Vendor as-is (reference only) |
| `skills/shared/agents/marketing-strategist.md` | `skills/shared/agents/marketing-strategist.md` | Vendor as-is |
| `skills/shared/agents/design-engineer.md` | `skills/shared/agents/design-engineer.md` | Vendor as-is |

## Packages (PRD §10.2)

| Trendy package | Memo source | Action |
|---|---|---|
| `packages/logging` | `packages/logging` | Adapt (see ADAPTATIONS.md) |
| `packages/configuration` | `packages/configuration` | Adapt |
| `packages/constants` | `packages/constants` | Adapt (trimmed) |
| `packages/hermes-client` | `packages/hermes-client` | Adapt (env names, logging dep) |
| `packages/pocketbase` | `packages/pocketbase-client` | Adapt (typed collections) |
| `packages/serpapi` | `packages/serpapi-client` | Adapt (dropped Redis cache) |
| `packages/cloudflare` | `packages/cloudflare-client` + `control-plane/cloudflare/scripts` | Adapt |
| `packages/email` | `packages/email` | Adapt |
| `packages/creative` | `packages/creative` | Adapt |
| `packages/creative-fixtures` | `packages/creative-fixtures` | Adapt |

## Not imported (deferred / excluded)

- `packages/dataforseo-client` → M2 SEO (see PRD §10.2).
- `packages/social-publish`, `packages/instrumentation` → M3/optional.
- `packages/cache`, `queues`, `redis`, `process-manager`, `integration-catalog`,
  `tag`, `thinking-orb`, `demand-planning-*`, `gorgias-client`,
  `klaviyo-client`, `scrapecreators-client` → not reused (PRD §10.2).
- Memo skills not in the curated §10.1 list (M3 social/ads/paid-media,
  `data-access/*`, `collaboration/*`, `crm/*`, `finance/*`, `files/docx|pptx|pdf`,
  `here-now/*`, `actions/*`, `marketing/*calendar*`, `runtime/rag`) — excluded.
- `apps/nango`, `apps/loki` + `promtail` + `prometheus` → deferred to M3/deploy.

## Verified

- `sync-memo.sh` (run `./sync-memo.sh --check`) verifies vendored files match
  their memo sources byte-for-byte, minus the local license header line.
