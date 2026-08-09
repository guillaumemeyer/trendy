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

### Skills — adapted (PRD §10.1, M2 milestone)

The M2 stage skills are Trendy-native **adaptations**: same methodology as the
memo skill, rewritten to target Trendy's own packages (PocketBase, Hermes,
`@trendy/*`) instead of the Memo platform. They are **not** byte-vendored, so
`sync-memo.sh` does not track them; the mapping is documented here and in
`ADAPTATIONS.md`. `tests/skill-refs.test.ts` verifies every `dependencies:`
reference in the whole `skills/` tree resolves.

| Trendy path | Memo source | Action |
|---|---|---|
| `skills/brand/brand-strategy/SKILL.md` | `brand/brand-strategy` | Adapt |
| `skills/creative/creative-concepts/SKILL.md` | `creative/creative-concepts` | Adapt |
| `skills/creative/creative-image-art-direction/SKILL.md` | `creative/creative-image-art-direction` | Adapt |
| `skills/creative/creative-image-tech-specs/SKILL.md` | `creative/creative-image-tech-specs` | Adapt |
| `skills/creative/creative-brief-organic/SKILL.md` | `creative/creative-brief-organic` | Adapt |
| `skills/images/images-generation/SKILL.md` | `images/images-generation` | Adapt |
| `skills/medias/media-asset-tagging/SKILL.md` | `medias/media-asset-tagging` | Adapt |
| `skills/seo/daily-seo-analysis/SKILL.md` | `seo/daily-seo-analysis` | Adapt |
| `skills/aeo-geo/aeo-geo-optimization/SKILL.md` | `aeo-geo/aeo-geo-optimization` | Adapt |
| `skills/google/google-analytics/SKILL.md` | `google/google-analytics` | Adapt |
| `skills/design/impeccable/SKILL.md` | `design/impeccable` | Adapt |
| `skills/content/organic-content-pipeline/SKILL.md` | `content/organic-content-pipeline` | Adapt |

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
