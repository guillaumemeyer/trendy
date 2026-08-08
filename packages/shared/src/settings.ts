import { DEFAULT_SCORING_WEIGHTS } from "./scoring.js";
import type {
  AnalyticsSettings,
  DomainsSettings,
  ScoringWeights,
  SourcesEnabled,
} from "./schemas.js";

// ─── Settings keys & defaults (PRD §3.2 `settings`) ──────────────────────────

export const SETTINGS_KEYS = {
  scoringWeights: "scoring.weights",
  sourcesEnabled: "sources.enabled",
  llmModel: "llm.model",
  domains: "domains",
  cloudflare: "cloudflare",
  analytics: "analytics",
  search: "search",
} as const;

export interface TrendySettings {
  [SETTINGS_KEYS.scoringWeights]: ScoringWeights;
  [SETTINGS_KEYS.sourcesEnabled]: SourcesEnabled;
  [SETTINGS_KEYS.llmModel]: string;
  [SETTINGS_KEYS.domains]: DomainsSettings;
  [SETTINGS_KEYS.cloudflare]: Record<string, string>;
  [SETTINGS_KEYS.analytics]: AnalyticsSettings;
  [SETTINGS_KEYS.search]: Record<string, unknown>;
}

/** Build the default settings document (seeded by the PocketBase migration). */
export function defaultSettings(
  rootDomain = "trendy.example.com",
): TrendySettings {
  return {
    [SETTINGS_KEYS.scoringWeights]: { ...DEFAULT_SCORING_WEIGHTS },
    [SETTINGS_KEYS.sourcesEnabled]: {
      google_news: true,
      serpapi_trends: true,
      x_trends: true,
      external_events: true,
    },
    [SETTINGS_KEYS.llmModel]: "grok-4.5",
    [SETTINGS_KEYS.domains]: {
      root: rootDomain,
      backoffice: `backoffice.${rootDomain}`,
    },
    [SETTINGS_KEYS.cloudflare]: {},
    [SETTINGS_KEYS.analytics]: {
      ga4_property_id: "",
      gcp_project_id: "",
      gcp_service_account_email: "",
    },
    [SETTINGS_KEYS.search]: { engine: "minisearch" },
  };
}

/** Default enabled detection sources (PRD §4.1 degradation matrix). */
export function defaultSourcesEnabled(): SourcesEnabled {
  return { google_news: true, serpapi_trends: true, x_trends: true, external_events: true };
}
