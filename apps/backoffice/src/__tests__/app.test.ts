import { describe, expect, test } from "bun:test";
import type { M1PipelineReport } from "@trendy/pipeline";
import type { AgentRun, ScoringWeights, SourcesEnabled, Trend } from "@trendy/shared";
import { handleRequest } from "../app.js";
import { sessionCookie } from "../auth.js";
import type { BackofficeContext, ManualTrendInput, TrendFilters } from "../context.js";

// ─── In-memory context (PRD §8 seam) ────────────────────────────────────────

const DEFAULT_WEIGHTS: ScoringWeights = {
  velocity: 0.35,
  sensitivity: 0.25,
  competition: 0.2,
  sustainability: 0.2,
};

function makeTrend(overrides: Partial<Trend> = {}): Trend {
  return {
    title: "pet owners holiday gift guide",
    slug: "pet-owners-holiday-gift-guide",
    category: "lifestyle",
    tags: ["pets"],
    source: "detected",
    geography: "WW",
    geography_detail: "",
    demographics: {},
    status: "ready",
    identification_date: "2026-08-08T00:00:00.000Z",
    score_velocity: 7,
    score_sensitivity: 6,
    score_competition: 5,
    score_sustainability: 6,
    total_score: 6.15,
    evaluation: {
      lifecycle: "ascending",
      potential: "standard",
      rationale: "fixture",
      velocity: { score: 7, rationale: "r" },
      sensitivity: { score: 6, rationale: "r" },
      competition: { score: 5, rationale: "r" },
      sustainability: { score: 6, rationale: "r" },
    },
    report: {
      category: "lifestyle",
      tags: ["pets"],
      signal: "s",
      issue: "i",
      interpretability: "int",
      rationale: "rat",
      sustainability: "sus",
      vibe: "v",
      flags: {
        copyright: false,
        political: false,
        adult: false,
        health: false,
        sensitivity: false,
      },
    },
    risk_factors: [],
    fast_track: false,
    ...overrides,
  };
}

function makeToken(email: string, role: string): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ email, role, exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `${header}.${payload}.sig`;
}

const SUPERUSER_TOKEN = makeToken("admin@trendy.example.com", "super_user");

class MemoryBackofficeContext implements BackofficeContext {
  trends = new Map<string, Trend>();
  agentRuns: AgentRun[] = [];
  signals = 34;
  weights: ScoringWeights = { ...DEFAULT_WEIGHTS };
  sources: SourcesEnabled = {
    google_news: true,
    serpapi_trends: true,
    x_trends: true,
    external_events: true,
  };
  spend: Record<string, unknown>[] = [];
  detectionRuns = 0;

  constructor() {
    this.trends.set("t1", makeTrend({ id: "t1" }));
    this.trends.set(
      "t2",
      makeTrend({
        id: "t2",
        title: "admin launches policy",
        slug: "admin-launches-policy",
        total_score: 7.4,
        status: "identified",
      }),
    );
  }

  async authenticate(email: string, password: string) {
    if (email === "admin@trendy.example.com" && password === "change-me-admin-password") {
      return { token: SUPERUSER_TOKEN, role: "super_user" };
    }
    return null;
  }

  async listTrends(filters: TrendFilters): Promise<Trend[]> {
    let out = [...this.trends.values()];
    if (filters.status && filters.status !== "all")
      out = out.filter((t) => t.status === filters.status);
    if (filters.geography) out = out.filter((t) => t.geography === filters.geography);
    if (filters.minScore !== undefined)
      out = out.filter((t) => (t.total_score ?? 0) >= filters.minScore!);
    if (filters.minSensitivity !== undefined)
      out = out.filter((t) => (t.score_sensitivity ?? 0) >= filters.minSensitivity!);
    if (filters.q)
      out = out.filter((t) => t.title.toLowerCase().includes(filters.q!.toLowerCase()));
    return out;
  }

  async countSignals(): Promise<number> {
    return this.signals;
  }

  async getTrend(id: string): Promise<Trend | undefined> {
    return this.trends.get(id);
  }

