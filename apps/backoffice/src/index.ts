/**
 * @trendy/backoffice — Trendy back-office app (PRD §4.4, §5.1).
 */

export { handleRequest } from "./app.js";
export {
  clearSessionCookie,
  getSession,
  jsonResponse,
  sessionCookie,
  verifySessionToken,
} from "./auth.js";
export type { BackofficeContext, SettingsSnapshot, TrendFilters } from "./context.js";
export { PocketBaseBackofficeContext, toTrend } from "./context.js";
export { renderOverview, renderTrendDetail, renderTrends } from "./views.js";
