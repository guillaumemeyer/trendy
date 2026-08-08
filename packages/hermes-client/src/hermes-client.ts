/**
 * Hermes Agent Client — OpenAI-compatible API wrapper (PRD §5.3).
 *
 * Talks to the Hermes gateway (`hermes gateway run --accept-hooks`, :8643):
 *   - `POST /v1/chat/completions` — conversational refinement (Strategy-approval chat)
 *   - `POST /v1/runs` + `GET /v1/runs/{id}` — fire-and-forget stage runs
 *   - `GET /api/jobs` — gateway cron listing
 *   - `GET /health` — liveness
 */

import { logger } from "@trendy/logging";

export interface HermesClientConfig {
  /** Base URL of the Hermes agent API (default: HERMES_BASE_URL or http://localhost:8643). */
  baseUrl?: string;
  /** Bearer token for API authentication (env: HERMES_API_KEY). */
  apiKey?: string;
  /** Model name to pass in requests (default: hermes-agent). */
  model?: string;
  /** Request timeout in milliseconds (default: 60000). */
  timeout?: number;
}

export interface HermesResponse {
  content: string;
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  ok: boolean;
  error?: string;
}

export interface HermesChatResult {
  ok: boolean;
  content: string;
  error?: string;
  usage?: HermesResponse["usage"];
}

const HERMES_MAX_RETRIES = 2;

export async function hermesChatWithRetry(
  prompt: string,
  config?: HermesClientConfig & { retries?: number; systemPrompt?: string },
): Promise<HermesChatResult> {
  const client = new HermesClient(config);
  const maxRetries = config?.retries ?? HERMES_MAX_RETRIES;

  async function attempt(remaining: number): Promise<HermesChatResult> {
    const result = await client.chat(prompt, { systemPrompt: config?.systemPrompt });
    if (result.ok) {
      return { ok: true, content: result.content, usage: result.usage };
    }
    if (remaining > 0) {
      await new Promise((r) => setTimeout(r, 1000 * (maxRetries - remaining + 1)));
      return attempt(remaining - 1);
    }
    return { ok: false, content: "", error: result.error || "Hermes agent failed after retries" };
  }

  return attempt(maxRetries);
}

export class HermesClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeout: number;

  constructor(config: HermesClientConfig = {}) {
    this.baseUrl = (
      config.baseUrl ??
      process.env.HERMES_BASE_URL ??
      process.env.HERMES_API_BASE_URL ??
      "http://localhost:8643"
    ).replace(/\/+$/, "");
    this.apiKey = config.apiKey ?? process.env.HERMES_API_KEY ?? "";
    this.model = config.model ?? "hermes-agent";
    this.timeout = config.timeout ?? 60_000;
  }

  async chat(userMessage: string, options?: { systemPrompt?: string }): Promise<HermesResponse> {
    const messages: Array<{ role: string; content: string }> = [];
    if (options?.systemPrompt) {
      messages.push({ role: "system", content: options.systemPrompt });
    }
    messages.push({ role: "user", content: userMessage });

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeout);

      const resp = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ model: this.model, messages, max_tokens: 2048 }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        const msg = `Hermes API returned ${resp.status}: ${body.slice(0, 200)}`;
        logger.error({ status: resp.status }, msg);
        return { ok: false, content: "", error: msg };
      }

      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
      };

      const content = data.choices?.[0]?.message?.content?.trim() ?? "";
      return { ok: true, content, usage: data.usage };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error({ error: msg }, "Hermes client request failed");
      return { ok: false, content: "", error: msg };
    }
  }

  /** GET /health — true when the gateway answers. */
  async isHealthy(): Promise<boolean> {
    try {
      const resp = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(5000) });
      return resp.ok;
    } catch {
      return false;
    }
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    return headers;
  }
}

let _instance: HermesClient | null = null;

export function getHermesClient(config?: HermesClientConfig): HermesClient {
  if (!_instance || config) {
    _instance = new HermesClient(config);
  }
  return _instance;
}
