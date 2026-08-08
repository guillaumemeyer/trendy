/**
 * Backoffice data-access seam (PRD §8): the app routes depend on
 * `BackofficeContext`, not on PocketBase directly, so route logic is
 * deterministic in tests (in-memory context) while prod uses
 * `PocketBaseBackofficeContext`.
 *
 * Auth model (PRD §1.5, §3.2): the operator logs in against PocketBase's
 * built-in `users` collection restricted to `role = super_user`; all data
 * access runs through the server-side admin credential (collections are
 * superuser-only, and the pb_hooks approval gates require a superuser).
 */

import { logger } from "@trendy/logging";
import {
  createStageExecutor,
  type M1PipelineReport,
  PocketBaseTrendyStore,
  runM1Pipeline,
  runManualEntryPipeline,
} from "@trendy/pipeline";
import { createClient, getPocketBase, open } from "@trendy/pocketbase";
import type {
  AgentRun,
  AgentRunStatus,
  ScoringWeights,
  SourcesEnabled,
  Trend,
} from "@trendy/shared";

export interface TrendFilters {
  status?: Trend["status"] | "all";
  geography?: string;
  minScore?: number;
  minSensitivity?: number;
  q?: string;
  since?: string;
  limit?: number;
}

export interface ManualTrendInput {
  title: string;
  category?: string;
  tags?: string[];
  geography?: "WW" | "local";
  geography_detail?: string;
}

export interface SettingsSnapshot {
  scoringWeights: ScoringWeights;
  sourcesEnabled: SourcesEnabled;
  domains: Record<string, string>;
  llmModel: string;
}

export interface BackofficeContext {
  authenticate(email: string, password: string): Promise<{ token: string; role: string } | null>;
  listTrends(filters: TrendFilters): Promise<Trend[]>;
  countSignals(): Promise<number>;
  getTrend(id: string): Promise<Trend | undefined>;
  approveTrend(id: string): Promise<Trend>;
  dismissTrend(id: string): Promise<Trend>;
  runDetection(): Promise<M1PipelineReport>;
  createManualTrend(input: ManualTrendInput): Promise<Trend>;
  listAgentRuns(limit?: number): Promise<AgentRun[]>;
  getSettings(): Promise<SettingsSnapshot>;
  updateSettings(patch: {
    scoringWeights?: ScoringWeights;
    sourcesEnabled?: SourcesEnabled;
  }): Promise<void>;
  listSpend(): Promise<Record<string, unknown>[]>;
  addSpend(entry: {
    channel: "meta" | "google" | "pinterest";
    date: string;
    amount_usd: number;
    store?: string;
    note?: string;
  }): Promise<Record<string, unknown>>;
}

/** Normalize PocketBase's space-separated date format to ISO. */
function toIso(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return undefined;
  return value.includes(" ") ? value.replace(" ", "T") : value;
}

/** Strip managed fields (id/created/updated) from a PB record payload. */
function stripManaged<T extends Record<string, unknown>>(record: T): Record<string, unknown> {
  const { id: _id, created: _created, updated: _updated, ...rest } = record;
  return rest;
}

export function toTrend(record: Record<string, unknown> & { id?: string }): Trend {
  const data = stripManaged(record);
  return {
    ...(data as unknown as Trend),
    id: record.id,
    identification_date: toIso(data.identification_date) ?? "",
  };
}

export class PocketBaseBackofficeContext implements BackofficeContext {
  private adminReady: Promise<unknown> | null = null;

  private admin(): Promise<void> {
    this.adminReady ??= open();
    return this.adminReady.then(() => undefined);
  }

  async authenticate(
    email: string,
    password: string,
  ): Promise<{ token: string; role: string } | null> {
    const client = createClient();
    const auth = await client.collection("users").authWithPassword(email, password);
    const role = (auth.record as { role?: string }).role ?? "";
    if (role !== "super_user") {
      logger.warn({ email }, "backoffice: login rejected — not a super_user");
      return null;
    }
    logger.info({ email }, "backoffice: super-user authenticated");
    return { token: auth.token, role };
  }

  async listTrends(filters: TrendFilters): Promise<Trend[]> {
    await this.admin();
    const pb = getPocketBase();
    const clauses: string[] = [];
    if (filters.status && filters.status !== "all") clauses.push(`status="${filters.status}"`);
    if (filters.geography) clauses.push(`geography="${filters.geography}"`);
    if (filters.minScore !== undefined) clauses.push(`total_score>=${filters.minScore}`);
    if (filters.minSensitivity !== undefined)
      clauses.push(`score_sensitivity>=${filters.minSensitivity}`);
    if (filters.since) clauses.push(`identification_date>="${filters.since}"`);
    if (filters.q) clauses.push(`title~"${filters.q}"`);
    const filter = clauses.join(" && ");
    const records = await pb.collection("trends").getFullList<Record<string, unknown>>({
      filter: filter || undefined,
      sort: "-identification_date",
      requestKey: null,
    });
    const trends = records.map(toTrend);
    return filters.limit ? trends.slice(0, filters.limit) : trends;
  }

