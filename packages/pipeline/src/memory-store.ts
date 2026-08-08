/**
 * In-memory `TrendyStore` — deterministic persistence seam for stage tests
 * (PRD §8: no PocketBase, no network). Mirrors the PocketBase store's
 * semantics: upsert-by-source_ref, slug uniqueness, wholesale JSON replacement
 * on update.
 */

import {
  type AgentRun,
  DEFAULT_SCORING_WEIGHTS,
  defaultSourcesEnabled,
  type ScoringWeights,
  type Signal,
  type SourcesEnabled,
  type Trend,
  type TrendStatus,
} from "@trendy/shared";
import type { SignalUpsert, TrendyStore } from "./types.js";

function clean<T extends Record<string, unknown>>(data: T): T {
  for (const key of Object.keys(data)) {
    if (data[key] === undefined) delete data[key];
  }
  return data;
}

export class MemoryStore implements TrendyStore {
  signals = new Map<string, Signal>();
  trends = new Map<string, Trend>();
  agentRuns: AgentRun[] = [];
  weights: ScoringWeights = { ...DEFAULT_SCORING_WEIGHTS };
  sources: SourcesEnabled = defaultSourcesEnabled();
  private nextId = 1;

  private id(): string {
    return `id${this.nextId++}`;
  }

  async upsertSignal(signal: Signal): Promise<SignalUpsert> {
    const existing = [...this.signals.values()].find((s) => s.source_ref === signal.source_ref);
    if (existing?.id) {
      const updated: Signal = { ...existing, ...clean({ ...signal }) };
      this.signals.set(existing.id, updated);
      return { record: updated, created: false };
    }
    const record: Signal = { ...signal, id: this.id() };
    this.signals.set(record.id!, record);
    return { record, created: true };
  }

  async updateSignal(id: string, data: Partial<Signal>): Promise<Signal> {
    const existing = this.signals.get(id);
    if (!existing) throw new Error(`MemoryStore: signal ${id} not found`);
    const updated: Signal = { ...existing, ...clean({ ...data }) };
    this.signals.set(id, updated);
    return updated;
  }

  async listSignalsByTrend(trendId: string): Promise<Signal[]> {
    return [...this.signals.values()].filter((s) => s.trend === trendId);
  }

  async findTrendBySlug(slug: string): Promise<Trend | undefined> {
    return [...this.trends.values()].find((t) => t.slug === slug);
  }

  async createTrend(data: Trend): Promise<Trend> {
    if ([...this.trends.values()].some((t) => t.slug === data.slug)) {
      throw new Error(`MemoryStore: trend slug '${data.slug}' already exists`);
    }
    const record: Trend = { ...data, id: this.id() };
    this.trends.set(record.id!, record);
    return record;
  }

  async updateTrend(id: string, data: Partial<Trend>): Promise<Trend> {
    const existing = this.trends.get(id);
    if (!existing) throw new Error(`MemoryStore: trend ${id} not found`);
    const updated: Trend = { ...existing, ...clean({ ...data }) };
    this.trends.set(id, updated);
    return updated;
  }

  async listTrendsByStatus(status: TrendStatus): Promise<Trend[]> {
    return this.listTrendsByStatusIn([status]);
  }

  async listTrendsByStatusIn(statuses: TrendStatus[]): Promise<Trend[]> {
    return [...this.trends.values()].filter((t) => statuses.includes(t.status));
  }

  async createAgentRun(data: AgentRun): Promise<AgentRun> {
    const record: AgentRun = { ...data, id: this.id() };
    this.agentRuns.push(record);
    return record;
  }

  async getScoringWeights(): Promise<ScoringWeights> {
    return { ...this.weights };
  }

  async getSourcesEnabled(): Promise<SourcesEnabled> {
    return { ...this.sources };
  }
}
