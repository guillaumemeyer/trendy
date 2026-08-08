#!/bin/sh
# Trendy — Hermes gateway entrypoint (PRD §2.3/§5.3).
#
# Responsibilities:
#   1. Ensure $HERMES_HOME structure exists (named volume may be fresh).
#   2. Seed config.yaml / SOUL.md / skills / gateway-rules / scripts from the
#      read-only seed mounts under /opt/trendy/hermes-seed (first boot only;
#      existing files are preserved so the operator can edit inside the
#      volume).
#   3. Seed the gateway cron jobs (PRD §4.10 cadences live in Hermes cron, not
#      in settings). Idempotent per job name: existing jobs are never
#      duplicated or clobbered.
#   4. exec `hermes gateway run` under tini (signals handled by tini).

set -e

HERMES_HOME="${HERMES_HOME:-/home/hermes/.hermes}"
SEED=/opt/trendy/hermes-seed

echo "trendy-hermes: HERMES_HOME=$HERMES_HOME"

# ── 1. Directory structure ───────────────────────────────────────────────────
mkdir -p "$HERMES_HOME"/cron "$HERMES_HOME"/sessions "$HERMES_HOME"/logs \
  "$HERMES_HOME"/memories "$HERMES_HOME"/skills \
  "$HERMES_HOME"/gateway-rules "$HERMES_HOME"/scripts

# ── 2. Seed files (no-clobber: operator edits in the volume win) ─────────────
if [ -f "$SEED/config.yaml" ] && [ ! -f "$HERMES_HOME/config.yaml" ]; then
  cp "$SEED/config.yaml" "$HERMES_HOME/config.yaml"
  echo "trendy-hermes: seeded config.yaml"
fi
if [ -f "$SEED/SOUL.md" ] && [ ! -f "$HERMES_HOME/SOUL.md" ]; then
  cp "$SEED/SOUL.md" "$HERMES_HOME/SOUL.md"
  echo "trendy-hermes: seeded SOUL.md"
fi
if [ -d "$SEED/skills" ]; then
  cp -rn "$SEED/skills/." "$HERMES_HOME/skills/" 2>/dev/null || true
fi
if [ -d "$SEED/gateway-rules" ]; then
  cp -rn "$SEED/gateway-rules/." "$HERMES_HOME/gateway-rules/" 2>/dev/null || true
fi
if [ -d "$SEED/scripts" ]; then
  cp -rn "$SEED/scripts/." "$HERMES_HOME/scripts/" 2>/dev/null || true
fi

# ── 3. Cron jobs (idempotent per job name) ───────────────────────────────────
# PRD §4.10 scheduled ops table. A job is created only when no job with the
# same name exists in $HERMES_HOME/cron/jobs.json, so operator edits and
# gateway bookkeeping (next_run_at etc.) are never clobbered.
JOBS_FILE="$HERMES_HOME/cron/jobs.json"
[ -f "$JOBS_FILE" ] || echo "[]" > "$JOBS_FILE"

seed_job() {
  name="$1"; shift
  if grep -q "\"name\": \"$name\"" "$JOBS_FILE" 2>/dev/null; then
    echo "trendy-hermes: cron job '$name' already present, skipping"
    return 0
  fi
  # shellcheck disable=SC2086
  if hermes cron create "$@" --name "$name" --deliver local; then
    echo "trendy-hermes: cron job '$name' seeded"
  else
    echo "trendy-hermes: WARN could not create cron job '$name'" >&2
  fi
}

echo "trendy-hermes: seeding gateway cron jobs (PRD §4.10)…"
seed_job "trendy-trend-detection" "0 6 * * *" \
  "Run the Trendy detection pipeline (§4.1): fetch signals from all enabled sources (Google News RSS, SerpApi Google Trends, X API v2, external_events), cluster them into candidate trends, write Trend Report documents to PocketBase, then score and analyze each new trend so it reaches 'ready' for operator approval. Follow the trendy-detection, scoring, and marketing-analysis skills. Persist results to PocketBase via the service token. Idempotent: skip trends already reported this cycle." \
  --skill trendy-detection --skill scoring --skill marketing-analysis

seed_job "trendy-build-check" "every 15m" \
  "Run the Trendy build-check (§4.5): for every store in 'building' status, continue or complete the build stages (branding, product selection, store pages, blog draft); retry any failed stage recorded in agent_runs. For every store awaiting operator approval ('strategy_review'/'store_review'), do nothing (approval is operator-gated). Follow the store-build and store-strategy skills. Persist results to PocketBase. Idempotent." \
  --skill store-build --skill store-strategy

seed_job "trendy-trend-reassessment" "0 5 * * 1" \
  "Run the weekly Trendy trend reassessment (§4.10.1): for each LIVE store, re-evaluate the trend behind it on current data (signals, GA4, orders KPIs), re-score dimensions/risk/lifecycle, and write a SUGGEST-ONLY refresh proposal to refresh_proposals (brand copy/visual tweaks, page updates, blog topics, product additions/retirements, new concepts with LOW-RES previews only). Nothing on a live store changes until the operator approves. Follow the trend-reassessment skill. Idempotent: one proposal per (store, period)." \
  --skill trend-reassessment

seed_job "trendy-blog-writing" "0 8 * * 1,3,5" \
  "Publish a blog post for each store that has drafted content ready (§4.10): pick the next unpublished drafted post, add an Unsplash illustration, and publish it to blog_posts. Follow the creative-chat and store-build skills. Idempotent: never publish the same post twice." \
  --skill creative-chat --skill store-build

seed_job "trendy-seo-review" "0 7 * * 2" \
  "Run the weekly SEO/AEO/GEO review for every live store (§4.10): analyze each store's pages with the SEO/AEO/GEO methodology, using Search Console and GA4 data when available, and record findings + suggested fixes (unchanged until approved). Idempotent per (store, week)." \
  --skill store-strategy

echo "trendy-hermes: cron seeding complete"

# ── 4. Launch gateway ────────────────────────────────────────────────────────
echo "trendy-hermes: starting gateway"
exec hermes gateway run --accept-hooks "$@"
