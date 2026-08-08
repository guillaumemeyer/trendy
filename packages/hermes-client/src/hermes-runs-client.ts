/**
 * Hermes Runs client — fire-and-forget stage delegation via POST /v1/runs
 * (PRD §5.3). Pattern: create run → poll → return result.
 */

import { logger } from "@trendy/logging";

export interface HermesRunsConfig {
  baseUrl?: string;
  apiKey?: string;
  maxWaitMs?: number;
  pollIntervalMs?: number;
}

export interface HermesJobResult {
  ok: boolean;
  content: string;
  error?: string;
  runId?: string;
}

interface RunsCreateResponse {
  run_id: string;
  status: string;
}

interface RunsPollResponse {
  status: "started" | "running" | "completed" | "failed" | "cancelled";
  output?: string;
  error?: string;
}

export class HermesRunsClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly maxWaitMs: number;
  private readonly pollIntervalMs: number;

  constructor(config: HermesRunsConfig = {}) {
    this.baseUrl = (
      config.baseUrl ??
      process.env.HERMES_BASE_URL ??
      process.env.HERMES_API_BASE_URL ??
      "http://localhost:8643"
    ).replace(/\/+$/, "");
    this.apiKey = config.apiKey ?? process.env.HERMES_API_KEY ?? "";
    this.maxWaitMs = config.maxWaitMs ?? 120_000;
    this.pollIntervalMs = config.pollIntervalMs ?? 2_000;
  }

  async run(prompt: string, options?: { skills?: string[] }): Promise<HermesJobResult> {
    try {
      const runId = await this.createRun(prompt, options);
      return await this.waitForCompletion(runId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, content: "", error: msg };
    }
  }

  private async createRun(prompt: string, options?: { skills?: string[] }): Promise<string> {
    const body: Record<string, unknown> = {
      input: prompt,
      instructions:
        "You are a task executor for Trendy. Execute the task and report only the result. No commentary, no questions, no preamble.",
    };
    if (options?.skills?.length) {
      body.skills = options.skills;
    }
    const resp = await this.fetch("/v1/runs", { method: "POST", body: JSON.stringify(body) });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`Run creation failed (${resp.status}): ${text.slice(0, 200)}`);
    }
    const data = (await resp.json()) as RunsCreateResponse;
    logger.debug({ runId: data.run_id }, "Hermes run created");
    return data.run_id;
  }

  private async waitForCompletion(runId: string): Promise<HermesJobResult> {
    const deadline = Date.now() + this.maxWaitMs;

    while (Date.now() < deadline) {
      const resp = await this.fetch(`/v1/runs/${encodeURIComponent(runId)}`, { method: "GET" });
      if (!resp.ok) {
        return { ok: false, content: "", error: `Run poll failed (${resp.status})` };
      }
      const state = (await resp.json()) as RunsPollResponse;

      switch (state.status) {
        case "completed":
          return { ok: true, content: state.output ?? "", runId };
        case "failed":
          return { ok: false, content: "", error: state.error ?? "Run execution failed", runId };
        case "cancelled":
          return { ok: false, content: "", error: "Run was cancelled", runId };
        case "started":
        case "running":
          break;
        default:
          logger.warn({ runId, status: state.status }, "Hermes run in unexpected state");
      }
      await new Promise((r) => setTimeout(r, this.pollIntervalMs));
    }

    return { ok: false, content: "", error: `Run timed out after ${this.maxWaitMs}ms`, runId };
  }

  private async fetch(path: string, init: RequestInit): Promise<Response> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    return fetch(`${this.baseUrl}${path}`, { ...init, headers: { ...headers, ...init.headers } });
  }
}

const RUN_MAX_RETRIES = 2;

export async function hermesRunJobWithRetry(
  prompt: string,
  config?: HermesRunsConfig & { retries?: number; skills?: string[] },
): Promise<HermesJobResult> {
  const client = new HermesRunsClient(config);
  const maxRetries = config?.retries ?? RUN_MAX_RETRIES;

  async function attempt(remaining: number): Promise<HermesJobResult> {
    const result = await client.run(prompt, { skills: config?.skills });
    if (result.ok) return result;
    if (remaining > 0) {
      await new Promise((r) => setTimeout(r, 1000 * (maxRetries - remaining + 1)));
      return attempt(remaining - 1);
    }
    return { ok: false, content: "", error: result.error || "Hermes run failed after retries" };
  }

  return attempt(maxRetries);
}
