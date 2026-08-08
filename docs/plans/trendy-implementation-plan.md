# Trendy — Approved Implementation Plan (short draft)

> **Derived from** `docs/plans/trendy-prd.md` — this mirror is the short
> "approved draft"; the PRD is the detailed spec and stays authoritative
> (PRD §1.1). Regenerate with `bash scripts/sync-plan.sh`; CI runs
> `scripts/sync-plan.sh --check` to catch drift.

## Scope

M1 (detection → scoring → review → approval) and M2 (strategy → build →
store review → go-live → order pipeline → operate) are in scope; M3 items
(paid-ads automation, social publishing, advanced KPI dashboards) are
explicitly out of scope (PRD §1.4/§9.3).

## Milestone map (synced from PRD §1.6)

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
