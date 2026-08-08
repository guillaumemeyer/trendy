/**
 * Stage executors (PRD §8): the seam between the stage runner and the agent.
 *
 * - `HermesStageExecutor` — real path: POST /v1/runs with the stage's skills,
 *   then extracts + zod-validates JSON from the run output.
 * - `FixtureStageExecutor` — deterministic path used when no XAI key is
 *   configured (graceful degradation) and in tests: returns bundled fixture
 *   documents per stage (PRD §8 fixture JSON).
 */

import { hasXaiKey } from "@trendy/config";
import { hermesRunJobWithRetry } from "@trendy/hermes-client";
import { logger } from "@trendy/logging";
import type { AgentRunStage, Trend } from "@trendy/shared";
import { buildAnalyzeFixture, buildReportFixture, buildScoreFixture } from "./fixtures.js";
import type { StageContext, StageExecution, StageExecutor } from "./types.js";

// ─── JSON extraction from agent output ───────────────────────────────────────

/**
 * Best-effort JSON object extraction from agent text output: raw JSON, a
 * fenced ```json block, or the first `{…}` span. Returns undefined when the
 * output contains no parseable object.
 */
export function extractJsonObject(text: string): unknown | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;

  try {
    return JSON.parse(trimmed);
  } catch {
    // fall through
  }

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]!.trim());
    } catch {
      // fall through
    }
  }

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      // fall through
    }
  }
  return undefined;
}

// ─── Hermes executor ─────────────────────────────────────────────────────────

export interface HermesStageExecutorOptions {
  baseUrl?: string;
  apiKey?: string;
  retries?: number;
}

export class HermesStageExecutor implements StageExecutor {
  private readonly options: HermesStageExecutorOptions;

  constructor(options: HermesStageExecutorOptions = {}) {
    this.options = options;
  }

  async run(context: StageContext): Promise<StageExecution> {
    const prompt = context.feedback
      ? `${context.prompt}\n\nYour previous output failed validation:\n${context.feedback}\n\nReturn corrected STRICT JSON only.`
      : context.prompt;
    const result = await hermesRunJobWithRetry(prompt, {
      skills: context.skills,
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      retries: this.options.retries,
    });
    if (!result.ok) {
      logger.warn({ stage: context.stage, error: result.error }, "Hermes stage run failed");
      return { ok: false, error: result.error ?? "Hermes run failed", hermesRunId: result.runId };
    }
    const data = extractJsonObject(result.content);
    if (data === undefined) {
      return {
        ok: false,
        error: "Agent output contained no parseable JSON",
        hermesRunId: result.runId,
      };
    }
    return { ok: true, data, hermesRunId: result.runId };
  }
}

// ─── Fixture executor (no XAI key / tests) ───────────────────────────────────

type FixtureBuilder = (trend: Trend) => unknown;

const FIXTURE_BUILDERS: Partial<Record<AgentRunStage, FixtureBuilder>> = {
  report: buildReportFixture,
  score: buildScoreFixture,
  analyze: buildAnalyzeFixture,
};

export class FixtureStageExecutor implements StageExecutor {
  async run(context: StageContext): Promise<StageExecution> {
    const builder = FIXTURE_BUILDERS[context.stage];
    if (!builder) {
      return { ok: false, error: `No fixture for stage '${context.stage}'` };
    }
    return { ok: true, data: builder(context.trend) };
  }
}

/**
 * Auto-select the executor: Hermes when an XAI key is configured, fixtures
 * otherwise (PRD §8 mocked-Hermes path, graceful degradation).
 */
export function createStageExecutor(
  options: { mode?: "auto" | "hermes" | "fixture"; baseUrl?: string; apiKey?: string } = {},
): StageExecutor {
  const mode = options.mode ?? "auto";
  if (mode === "fixture") return new FixtureStageExecutor();
  if (mode === "hermes" || hasXaiKey()) {
    return new HermesStageExecutor({ baseUrl: options.baseUrl, apiKey: options.apiKey });
  }
  return new FixtureStageExecutor();
}
