export const PRODUCT_NAME = "Trendy";
export const PRODUCT_DESCRIPTION =
  "Autonomous print-on-demand eCommerce platform — detects emerging trends and automatically creates, launches, and optimizes stores and products.";
export const COMPANY_NAME = "Trendy";
export const SUPPORT_EMAIL = "support@trendy.example.com";
export const EMAIL_DEFAULT_FROM = "Trendy <noreply@trendy.example.com>";
export const COPYRIGHT_YEAR = new Date().getFullYear();

/** Ports for the bun dev apps (PRD §2.2). */
export const BACKOFFICE_PORT = 3002;
export const STOREFRONT_PORT = 3001;

/** Hermes gateway default port (PRD §2.3). */
export const HERMES_PORT = 8643;
/** PocketBase default port (PRD §2.3). */
export const POCKETBASE_PORT = 8080;

/** Reserved storefront first-path segments (PRD §2.6). */
export const RESERVED_STOREFRONT_PATHS = ["/api", "/admin", "/_/", "/terms", "/privacy"] as const;

/** Printful upload path for the print file — e.g. a T-shirt front print. */
export const PRINTFUL_MOCKUP_RATE_LIMIT_MS = 6_000;