  private assertReady(trend: Trend): void {
    if (trend.status !== "ready") {
      throw new Error("Only `ready` trends can be approved (PRD §3.4).");
    }
  }

  async approveTrend(id: string): Promise<Trend> {
    const trend = this.trends.get(id);
    if (!trend) throw new Error("Trend not found");
    this.assertReady(trend);
    const updated = {
      ...trend,
      status: "approved" as const,
      approved_at: new Date().toISOString(),
    };
    this.trends.set(id, updated);
    return updated;
  }

  async dismissTrend(id: string): Promise<Trend> {
    const trend = this.trends.get(id);
    if (!trend) throw new Error("Trend not found");
    this.assertReady(trend);
    const updated = {
      ...trend,
      status: "dismissed" as const,
      dismissed_at: new Date().toISOString(),
    };
    this.trends.set(id, updated);
    return updated;
  }

  async runDetection(): Promise<M1PipelineReport> {
    this.detectionRuns += 1;
    return {
      detect: {
        ok: true,
        signalsFetched: 34,
        signalsNew: 0,
        clusters: 0,
        trendsCreated: 0,
        trendsSkipped: 0,
        degraded: ["serpapi_trends"],
        errors: [],
        agentRunIds: [],
      },
      report: { ok: true, stage: "report", processed: 0, succeeded: 0, failed: [] },
      score: { ok: true, stage: "score", processed: 0, succeeded: 0, failed: [] },
      analyze: { ok: true, stage: "analyze", processed: 0, succeeded: 0, failed: [] },
    };
  }

  async createManualTrend(input: ManualTrendInput): Promise<Trend> {
    const slug = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const trend = makeTrend({
      id: "manual-1",
      title: input.title,
      slug,
      source: "manual",
      status: "ready",
      category: input.category ?? "",
      tags: input.tags ?? [],
      geography: input.geography ?? "WW",
    });
    this.trends.set("manual-1", trend);
    return trend;
  }

  async listAgentRuns(limit = 50): Promise<AgentRun[]> {
    return this.agentRuns.slice(0, limit);
  }

  async getSettings() {
    return {
      scoringWeights: this.weights,
      sourcesEnabled: this.sources,
      domains: { primary: "trendy.example.com", backoffice: "backoffice.trendy.example.com" },
      llmModel: "grok-4.5",
    };
  }

  async updateSettings(patch: {
    scoringWeights?: ScoringWeights;
    sourcesEnabled?: SourcesEnabled;
  }): Promise<void> {
    if (patch.scoringWeights) this.weights = { ...patch.scoringWeights };
    if (patch.sourcesEnabled) this.sources = { ...patch.sourcesEnabled };
  }

  async listSpend(): Promise<Record<string, unknown>[]> {
    return this.spend;
  }

  async addSpend(entry: Record<string, unknown>): Promise<Record<string, unknown>> {
    const created = { id: `sp-${this.spend.length + 1}`, ...entry };
    this.spend.push(created);
    return created;
  }
}

function authedHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { cookie: sessionCookie(SUPERUSER_TOKEN).split(";")[0]!, ...extra };
}

