#!/usr/bin/env bash
# sync-plan.sh — keep the approved implementation-plan mirror in sync with the PRD.
#
# The PRD (docs/plans/trendy-prd.md) is the detailed, authoritative spec; the
# mirror (docs/plans/trendy-implementation-plan.md) is the short "approved
# draft" referenced by PRD §1.1/§2.2. This script regenerates the mirror's
# milestone-map section from the PRD's §1.6 table so the two can never drift.
#
# Usage:
#   bash scripts/sync-plan.sh            re-sync the mirror if it drifted (--check first)
#   bash scripts/sync-plan.sh --check    verify the mirror matches the PRD (CI-safe)
#   bash scripts/sync-plan.sh --force    re-generate unconditionally

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PRD="$ROOT/docs/plans/trendy-prd.md"
MIRROR="$ROOT/docs/plans/trendy-implementation-plan.md"
MODE="${1:---check}"

if [[ ! -f "$PRD" ]]; then
  echo "sync-plan: PRD not found at $PRD" >&2
  exit 1
fi

# Extract the §1.6 milestone-map section (heading through the next top-level heading).
extract_milestone_map() {
  awk '/^### 1\.6 /{f=1} f && /^## /{exit} f' "$PRD"
}

mirror_body() {
  local map
  map="$(extract_milestone_map)"
  cat <<EOF
# Trendy — Approved Implementation Plan (short draft)

> **Derived from** \`docs/plans/trendy-prd.md\` — this mirror is the short
> "approved draft"; the PRD is the detailed spec and stays authoritative
> (PRD §1.1). Regenerate with \`bash scripts/sync-plan.sh\`; CI runs
> \`scripts/sync-plan.sh --check\` to catch drift.

## Scope

M1 (detection → scoring → review → approval) and M2 (strategy → build →
store review → go-live → order pipeline → operate) are in scope; M3 items
(paid-ads automation, social publishing, advanced KPI dashboards) are
explicitly out of scope (PRD §1.4/§9.3).

## Milestone map (synced from PRD §1.6)

$map
EOF
}

regenerate() {
  mkdir -p "$(dirname "$MIRROR")"
  mirror_body > "$MIRROR"
}

if [[ ! -f "$MIRROR" ]]; then
  if [[ "$MODE" == "--check" ]]; then
    echo "sync-plan: mirror missing at $MIRROR — run bash scripts/sync-plan.sh to generate" >&2
    exit 1
  fi
  regenerate
  echo "sync-plan: generated $MIRROR"
  exit 0
fi

if [[ "$MODE" == "--force" ]]; then
  regenerate
  echo "sync-plan: regenerated $MIRROR"
  exit 0
fi

# Drift check: compare the milestone-map table of the mirror against the PRD's §1.6 table.
mirror_map="$(sed -n '/^## Milestone map (synced from PRD §1\.6)/,$p' "$MIRROR" | grep '^|')"
prd_map="$(extract_milestone_map | grep '^|')"

if [[ "$mirror_map" == "$prd_map" ]]; then
  echo "sync-plan: implementation-plan mirror matches the PRD"
  exit 0
fi

if [[ "$MODE" == "--check" ]]; then
  echo "sync-plan: DRIFT — the implementation-plan mirror does not match the PRD; run bash scripts/sync-plan.sh" >&2
  exit 1
fi

regenerate
echo "sync-plan: re-synced $MIRROR from the PRD"
