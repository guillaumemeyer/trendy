/**
 * Shared stage-run helper with retry-with-feedback (PRD §4.3 AC2): a stage
 * document that fails zod validation is retried once with the validation
 * errors as feedback; both retries failing marks the stage failed for that
 * trend (trend status unchanged).
 */

import type { AgentRunStage, Trend } from "@trendy/shared";
import type { StageExecutor } from "./types.js";

export interface ValidationOutcome {
  success: boolean;
  error?: string;
}

export interface StageAttempt {
  ok: boolean;
  data?: unknown;
  error?: string;
  hermesRunId?: string;
}

/** Human-readable zod validation errors, e.g. `report.flags: Required`. */
export function formatZodError(error: {
  issues: Array<{ path?: PropertyKey[]; message: string }>;
}): string {
  return error.issues
    .map((issue) => {
      const path = (issue.path ?? []).map(String).join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");
}

export async function runStageWithRetry(
  executor: StageExecutor,
  stage: AgentRunStage,
  trend: Trend,
  prompt: string,
  skills: string[],
  validate: (data: unknown) => ValidationOutcome,
  attempts = 2,
): Promise<StageAttempt> {
  let feedback: string | undefined;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const execution = await executor.run({ stage, trend, prompt, skills, feedback });
    if (!execution.ok) {
      feedback = execution.error ?? "Stage execution failed";
      continue;
    }
    const outcome = validate(execution.data);
    if (outcome.success) {
      return { ok: true, data: execution.data, hermesRunId: execution.hermesRunId };
    }
    feedback = outcome.error ?? "Output failed validation";
  }
  return { ok: false, error: feedback };
}