describe("back-office routes (PRD §5.1)", () => {
  test("login page renders for anonymous visitors", async () => {
    const res = await handleRequest(
      new Request("http://localhost/"),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toContain("Super-user login");
  });

  test("login rejects bad credentials", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "admin@trendy.example.com", password: "wrong" }),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(401);
  });

  test("login accepts a super_user and sets the session cookie", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "admin@trendy.example.com",
          password: "change-me-admin-password",
        }),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("trendy_session=");
    expect(await res.json()).toEqual({ ok: true, email: "admin@trendy.example.com" });
  });

  test("JSON API is auth-gated", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(new Request("http://localhost/api/trends"), ctx);
    expect(res.status).toBe(401);
  });

  test("trends page requires auth and redirects to /login", async () => {
    const res = await handleRequest(
      new Request("http://localhost/trends"),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("/login");
  });

  test("GET /api/trends lists trends for an authenticated session", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: Trend[] };
    expect(body.items).toHaveLength(2);
    expect(body.items.map((t) => t.slug)).toContain("pet-owners-holiday-gift-guide");
  });

  test("GET /api/trends applies filters", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends?status=identified", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    const body = (await res.json()) as { items: Trend[] };
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.slug).toBe("admin-launches-policy");
  });

  test("POST /api/trends creates a manual trend through the pipeline", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ title: "Cozy Reading Nook Essentials", category: "home" }),
      }),
      ctx,
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { trend: Trend };
    expect(body.trend.source).toBe("manual");
    expect(body.trend.status).toBe("ready");
    expect(ctx.trends.has("manual-1")).toBe(true);
  });

  test("POST /api/trends requires a title", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({}),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(400);
  });

  test("approve action advances a ready trend to approved", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1/action", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "approve" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { trend: Trend };
    expect(body.trend.status).toBe("approved");
    expect(ctx.trends.get("t1")?.status).toBe("approved");
  });

  test("approve is rejected for non-ready trends (PRD §3.4 gate)", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t2/action", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "approve" }),
      }),
      ctx,
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("Only `ready` trends");
    expect(ctx.trends.get("t2")?.status).toBe("identified");
  });

  test("dismiss action moves a ready trend to dismissed", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1/action", {
        method: "POST",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ action: "dismiss" }),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { trend: Trend }).trend.status).toBe("dismissed");
  });

  test("trend detail page renders report, scores and risk", async () => {
    const res = await handleRequest(
      new Request("http://localhost/trends/t1", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("pet owners holiday gift guide");
    expect(html).toContain("6.15"); // total_score
    expect(html).toContain("Risk");
  });

  test("GET /api/trends/:id returns the trend as JSON", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { trend: Trend }).trend.slug).toBe(
      "pet-owners-holiday-gift-guide",
    );
  });

  test("PATCH /api/trends/:id approves via status body", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/trends/t1", {
        method: "PATCH",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ status: "approved" }),
      }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { trend: Trend }).trend.status).toBe("approved");
  });

  test("POST /api/pipeline/run triggers detection", async () => {
    const ctx = new MemoryBackofficeContext();
    const res = await handleRequest(
      new Request("http://localhost/api/pipeline/run", {
        method: "POST",
        headers: authedHeaders(),
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(ctx.detectionRuns).toBe(1);
    expect((await res.json()) as object).toMatchObject({ detect: { trends_created: 0 } });
  });

  test("settings are readable and updatable", async () => {
    const ctx = new MemoryBackofficeContext();
    const getRes = await handleRequest(
      new Request("http://localhost/api/settings", { headers: authedHeaders() }),
      ctx,
    );
    expect(getRes.status).toBe(200);
    const before = (await getRes.json()) as { settings: { scoringWeights: ScoringWeights } };
    expect(before.settings.scoringWeights.velocity).toBe(0.35);

    const putRes = await handleRequest(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: authedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({
          scoringWeights: {
            velocity: 0.5,
            sensitivity: 0.2,
            competition: 0.15,
            sustainability: 0.15,
          },
        }),
      }),
      ctx,
    );
    expect(putRes.status).toBe(200);
    expect(ctx.weights.velocity).toBe(0.5);
  });

  test("GET /api/agent-runs returns the audit trail", async () => {
    const ctx = new MemoryBackofficeContext();
    ctx.agentRuns = [
      { id: "r1", stage: "detect", status: "ok", output: {}, duration_ms: 5 },
      { id: "r2", stage: "report", status: "ok", output: {}, duration_ms: 7 },
    ];
    const res = await handleRequest(
      new Request("http://localhost/api/agent-runs", { headers: authedHeaders() }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { items: AgentRun[] }).items).toHaveLength(2);
  });

  test("unknown routes 404", async () => {
    const res = await handleRequest(
      new Request("http://localhost/api/nope", { headers: authedHeaders() }),
      new MemoryBackofficeContext(),
    );
    expect(res.status).toBe(404);
  });
});
