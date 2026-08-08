// Trendy — seed settings (PRD §3.2, §2.4). Keys: scoring.weights,
// sources.enabled, llm.model, domains (from TRENDY_DOMAIN_NAME),
// cloudflare.*, analytics.*, search.*. Idempotent on key.

migrate((app) => {
  const collection = app.findCollectionByNameOrId("settings");

  const domain =
    (typeof process !== "undefined" && process.env && process.env.TRENDY_DOMAIN_NAME) ||
    "trendy.example.com";

  const defaults = {
    "scoring.weights": {
      velocity: 0.35,
      sensitivity: 0.25,
      competition: 0.2,
      sustainability: 0.2,
    },
    "sources.enabled": {
      google_news: true,
      serpapi_trends: true,
      x_trends: true,
      external_events: true,
    },
    "llm.model": "grok-4.5",
    domains: {
      primary: domain,
      backoffice: `backoffice.${domain}`,
      storefront: domain,
    },
    "cloudflare.account_id": "",
    "cloudflare.zone_id": "",
    "cloudflare.tunnel_id": "",
    "analytics.ga4_property_id": "",
    "analytics.gcp_project_id": "",
    "analytics.service_account_email": "",
    "search.minisearch": { fuzzy: 0.2, prefix: true },
  };

  for (const [key, value] of Object.entries(defaults)) {
    let existing = null;
    try {
      existing = app.findFirstRecordByFilter("settings", "key = {:key}", { key });
    } catch (_) {
      /* not found — create */
    }
    if (existing) continue;
    const record = new Record(collection, { key, value });
    app.save(record);
  }
});
