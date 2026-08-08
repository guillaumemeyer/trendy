# Sources and budget

Hard caps prevent runaway SerpApi / DataForSEO / ads-library cost on every org run.
When a cap is hit: stop that lane, note `data_gaps`, continue other lanes.

## Excluded in v1

- **X / Twitter** — do not search, scrape, or claim X trends.

## Preferred sources

| Lane | How | Default cap per run |
|------|-----|---------------------|
| Google Trends | `google-trends` skill | ≤ 8 API-equivalent calls (timeseries / related / trending filtered) |
| Keywords | `seo-keywords` + `dataforseo` | ≤ 30 seed terms volume/ideas; ≤ 2 bulk idea expansions |
| Web search | `web_search` / fetch ladder | ≤ 15 searches; ≤ 10 full page fetches |
| Reddit | public JSON or `reddit-api` | ≤ 8 subreddit or keyword searches; last 7–30d window |
| Competitor ads reuse | `competitor_ads_analysis` doc | 1 doc load if ≤ 7 days old |
| Competitor ads sample | Meta / Google transparency skills | Top 5 competitors × ≤ 15 creatives each |

## Optional sources (include when cheap / available)

Use patterns from [social listening](../../../social/social-content/references/listening.md):

| Lane | How | Cap |
|------|-----|-----|
| Hacker News | Algolia search_by_date | ≤ 5 keyword queries |
| Bluesky | public API search | ≤ 5 keyword queries |
| External events | Memo `external_events` / creative external events context | 1 window query for next 30–60d; join to rising topics only |

Optional sources never block the run if they fail.

## Ads path decision

```text
if competitor_ads_analysis exists AND age ≤ 7 days AND body solid:
  reuse
else if competition_identification has ≥ 1 selected competitor:
  capped library sample
else:
  skip paid section + data_gap
```

Do **not** run unbounded full `competitor-ads-analysis` FR-1 on every trends run unless the operator explicitly requests a refresh and budget allows.

## Freshness windows

| Cadence | Lookback bias |
|---------|----------------|
| daily | last 7 days signals; Trends `now 7-d` / `today 1-m` as appropriate |
| weekly | last 14–30 days; compare to prior weekly |
| monthly | last 60–90 days synthesis |

## Caching

Prefer services-proxy / skill caches. Do not force `no_cache` unless data is clearly stale for a critical claim.

## Failure policy

| Failure | Action |
|---------|--------|
| Trends / SerpApi error | Skip Trends lane; continue |
| DataForSEO error | Skip keyword lane; continue |
| Ads library error | Skip or partial paid section |
| Reddit 403/429 | Back off; note gap |
| All market lanes fail | Still ship if ads layer has substance; else blocked with honest data_gaps |

## Cost notes for operators

Daily full multi-source on many orgs is expensive. Caps assume one org per run.
Weekly-heavy use is preferred operationally; the skill still supports daily via
[scheduling](../../../scheduling) cadence rules.
