---
name: creative-brief-organic
version: 1.0.0
category: creative
description: >
  Trendy adapter of memo `creative/creative-brief-organic` (PRD §10.1). Build
  the organic-content brief for the blog drafts: angle, audience, SEO target,
  and CTA that ladder up to the store's products.
triggers:
  - organic brief
  - content brief
  - blog brief
dependencies: []
cadence: on-strategy
job_duration: short
---

# Creative Brief (Organic)

## Source
Memo: `creative/creative-brief-organic` — **Adapted** (Trendy-native).

## Role
Produce the brief that drives the 6 draft blog articles per strategy package
(PRD §4.5) and later the 3/week publishing cadence after live (PRD §4.10).

## Trendy adaptation
- Each brief maps to one product angle (tshirt/mug/tote) and one searchable
  topic derived from the trend; SEO/AEO/GEO meta targets come from the
  `seo/daily-seo-analysis` and `aeo-geo/aeo-geo-optimization` skills.
- Persist the brief with the draft: `blog_posts` rows carry `status=draft`,
  `seo` json (title/meta/schema) and an Unsplash illustration — see
  `packages/strategy/src/content.ts` for the draft shape.
- Drafts become `final` at Build and `published` (3/week) after live; the
  brief's CTA must still be valid at publish time.
