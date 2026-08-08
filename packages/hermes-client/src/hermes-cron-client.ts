/**
 * Hermes gateway cron jobs client (GET/POST /api/jobs) — PRD §4.10,
 * §5.3. The gateway owns scheduling; this client reads + seeds the jobs.
 */

export interface HermesCronJob {
  id: string;
  name: string;
  prompt: string;
  schedule: string;
  skills?: string[];
  enabled?: boolean;
  last_run?: string | null;
  next_run?: string | null;
}

export class HermesCronClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: { baseUrl?: string; apiKey?: string } = {}) {
    this.baseUrl = (
      config.baseUrl ??
      process.env.HERMES_BASE_URL ??
      process.env.HERMES_API_BASE_URL ??
      "http://localhost:8643"
    ).replace(/\/+$/, "");
    this.apiKey = config.apiKey ?? process.env.HERMES_API_KEY ?? "";
  }

  async listJobs(): Promise<HermesCronJob[]> {
    const resp = await this.fetch("/api/jobs");
    if (!resp.ok) {
      throw new Error(`GET /api/jobs failed (${resp.status})`);
    }
    const data = (await resp.json()) as { jobs: HermesCronJob[] };
    return data.jobs ?? [];
  }

  async createJob(input: {
    name: string;
    schedule: string;
    prompt: string;
    skills?: string[];
    deliver?: string;
  }): Promise<HermesCronJob> {
    const resp = await this.fetch("/api/jobs", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`POST /api/jobs failed (${resp.status}): ${text.slice(0, 200)}`);
    }
    const data = (await resp.json()) as { job: HermesCronJob };
    return data.job;
  }

  private async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    return fetch(`${this.baseUrl}${path}`, { ...init, headers: { ...headers, ...init.headers } });
  }
}
