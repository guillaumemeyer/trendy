/**
 * `external_events` source — reads the seeded events from PocketBase
 * (PRD §4.1). Tier filter: Tier 1/2 for candidate trends, Tier 3 optional.
 */

import { logger } from "@trendy/logging";
import { getPocketBase } from "@trendy/pocketbase";
import type { Signal, SignalSource } from "@trendy/shared";
import { buildSourceRef } from "@trendy/shared";

export interface ExternalEventRecord {
  id: string;
  title: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  tier?: string;
  type?: string;
  tags?: string[] | string;
}

export interface ExternalEventsOptions {
  /** Minimum tier included (default Tier 2 — Tier 3 is filler). */
  minTier?: 1 | 2 | 3;
  /** Only events that start within this many days (default 60). */
  horizonDays?: number;
}

export async function fetchExternalEventsSignals(
  options: ExternalEventsOptions = {},
): Promise<{ ok: boolean; skipped?: boolean; signals: Signal[]; error?: string }> {
  const { minTier = 2, horizonDays = 60 } = options;
  try {
    const pb = getPocketBase();
    const records = await pb.collection("external_events").getFullList<ExternalEventRecord>({
      sort: "start_date",
      requestKey: null,
    });
    const horizon = new Date(Date.now() + horizonDays * 86_400_000).toISOString();
    const now = new Date().toISOString();

    const signals: Signal[] = records
      .filter((r) => {
        const tier = Number.parseInt(String(r.tier ?? "").replace(/\D/g, ""), 10) || 3;
        if (tier > minTier) return false;
        if (r.start_date && r.start_date > horizon) return false;
        return true;
      })
      .map((r) => ({
        source: "external_events" as SignalSource,
        source_ref: buildSourceRef({ source: "external_events", title: r.title, url: r.id }),
        title: r.title,
        url: r.id,
        detected_at: now,
      }));
    logger.info({ count: signals.length }, "external_events signals fetched");
    return { ok: true, signals };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ error: msg }, "external_events fetch failed");
    return { ok: false, signals: [], error: msg };
  }
}
