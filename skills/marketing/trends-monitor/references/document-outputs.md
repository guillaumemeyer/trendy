# Trends Monitor — Document Outputs

## Writer ownership

| Writer | Allowed types |
|--------|----------------|
| **trends-monitor** (this skill) | `trends_report`, `trends_report_weekly`, `trends_report_monthly` |

No other skill should upsert these types.

## Protocol

1. Load `data-access/core` → `org_id`, `org_slug`
2. Load `data-access/documents`
3. Resolve `functions["marketing"]` (create function if missing: slug `marketing`)
4. Resolve document type(s); create if missing:

| slug | Human name |
|------|------------|
| `trends_report` | Trends Report |
| `trends_report_weekly` | Trends Report (Weekly) |
| `trends_report_monthly` | Trends Report (Monthly) |

5. Upsert by org + type + name (same period overwrites)
6. **Always attach both files** in one upsert:
   - `trends-report.md` — full humanized narrative
   - `trends-report.json` — structured envelope validating
     [trends-report.v1.schema.json](./trends-report.v1.schema.json)
7. Re-GET; assert org, content length, both files present
8. Return `document_id` + deep link

## Field rules

| Field | Rule |
|-------|------|
| function | `marketing` |
| type | see cadence table |
| name | see cadence table |
| content | SCQA executive summary only (≤ 4999; prefer 200–800). No title, no “report attached”. |
| files | `.md` + `.json` always-attach |

### Cadence names (from [daily-analysis-leaf](../../../scheduling/references/daily-analysis-leaf.md))

| Period | type | name |
|--------|------|------|
| daily | `trends_report` | `Trends Report — YYYY-MM-DD` |
| weekly | `trends_report_weekly` | `Trends Report-Weekly — YYYY-Www` |
| monthly | `trends_report_monthly` | `Trends Report-Monthly-YY-MM` |

`run_date` / calendar math: **America/Los_Angeles**.

### Deep link

```text
https://app.heymemo.ai/o/{org_slug}/documents/marketing/{type_slug}/{document_id}
```

## JSON

- Base envelope: [analysis-document.v1.schema.json](../../../scheduling/references/schemas/analysis-document.v1.schema.json)
- Skill payload: [trends-report.v1.schema.json](./trends-report.v1.schema.json)
- Version lives in the **filename** (`v1`), not only inside the file

## Content / file desync

Prefer brand-pipeline helpers if available:

- `skills/brand/brand-pipeline/scripts/doc_upsert.py` (always-attach)
- `skills/brand/brand-pipeline/scripts/force_file_upsert.py` on thin file

Follow [content-length-rule](../../../data-access/documents/references/content-length-rule.md).
