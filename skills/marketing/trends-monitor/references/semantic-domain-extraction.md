# Semantic domain extraction

Build a **brand-specific** watchlist before any external scan. Another brand in
the same industry must get a **different** seed set (swap test).

## Inputs (priority)

1. `brand_strategy` — category, positioning, alternatives, differentiated capabilities
2. `audience_discovery` — segments, JTBD, language bank phrases
3. `brand_messaging` — pillars, claims, campaigns language
4. **Fallback:** `brand_dna` — industry, products, tone
5. Soft: `brand_pipeline_report`, `competition_identification` (competitor names for contrast only)

## Required extractions

### Products and product categories (mandatory section)

From DNA / strategy / site-derived notes in the loaded docs, list:

| Field | Rule |
|-------|------|
| `products[]` | Concrete products or lines the brand sells (names as documented) |
| `product_categories[]` | Category taxonomy (e.g. “serum”, “moisturizer”, “bundles”) |
| `category_primary` | One primary market category string |
| `category_adjacent[]` | Optional adjacencies customers cross-shop |

If docs are thin: mark `products_confidence: low` and expand only from explicit
quotes — never invent SKUs.

### Geo (infer from brand)

Signals (in order):

1. Explicit markets in strategy / about / shipping copy in brand docs
2. Currency, phone locale, TLD (`.co.uk`, `.de`), “ships to”
3. HQ / “based in” language
4. Audience geo if audience_discovery states it

Output:

```json
{
  "geo_primary": "US",
  "geo_markets": ["US"],
  "geo_confidence": "high|medium|low",
  "geo_evidence": ["…"]
}
```

If unresolved: default `US` (or single strongest signal) and add a data_gap.

## Watchlist shape (`watchlist.json`)

```json
{
  "brand_name": "",
  "category_primary": "",
  "products": [],
  "product_categories": [],
  "domains": [
    {
      "id": "barrier-repair",
      "label": "Barrier repair skincare",
      "rationale": "Tied to product X and audience JTBD Y",
      "seed_queries": []
    }
  ],
  "seed_queries": [],
  "exclude_queries": [],
  "competitor_names": [],
  "subreddit_seeds": [],
  "geo_primary": "US",
  "geo_markets": ["US"],
  "geo_confidence": "medium",
  "max_trends": 10
}
```

### Domain count

- **5–12** domains
- Each domain must cite which product, category, audience, or positioning pillar it serves
- Prefer customer language from audience_discovery when present

### Seed queries

- **10–20** total across domains
- Mix: product terms, category terms, problem language, format/cultural terms
- Exclude pure branded vanity queries from “emerging” detection (own brand name
  alone is not an emerging market trend)

### Communities (optional seeds)

From audience docs or category norms: 3–8 subreddits or forums. Do not invent
dead communities; if unknown, leave empty and use keyword Reddit search only.

## Anti-patterns

- Generic domains (“digital transformation”, “sustainability”) with no brand link
- Domains that only track competitors’ brand names without category substance
- Skipping products/categories because “category is enough”
