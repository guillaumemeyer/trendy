/**
 * Back-office HTTP application (PRD §5.1). One testable `handleRequest`
 * entry point: pages are eta-rendered, JSON routes back the API, and the
 * login gate is the PocketBase `users` collection (role `super_user`).
 */

import { logger } from "@trendy/logging";
import type { Trend } from "@trendy/shared";
import {
  clearSessionCookie,
  errorResponse,
  getSession,
  jsonResponse,
  sessionCookie,
} from "./auth.js";
import type { BackofficeContext, TrendFilters } from "./context.js";
import {
  buildTagCloud,
  renderAgentRuns,
  renderLogin,
  renderManualEntry,
  renderOrders,
  renderOverview,
  renderRefreshProposals,
  renderSettings,
  renderStoreDetail,
  renderStores,
  renderTrendDetail,
  renderTrends,
} from "./views.js";

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return (await request.json()) as Record<string, unknown>;
  }
  const form = await request.formData();
  const out: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) out[key] = value;
  return out;
}

export async function handleRequest(request: Request, ctx: BackofficeContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const session = getSession(request);

  // ── Auth ────────────────────────────────────────────────────────────────
  if (path === "/api/auth/login" && method === "POST") {
    const body = await readBody(request);
    const email = String(body.email ?? "").trim();
    const password = String(body.password ?? "");
    if (!email || !password) return errorResponse("email and password are required", 400);
    try {
      const auth = await ctx.authenticate(email, password);
      if (!auth) return errorResponse("Not a super-user or bad credentials", 401);
      return jsonResponse({ ok: true, email }, 200, { "set-cookie": sessionCookie(auth.token) });
    } catch {
      return errorResponse("Not a super-user or bad credentials", 401);
    }
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const isJson = (request.headers.get("content-type") ?? "").includes("application/json");
    if (isJson) return jsonResponse({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
    return new Response(null, {
      status: 302,
      headers: { location: "/login", "set-cookie": clearSessionCookie() },
    });
  }

  if (path === "/login" && method === "GET") {
    if (session) return new Response(null, { status: 302, headers: { location: "/" } });
    const error = url.searchParams.get("error") ?? undefined;
    return htmlResponse(renderLogin(error));
  }

  // ── Public pages ────────────────────────────────────────────────────────
  if (path === "/" && method === "GET") {
    if (!session) return htmlResponse(renderLogin());
    const all = await ctx.listTrends({ status: "all" });
    const counts = { ready: 0, approved: 0, dismissed: 0, inPipeline: 0 };
    for (const t of all) {
      if (t.status === "ready") counts.ready += 1;
      else if (t.status === "approved") counts.approved += 1;
      else if (t.status === "dismissed") counts.dismissed += 1;
      else counts.inPipeline += 1;
    }
    const top = [...all]
      .sort((a, b) => (b.total_score ?? -1) - (a.total_score ?? -1))
      .slice(0, 5)
      .map((t) => ({
        id: t.id ?? t.slug,
        title: t.title,
        total_score: t.total_score,
        risk_score: t.risk_score,
        status: t.status,
        fast_track: t.fast_track,
      }));
    return htmlResponse(renderOverview({ ...counts, signals: await ctx.countSignals(), top }));
  }

  // ── Auth-gated pages ────────────────────────────────────────────────────
  if (path === "/trends" && method === "GET") {
    if (!session) return redirectLogin(url);
    const filters = parseTrendFilters(url);
    const trends = await ctx.listTrends(filters);
    return htmlResponse(renderTrends(trends, filters, buildTagCloud(trends)));
  }

  if (path === "/stores" && method === "GET") {
    if (!session) return redirectLogin(url);
    const status = (url.searchParams.get("status") ?? "all") as
      | "all"
      | "strategy_review"
      | "building"
      | "store_review"
      | "live";
    return htmlResponse(renderStores(await ctx.listStores(status), status));
  }

  if (path === "/refresh-proposals" && method === "GET") {
    if (!session) return redirectLogin(url);
    return htmlResponse(renderRefreshProposals(await ctx.listRefreshProposals(100)));
  }

  if (path === "/orders" && method === "GET") {
    if (!session) return redirectLogin(url);
    return htmlResponse(renderOrders(await ctx.listOrders(100)));
  }

  if (path === "/trends/new" && method === "GET") {
    if (!session) return redirectLogin(url);
    return htmlResponse(renderManualEntry());
  }

  if (path === "/settings" && method === "GET") {
    if (!session) return redirectLogin(url);
    return htmlResponse(renderSettings(await ctx.getSettings()));
  }

  if (path === "/agent-runs" && method === "GET") {
    if (!session) return redirectLogin(url);
    return htmlResponse(renderAgentRuns(await ctx.listAgentRuns(100)));
  }

  const trendMatch = path.match(/^\/trends\/([^/]+)$/);
  if (trendMatch && method === "GET") {
    if (!session) return redirectLogin(url);
    const trend = await ctx.getTrend(trendMatch[1]!);
    if (!trend) return errorResponse("Trend not found", 404);
    const runs = await ctx.listAgentRuns(100);
    const trendRuns = runs.filter((r) => r.trend === trend.id || r.trend === trend.slug);
    return htmlResponse(renderTrendDetail(trend, trendRuns));
  }

  const storeMatch = path.match(/^\/stores\/([^/]+)$/);
  if (storeMatch && method === "GET") {
    if (!session) return redirectLogin(url);
    const store = await ctx.getStore(storeMatch[1]!);
    if (!store) return errorResponse("Store not found", 404);
    const [products, posts, runs] = await Promise.all([
      ctx.listProductsByStore(store.id!),
      ctx.listBlogPostsByStore(store.id!),
      ctx.listAgentRuns(100),
    ]);
    const storeRuns = runs.filter((r) => r.store === store.id || r.store === store.slug);
    const trend = await ctx.getTrend(store.trend);
    return htmlResponse(renderStoreDetail(store, { trend, products, posts, runs: storeRuns }));
  }

  // ── JSON API (auth-gated) ───────────────────────────────────────────────
  if (method !== "POST" && method !== "GET" && method !== "PUT" && method !== "PATCH") {
    return errorResponse("Method not allowed", 405);
  }
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401);

  if (path === "/api/trends" && method === "GET") {
    return jsonResponse({ items: await ctx.listTrends(parseTrendFilters(url)) });
  }

  if (path === "/api/trends" && method === "POST") {
    const body = await readBody(request);
    const title = String(body.title ?? "").trim();
    if (!title) return errorResponse("title is required", 400);
    try {
      const trend = await ctx.createManualTrend({
        title,
        category: body.category ? String(body.category) : undefined,
        tags:
          typeof body.tags === "string"
            ? (body.tags as string)
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
        geography: body.geography === "local" ? "local" : "WW",
        geography_detail: body.geography_detail ? String(body.geography_detail) : undefined,
      });
      logger.info({ slug: trend.slug, status: trend.status }, "backoffice: manual trend created");
      return jsonResponse({ trend }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Manual trend creation failed";
      return errorResponse(message, 400);
    }
  }

  const apiTrendMatch = path.match(/^\/api\/trends\/([^/]+)$/);
  if (apiTrendMatch) {
    const id = apiTrendMatch[1]!;
    if (method === "GET") {
      const trend = await ctx.getTrend(id);
      if (!trend) return errorResponse("Trend not found", 404);
      return jsonResponse({ trend });
    }
    if (method === "PATCH") {
      const body = await readBody(request);
      const status = body.status;
      try {
        const trend =
          status === "approved"
            ? await ctx.approveTrend(id)
            : status === "dismissed"
              ? await ctx.dismissTrend(id)
              : null;
        if (!trend) return errorResponse("status must be 'approved' or 'dismissed'", 400);
        return jsonResponse({ trend });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Transition rejected";
        return errorResponse(message, 400);
      }
    }
    return errorResponse("Method not allowed", 405);
  }

  const actionMatch = path.match(/^\/api\/trends\/([^/]+)\/action$/);
  if (actionMatch && method === "POST") {
    const id = actionMatch[1]!;
    const body = await readBody(request);
    const action = String(body.action ?? "");
    try {
      const trend =
        action === "approve"
          ? await ctx.approveTrend(id)
          : action === "dismiss"
            ? await ctx.dismissTrend(id)
            : null;
      if (!trend) return errorResponse("action must be 'approve' or 'dismiss'", 400);
      return jsonResponse({ trend });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Transition rejected";
      return errorResponse(message, 400);
    }
  }

  if (path === "/api/pipeline/run" && method === "POST") {
    const report = await ctx.runDetection();
    return jsonResponse({
      detect: report.detect
        ? {
            signals_fetched: report.detect.signalsFetched,
            signals_new: report.detect.signalsNew,
            trends_created: report.detect.trendsCreated,
            degraded: report.detect.degraded,
          }
        : null,
      report: report.report.succeeded,
      score: report.score.succeeded,
      analyze: report.analyze.succeeded,
    });
  }

  // ── M2: strategy for an approved trend (PRD §4.5) ────────────────────────
  const strategyMatch = path.match(/^\/api\/trends\/([^/]+)\/strategy$/);
  if (strategyMatch && method === "POST") {
    try {
      const report = await ctx.runStrategyForTrend(strategyMatch[1]!);
      return jsonResponse(
        {
          store: report.store,
          skipped: report.skipped,
          products: report.products,
          blogPosts: report.blogPosts,
          concepts: report.concepts,
          stages: report.stages,
        },
        report.skipped ? 200 : 201,
      );
    } catch (error) {
      return errorResponse(
        error instanceof Error ? error.message : "Strategy generation failed",
        400,
      );
    }
  }

  // ── M2: stores (PRD §4.5–§4.7) ───────────────────────────────────────────
  if (path === "/api/stores" && method === "GET") {
    return jsonResponse({ items: await ctx.listStores() });
  }

  const storeActionMatch = path.match(/^\/api\/stores\/([^/]+)\/strategy$/);
  if (storeActionMatch && method === "POST") {
    const id = storeActionMatch[1]!;
    const body = await readBody(request);
    const action = String(body.action ?? "");
    try {
      if (action === "select_variant") {
        const variant = String(body.variant ?? "");
        if (!variant) return errorResponse("variant is required", 400);
        return jsonResponse({ store: await ctx.selectBrandVariant(id, variant) });
      }
      if (action === "approve") {
        return jsonResponse({ store: await ctx.approveStrategy(id) });
      }
      return errorResponse("action must be 'select_variant' or 'approve'", 400);
    } catch (error) {
      return errorResponse(
        error instanceof Error ? error.message : "Store strategy action failed",
        400,
      );
    }
  }

  const chatMatch = path.match(/^\/api\/stores\/([^/]+)\/chat$/);
  if (chatMatch && method === "POST") {
    const body = await readBody(request);
    const message = String(body.message ?? "").trim();
    if (!message) return errorResponse("message is required", 400);
    try {
      const result = await ctx.chatRefinement(chatMatch[1]!, message);
      return jsonResponse({
        reply: result.reply,
        store: result.store,
        rerunStages: result.rerunStages,
      });
    } catch (error) {
      return errorResponse(error instanceof Error ? error.message : "Chat refinement failed", 400);
    }
  }

  const reviewMatch = path.match(/^\/api\/stores\/([^/]+)\/review$/);
  if (reviewMatch && method === "POST") {
    const id = reviewMatch[1]!;
    const body = await readBody(request);
    const action = String(body.action ?? "");
    try {
      if (action === "build") {
        const report = await ctx.runBuild(id);
        return jsonResponse({
          store: report.store,
          products: report.products,
          blogPosts: report.blogPosts,
          searchIndex: report.searchIndex,
        });
      }
      if (action === "approve_live") {
        const report = await ctx.approveLive(id);
        return jsonResponse({ store: report.store, actions: report.actions });
      }
      return errorResponse("action must be 'build' or 'approve_live'", 400);
    } catch (error) {
      return errorResponse(
        error instanceof Error ? error.message : "Store review action failed",
        400,
      );
    }
  }

  // ── M2: orders + operate (PRD §4.8, §4.10) ───────────────────────────────
  if (path === "/api/orders" && method === "GET") {
    return jsonResponse({ items: await ctx.listOrders(100) });
  }

  if (path === "/api/refresh-proposals" && method === "GET") {
    return jsonResponse({ items: await ctx.listRefreshProposals(100) });
  }

  const proposalMatch = path.match(/^\/api\/refresh-proposals\/([^/]+)$/);
  if (proposalMatch && method === "PATCH") {
    const body = await readBody(request);
    const status = String(body.status ?? "");
    try {
      const proposal =
        status === "approved"
          ? await ctx.approveRefreshProposal(proposalMatch[1]!)
          : status === "dismissed"
            ? await ctx.dismissRefreshProposal(proposalMatch[1]!)
            : null;
      if (!proposal) return errorResponse("status must be 'approved' or 'dismissed'", 400);
      return jsonResponse({ proposal });
    } catch (error) {
      return errorResponse(
        error instanceof Error ? error.message : "Proposal transition rejected",
        400,
      );
    }
  }

  if (path === "/api/operate/reassess" && method === "POST") {
    return jsonResponse(await ctx.runReassessment());
  }

  if (path === "/api/operate/outcome-loop" && method === "POST") {
    return jsonResponse(await ctx.runOutcomeLoop());
  }

  if (path === "/api/agent-runs" && method === "GET") {
    return jsonResponse({ items: await ctx.listAgentRuns(100) });
  }

  if (path === "/api/settings" && (method === "GET" || method === "PUT" || method === "POST")) {
    if (method === "GET") {
      return jsonResponse({ settings: await ctx.getSettings() });
    }
    const body = await readBody(request);
    try {
      await ctx.updateSettings({
        scoringWeights: parseScoringWeights(body),
        sourcesEnabled: parseSourcesEnabled(body),
      });
      const wantsHtml = (request.headers.get("accept") ?? "").includes("text/html");
      if (wantsHtml) {
        return new Response(null, { status: 302, headers: { location: "/settings?saved=1" } });
      }
      return jsonResponse({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Settings update failed";
      return errorResponse(message, 400);
    }
  }

  if (path === "/api/spend" && method === "GET") {
    return jsonResponse({ items: await ctx.listSpend() });
  }

  if (path === "/api/spend" && method === "POST") {
    const body = await readBody(request);
    const amount = Number(body.amount_usd ?? body.amount ?? NaN);
    const channel =
      body.channel === "meta" || body.channel === "google" || body.channel === "pinterest"
        ? body.channel
        : null;
    if (!channel) return errorResponse("channel must be meta|google|pinterest", 400);
    if (!Number.isFinite(amount) || amount <= 0)
      return errorResponse("amount_usd must be positive", 400);
    const entry = await ctx.addSpend({
      channel,
      date: String(body.date ?? new Date().toISOString().slice(0, 10)),
      amount_usd: amount,
      store: body.store ? String(body.store) : undefined,
      note: body.note ? String(body.note) : undefined,
    });
    return jsonResponse({ entry }, 201);
  }

  return errorResponse(`Not found: ${method} ${path}`, 404);
}

function num(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null) return fallback;
  return value === true || value === "true" || value === "on" || value === "1";
}

/** Parse scoring weights from a form post (flat keys) or JSON ({scoringWeights}). */
function parseScoringWeights(body: Record<string, unknown>): {
  velocity: number;
  sensitivity: number;
  competition: number;
  sustainability: number;
} {
  const w = (body.scoringWeights ?? body) as Record<string, unknown>;
  return {
    velocity: num(w.velocity, 0.35),
    sensitivity: num(w.sensitivity, 0.25),
    competition: num(w.competition, 0.2),
    sustainability: num(w.sustainability, 0.2),
  };
}

/** Parse enabled sources from a form post (flat keys) or JSON ({sourcesEnabled}). */
function parseSourcesEnabled(body: Record<string, unknown>): {
  google_news: boolean;
  serpapi_trends: boolean;
  x_trends: boolean;
  external_events: boolean;
} {
  const s = (body.sourcesEnabled ?? body) as Record<string, unknown>;
  return {
    google_news: bool(s.google_news, true),
    serpapi_trends: bool(s.serpapi_trends, true),
    x_trends: bool(s.x_trends, true),
    external_events: bool(s.external_events, true),
  };
}

function parseTrendFilters(url: URL): TrendFilters {
  const filters: TrendFilters = {};
  const status = url.searchParams.get("status");
  if (status && status !== "all") filters.status = status as Trend["status"];
  const geography = url.searchParams.get("geography");
  if (geography) filters.geography = geography;
  const minScore = Number(url.searchParams.get("minScore"));
  if (Number.isFinite(minScore)) filters.minScore = minScore;
  const minSensitivity = Number(url.searchParams.get("minSensitivity"));
  if (Number.isFinite(minSensitivity)) filters.minSensitivity = minSensitivity;
  const q = url.searchParams.get("q");
  if (q) filters.q = q;
  const since = url.searchParams.get("since");
  if (since) filters.since = since;
  const limit = Number(url.searchParams.get("limit"));
  if (Number.isFinite(limit) && limit > 0) filters.limit = limit;
  return filters;
}

function redirectLogin(url: URL): Response {
  const next = encodeURIComponent(url.pathname + url.search);
  return new Response(null, { status: 302, headers: { location: `/login?next=${next}` } });
}

function htmlResponse(html: string): Response {
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
