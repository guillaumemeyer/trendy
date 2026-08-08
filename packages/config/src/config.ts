/**
 * Typed access to the environment (PRD §2.4) and PocketBase `settings`
 * records (PRD §3.2). Graceful placeholders are treated as unset.
 */

import { isUnsetOrPlaceholder, optionalEnv } from "@trendy/configuration";
import { getPocketBase } from "@trendy/pocketbase";
import {
  defaultSettings,
  type ScoringWeights,
  SETTINGS_KEYS,
  type SourcesEnabled,
} from "@trendy/shared";

export interface TrendyEnv {
  domain: string;
  pocketbaseUrl: string;
  hermesApiKey: string;
  hermesBaseUrl: string;
  xaiApiKey: string;
  serpapiApiKey: string;
  xApiKey: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  printfulApiToken: string;
  ga4PropertyId: string;
}

export function loadEnv(): TrendyEnv {
  return {
    domain: optionalEnv("TRENDY_DOMAIN_NAME", "trendy.example.com"),
    pocketbaseUrl: optionalEnv("POCKETBASE_URL", "http://localhost:8080"),
    hermesApiKey: optionalEnv("HERMES_API_KEY", ""),
    hermesBaseUrl: optionalEnv("HERMES_BASE_URL", "http://localhost:8643"),
    xaiApiKey: optionalEnv("XAI_API_KEY", ""),
    serpapiApiKey: optionalEnv("SERPAPI_API_KEY", ""),
    xApiKey: optionalEnv("X_API_KEY", ""),
    stripeSecretKey: optionalEnv("STRIPE_SECRET_KEY", ""),
    stripeWebhookSecret: optionalEnv("STRIPE_WEBHOOK_SECRET", ""),
    printfulApiToken: optionalEnv("PRINTFUL_API_TOKEN", ""),
    ga4PropertyId: optionalEnv("GA4_PROPERTY_ID", ""),
  };
}

export function hasXaiKey(): boolean {
  return !isUnsetOrPlaceholder(process.env.XAI_API_KEY);
}

// ─── Settings access ─────────────────────────────────────────────────────────

interface SettingsRecord {
  key: string;
  value: unknown;
}

async function getSetting(key: string): Promise<unknown> {
  const pb = getPocketBase();
  const records = await pb.collection("settings").getFullList<SettingsRecord>({
    filter: `key="${key}"`,
    requestKey: null,
  });
  return records[0]?.value;
}

export async function getScoringWeights(): Promise<ScoringWeights> {
  const value = await getSetting(SETTINGS_KEYS.scoringWeights);
  return (value as ScoringWeights) ?? defaultSettings()[SETTINGS_KEYS.scoringWeights];
}

export async function getSourcesEnabled(): Promise<SourcesEnabled> {
  const value = await getSetting(SETTINGS_KEYS.sourcesEnabled);
  return (value as SourcesEnabled) ?? defaultSettings()[SETTINGS_KEYS.sourcesEnabled];
}

export async function getDomain(): Promise<string> {
  const value = await getSetting(SETTINGS_KEYS.domains);
  const domains = value as { root?: string } | undefined;
  return domains?.root ?? loadEnv().domain;
}

export async function getGa4PropertyId(): Promise<string> {
  const value = await getSetting(SETTINGS_KEYS.analytics);
  const analytics = value as { ga4_property_id?: string } | undefined;
  return analytics?.ga4_property_id ?? loadEnv().ga4PropertyId;
}
