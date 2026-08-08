/**
 * Google Analytics 4 helpers (PRD §6.3).
 *
 * One shared GA4 property for all stores; each store tracked as a custom
 * dimension (`stores.analytics.store_dimension` = store slug) via gtag.js.
 * Custom events: product_view, add_to_cart, checkout_started, purchase
 * (revenue), newsletter_subscribe, blog_view, promo_click, search_used.
 */

export const GA4_EVENTS = [
  "product_view",
  "add_to_cart",
  "checkout_started",
  "purchase",
  "newsletter_subscribe",
  "blog_view",
  "promo_click",
  "search_used",
] as const;

export type Ga4Event = (typeof GA4_EVENTS)[number];

export interface Ga4Config {
  propertyId: string;
  /** Store dimension value (the store slug). */
  storeDimension: string;
  /** Custom dimension index registered in GA4 (default 1). */
  dimensionIndex?: number;
}

/**
 * Server-side gtag.js snippet. `store_dimension` is injected as the custom
 * dimension value; every event below carries it, so one property can be
 * sliced per store.
 */
export function buildGtagSnippet(config: Ga4Config): string {
  const { propertyId, storeDimension, dimensionIndex = 1 } = config;
  if (!propertyId) {
    // No GA4 property configured — emit nothing (graceful degradation).
    return "";
  }
  return [
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${propertyId}"></script>`,
    "<script>",
    "  window.dataLayer = window.dataLayer || [];",
    "  function gtag(){dataLayer.push(arguments);}",
    `  gtag('js', new Date());`,
    `  gtag('config', '${propertyId}', { 'custom_map': { 'dimension${dimensionIndex}': 'store_dimension' } });`,
    `  gtag('set', { 'store_dimension': '${storeDimension}' });`,
    "</script>",
  ].join("\n");
}

/** Build a `gtag('event', ...)` call string for the given event + params. */
export function gtagEvent(event: Ga4Event, params: Record<string, unknown> = {}): string {
  const paramString = Object.entries(params)
    .map(([k, v]) => `'${k}': ${JSON.stringify(v)}`)
    .join(", ");
  return `gtag('event', '${event}', { ${paramString} });`;
}

/** Client-side dataLayer push helpers used by Alpine.js handlers. */
export const gtagClientHelpers = `
window.trendyTrack = function (event, params) {
  if (typeof gtag === 'function') gtag('event', event, params || {});
};
`;
