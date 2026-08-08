# Signal scoring

## Trend types

Tag every trend with exactly one primary type:

| type | Meaning |
|------|---------|
| `cultural` | Aesthetic, meme, cultural moment, lifestyle shift |
| `creative_format` | Ad/content format (UGC talking head, lofted text, etc.) |
| `offer` | Promo mechanic, bundle, guarantee, pricing frame |
| `product` | Ingredient, SKU class, feature demand |
| `search` | Query / demand shift in search data |
| `conversation` | Community discourse (Reddit, forums, HN, etc.) |

## Trajectory stages

| stage | Meaning |
|-------|---------|
| `emerging` | Early multi-signal or strong single-class early signal; not yet mainstream in category ads |
| `rising` | Clear growth vs prior period or rising queries / new competitor adoption |
| `peak` | Widely present in competitor ads + saturated conversation; still relevant but crowded |
| `fading` | Declining interest, fewer new creatives, “is X dead” discourse |

## Confidence (0–100)

| Band | Rule |
|------|------|
| 70–100 (high) | **≥ 2 independent source classes** (e.g. Trends + competitor ads; Reddit + web + keywords). Not two copies of the same PR. |
| 40–69 (medium) | One strong class with corroborating weak signal, or two weak classes |
| 0–39 (low) | Single thin source (one thread, one article, one ad) |

Source classes: `competitor_ads`, `google_trends`, `keywords`, `web`, `reddit`, `hn`, `bluesky`, `external_events`.

**Never promote** `emerging` → `rising` on a single Reddit thread alone.

## Brand relevance (0–100, soft)

Not a brand-health score. Heuristic alignment with:

- Products / product categories sold
- Positioning and messaging pillars
- Audience JTBD / language (when available)

| Band | Guide |
|------|-------|
| 70–100 | Directly maps to catalog or core positioning |
| 40–69 | Adjacent; stretch creative possible |
| 0–39 | Off-brand or wrong audience; prefer avoid/ignore |

## Opportunity

| value | When |
|-------|------|
| `act` | Rising/emerging, brand relevance ≥ 60, safety ok, not oversaturated |
| `watch` | Interesting but early, low confidence, or medium relevance |
| `ignore` | Low relevance, fading, or safety block |

## Brand safety

| value | When |
|-------|------|
| `ok` | Normal commercial trend |
| `caution` | Sensitive topic; needs human tone review before creative |
| `do_not_ride` | Crisis, tragedy, hate, or exploitation risk — list under safety section; do not recommend riding the spike |

Spike language (sudden volume without durable product fit) → at least `caution`.

## Competitor creative classification

| label | When |
|-------|------|
| `new` | First seen this period / newly active creatives or claims |
| `long_running` | Same hook/format/offer still active across the window |
| `none` | No paid evidence this period |

Both **new** and **long-running** must appear in the paid section when ads data exists.

## Ranking

Default **max 10** trends in the body.

Sort by approximate:

1. `opportunity == act` first
2. Then higher `brand_relevance`
3. Then higher `confidence`
4. Prefer `rising` / `emerging` over pure `peak` unless peak is newly saturated (avoid list)

## Avoid list (≤ 5)

Oversaturated, me-too peak, or fading themes the brand should **not** chase.
Each item needs a one-line why.

## Period-over-period

Compare trend names/ids to prior report payload:

| bucket | Rule |
|--------|------|
| new | Not in prior |
| strengthening | Stage/confidence up or more source classes |
| weakening | Stage/confidence down |
| dropped | In prior top list, absent now |

JSON `trend.direction`: `up` if more act/rising net; `down` if more fading/dropped; `flat` if mixed; `unknown` if no prior.
