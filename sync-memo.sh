#!/usr/bin/env bash
# sync-memo.sh — re-sync vendored files from the memo monorepo (PRD §10).
#
# Usage:
#   ./sync-memo.sh            re-copy vendored files from ../memo (--check first)
#   ./sync-memo.sh --check    verify vendored files match memo sources (CI-safe)
#   ./sync-memo.sh --force    re-copy without the safety check
#
# Only files listed in IMPORTED.md as "Vendor as-is" are synced. Adapted files
# (Trendy-native rewrites) are NOT overwritten — they live in skills/trendy and
# packages/* and are maintained in this repo.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MEMO="${MEMO_ROOT:-/home/guillaume/code/memo}"
MODE="${1:---check}"

# vendor <memo-rel-path> <trendy-rel-path>
vendor() {
  local src="$MEMO/$1" dst="$ROOT/$2"
  if [[ ! -f "$src" ]]; then
    echo "MISSING MEMO SOURCE: $src" >&2
    return 1
  fi
  if ! diff -q "$src" "$dst" >/dev/null 2>&1; then
    if [[ "$MODE" == "--check" ]]; then
      echo "DRIFT: $2 differs from memo ($1)" >&2
      return 1
    fi
    cp "$src" "$dst"
    echo "synced: $2"
  fi
}

VENDORED=(
  "skills/marketing/trends-monitor/references/document-outputs.md"
  "skills/marketing/trends-monitor/references/report-template.md"
  "skills/marketing/trends-monitor/references/semantic-domain-extraction.md"
  "skills/marketing/trends-monitor/references/signal-scoring.md"
  "skills/marketing/trends-monitor/references/sources-and-budget.md"
  "skills/marketing/trends-monitor/references/trends-report.v1.schema.json"
  "skills/shared/agents/marketing-strategist.md"
  "skills/shared/agents/design-engineer.md"
)

ok=1
for rel in "${VENDORED[@]}"; do
  vendor "$rel" "$rel" || ok=0
done

if [[ "$MODE" == "--check" ]]; then
  if [[ "$ok" == "1" ]]; then
    echo "sync-memo: vendored files match memo sources"
  else
    echo "sync-memo: DRIFT detected — run ./sync-memo.sh to re-sync" >&2
    exit 1
  fi
fi
