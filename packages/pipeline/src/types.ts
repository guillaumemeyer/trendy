/**
 * Core contracts for the Hermes stage runner (PRD §9.1.4).
 *
 * The runner is split into two seams so every stage is deterministic in tests
 * (PRD §8 "mocked Hermes" + fixture JSON) without mocking the unit under test:
 *
 *   - `TrendyStore`  — persistence (PocketBase in prod, in-memory in tests).
 *   - `StageExecutor` — the agent call that produces the stage document
 *     (Hermes `/v1/runs` in prod, fixtures when no XAI key, fakes in tests).
 */

import type {
  AgentRun,
  AgentRunStage,
  ScoringWeights,
  Signal,
  SourcesEnabled,
  Trend,
  TrendStatus,
} from "@trendy/shared";

// ─── Persistence ─────────────────────────────────────────────────────────────

export interface SignalUpsert {
  record: Signal;
  created: boolean;
}

export interface TrendyStore {
  upsertSignal(signal: Signal): Promise<SignalUpsert>;
  updateSignal(id: string, data: Partial<Signal>): Promise<Signal>;
  listSignalsByTrend(trendId: string): Promise<Signal[]>;
  findTrendBySlug(slug: string): Promise<Trend | undefined>;
  createTrend(data: Trend): Promise<Trend>;
  updateTrend(id: string, data: Partial<Trend>): Promise<Trend>;
  listTrendsByStatus(status: TrendStatus): Promise<Trend[]>;
  listTrendsByStatusIn(statuses: TrendStatus[]): Promise<Trend[]>;
  createAgentRun(data: AgentRun): Promise<AgentRun>;
  getScoringWeights(): Promise<ScoringWeights>;
  getSourcesEnabled(): Promise<SourcesEnabled>;
}

// ─── Agent executor ──────────────────────────────────────────────────────────

export interface StageContext {
  stage: AgentRunStage;
  trend: Trend;
  /** Full prompt (stage-specific, embeds trend context). */
  prompt: string;
  /** Hermes skills to load for the run (PRD §4 skills). */
  skills: string[];
  /** Validation errors from a prior attempt — retry-with-feedback (PRD §4.3). */
  feedback?: string;
}

export interface StageExecution {
  ok: boolean;
  /** The agent-produced document (pre-zod-validation). */
  data?: unknown;
  error?: string;
  hermesRunId?: string;
}

export interface StageExecutor {
  run(context: StageContext): Promise<StageExecution>;
}

// ─── Stage results ───────────────────────────────────────────────────────────

export interface StageRunResult {
  ok: boolean;
  stage: AgentRunStage;
  /** Trends the stage considered. */
  processed: number;
  /** Trends that advanced to the next status. */
  succeeded: number;
  failed: string[];
  agentRunId?: string;
  error?: string;
}

export interface DetectStageResult {
  ok: boolean;
  signalsFetched: number;
  signalsNew: number;
  clusters: number;
  trendsCreated: number;
  /** Trend slugs skipped because a trend with that slug already exists. */
  trendsSkipped: number;
  degraded: string[];
  errors: Array<{ source: string; error: string }>;
  agentRunIds: string[];
}

export interface RescoreResult {
  ok: boolean;
  rescored: number;
  weights: ScoringWeights;
  error?: string;
}
