/**
 * PocketBase-backed `TrendyStore` (production). Thin typed wrapper over the
 * `@trendy/pocketbase` client; keeps the stage runner free of SDK specifics so
 * tests can substitute an in-memory store (PRD §8).
 */

import {
  getScoringWeights as configGetScoringWeights,
  getSourcesEnabled as configGetSourcesEnabled,
} from "@trendy/config";
import { getPocketBase, type RecordModel } from "@trendy/pocketbase";
import type {
  AgentRun,
  ScoringWeights,
  Signal,
  SourcesEnabled,
  Trend,
  TrendStatus,
} from "@trendy/shared";
import type { SignalUpsert, TrendyStore } from "./types.js";

/** Normalize PocketBase's space-separated date format to ISO (e.g. "2026-08-08 00:00:00.000Z"). */
export function toIso(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return undefined;
  return value.includes(" ") ? value.replace(" ", "T") : value;
}

function stripManaged<T extends Record<string, unknown>>(record: T): Record<string, unknown> {
  const { id: _id, created: _created, updated: _updated, ...rest } = record;
  return rest;
}

function toTrend(record: RecordModel): Trend {
  const data = stripManaged(record);
  return {
    ...(data as unknown as Trend),
    id: record.id,
    identification_date: toIso(data.identification_date) ?? "",
  };
}

export class PocketBaseTrendyStore implements TrendyStore {
  async upsertSignal(signal: Signal): Promise<SignalUpsert> {
    const pb = getPocketBase();
    const data = stripManaged({ ...signal });
    const existing = await pb
      .collection("signals")
      .getFullList<RecordModel>({ filter: `source_ref="${signal.source_ref}"`, requestKey: null });
    if (existing[0]) {
      const updated = await pb.collection("signals").update<RecordModel>(existing[0].id, data);
      return { record: toSignal(updated), created: false };
    }
    const created = await pb.collection("signals").create<RecordModel>(data);
    return { record: toSignal(created), created: true };
  }

  async updateSignal(id: string, data: Partial<Signal>): Promise<Signal> {
    const pb = getPocketBase();
    const updated = await pb.collection("signals").update<RecordModel>(id, stripManaged(data));
    return toSignal(updated);
  }

  async listSignalsByTrend(trendId: string): Promise<Signal[]> {
    const pb = getPocketBase();
    const records = await pb.collection("signals").getFullList<RecordModel>({
      filter: `trend="${trendId}"`,
      sort: "detected_at",
      requestKey: null,
    });
    return records.map(toSignal);
  }

  async findTrendBySlug(slug: string): Promise<Trend | undefined> {
    const pb = getPocketBase();
    const records = await pb
      .collection("trends")
      .getFullList<RecordModel>({ filter: `slug="${slug}"`, requestKey: null });
    return records[0] ? toTrend(records[0]) : undefined;
  }

  async createTrend(data: Trend): Promise<Trend> {
    const pb = getPocketBase();
    const created = await pb.collection("trends").create<RecordModel>(stripManaged(data));
    return toTrend(created);
  }

  async updateTrend(id: string, data: Partial<Trend>): Promise<Trend> {
    const pb = getPocketBase();
    const updated = await pb.collection("trends").update<RecordModel>(id, stripManaged(data));
    return toTrend(updated);
  }

  async listTrendsByStatus(status: TrendStatus): Promise<Trend[]> {
    return this.listTrendsByStatusIn([status]);
  }

  async listTrendsByStatusIn(statuses: TrendStatus[]): Promise<Trend[]> {
    const pb = getPocketBase();
    const filter = statuses.map((s) => `status="${s}"`).join(" || ");
    const records = await pb
      .collection("trends")
      .getFullList<RecordModel>({ filter, sort: "-identification_date", requestKey: null });
    return records.map(toTrend);
  }

  async createAgentRun(data: AgentRun): Promise<AgentRun> {
    const pb = getPocketBase();
    const created = await pb.collection("agent_runs").create<RecordModel>(stripManaged(data));
    return { ...(created as unknown as AgentRun), id: created.id };
  }

  getScoringWeights(): Promise<ScoringWeights> {
    return configGetScoringWeights();
  }

  getSourcesEnabled(): Promise<SourcesEnabled> {
    return configGetSourcesEnabled();
  }
}

function toSignal(record: RecordModel): Signal {
  const data = stripManaged(record);
  return {
    ...(data as unknown as Signal),
    id: record.id,
    detected_at: toIso(data.detected_at) ?? "",
  };
}