  async countSignals(): Promise<number> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("signals").getFullList<Record<string, unknown>>({
      requestKey: null,
    });
    return records.length;
  }

  /** Resolve a trend id, accepting a raw id or a slug (route convenience). */
  private async resolveTrendId(ref: string): Promise<string | undefined> {
    const pb = getPocketBase();
    try {
      const record = await pb.collection("trends").getOne<Record<string, unknown>>(ref, {
        requestKey: null,
      });
      return (record as { id: string }).id;
    } catch {
      const records = await pb.collection("trends").getFullList<Record<string, unknown>>({
        filter: `slug="${ref}"`,
        requestKey: null,
      });
      return (records[0] as { id?: string } | undefined)?.id;
    }
  }

  async getTrend(id: string): Promise<Trend | undefined> {
    await this.admin();
    const realId = await this.resolveTrendId(id);
    if (!realId) return undefined;
    const pb = getPocketBase();
    try {
      const record = await pb.collection("trends").getOne<Record<string, unknown>>(realId, {
        requestKey: null,
      });
      return toTrend(record);
    } catch {
      return undefined;
    }
  }

  async approveTrend(id: string): Promise<Trend> {
    await this.admin();
    const realId = await this.resolveTrendId(id);
    if (!realId) throw new Error("Trend not found");
    const pb = getPocketBase();
    // pb_hooks enforces ready→approved and stamps approved_at (PRD §3.4).
    const updated = await pb
      .collection("trends")
      .update<Record<string, unknown>>(realId, { status: "approved" }, { requestKey: null });
    return toTrend(updated);
  }

  async dismissTrend(id: string): Promise<Trend> {
    await this.admin();
    const realId = await this.resolveTrendId(id);
    if (!realId) throw new Error("Trend not found");
    const pb = getPocketBase();
    const updated = await pb
      .collection("trends")
      .update<Record<string, unknown>>(realId, { status: "dismissed" }, { requestKey: null });
    return toTrend(updated);
  }

  async runDetection(): Promise<M1PipelineReport> {
    await this.admin();
    return runM1Pipeline();
  }

  async createManualTrend(input: ManualTrendInput): Promise<Trend> {
    await this.admin();
    const result = await runManualEntryPipeline(input, {
      store: new PocketBaseTrendyStore(),
      executor: createStageExecutor(),
    });
    return result.trend;
  }

  async listAgentRuns(limit = 50): Promise<AgentRun[]> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("agent_runs").getFullList<Record<string, unknown>>({
      sort: "-created",
      requestKey: null,
      perPage: limit,
    });
    return records.map((r) => ({
      ...(stripManaged(r) as unknown as AgentRun),
      id: (r as { id: string }).id,
      status: (r as { status?: AgentRunStatus }).status ?? "ok",
    }));
  }

  async getSettings(): Promise<SettingsSnapshot> {
    await this.admin();
    const pb = getPocketBase();
    const records = await pb.collection("settings").getFullList<Record<string, unknown>>({
      requestKey: null,
    });
    const byKey = new Map(records.map((r) => [r.key, r.value]));
    return {
      scoringWeights: (byKey.get("scoring.weights") ?? {}) as ScoringWeights,
      sourcesEnabled: (byKey.get("sources.enabled") ?? {}) as SourcesEnabled,
      domains: (byKey.get("domains") ?? {}) as Record<string, string>,
      llmModel: (byKey.get("llm.model") ?? "grok-4.5") as string,
    };
  }

  async updateSettings(patch: {
    scoringWeights?: ScoringWeights;
    sourcesEnabled?: SourcesEnabled;
  }): Promise<void> {
    await this.admin();
    const pb = getPocketBase();
    if (patch.scoringWeights) {
      await pb
        .collection("settings")
        .update<Record<string, unknown>>(
          (await this.settingId("scoring.weights"))!,
          { value: patch.scoringWeights },
          { requestKey: null },
        );
    }
    if (patch.sourcesEnabled) {
      await pb
        .collection("settings")
        .update<Record<string, unknown>>(
          (await this.settingId("sources.enabled"))!,
          { value: patch.sourcesEnabled },
          { requestKey: null },
        );
    }
  }

  private async settingId(key: string): Promise<string | undefined> {
    const pb = getPocketBase();
    const records = await pb.collection("settings").getFullList<Record<string, unknown>>({
      filter: `key="${key}"`,
      requestKey: null,
    });
    return (records[0] as { id?: string } | undefined)?.id;
  }

  async listSpend(): Promise<Record<string, unknown>[]> {
    await this.admin();
    const pb = getPocketBase();
    return pb.collection("spend_entries").getFullList<Record<string, unknown>>({
      sort: "-date",
      requestKey: null,
    });
  }

  async addSpend(entry: {
    channel: "meta" | "google" | "pinterest";
    date: string;
    amount_usd: number;
    store?: string;
    note?: string;
  }): Promise<Record<string, unknown>> {
    await this.admin();
    const pb = getPocketBase();
    return pb.collection("spend_entries").create<Record<string, unknown>>(entry);
  }
}
