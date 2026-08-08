/**
 * Back-office pages — eta-rendered HTML (Tailwind + daisyUI + Alpine.js,
 * PRD §5.1). Server-rendered from PocketBase data; Alpine drives the
 * Dismiss/Approve actions via the JSON API.
 */

import type { AgentRun, Trend } from "@trendy/shared";
import { Eta } from "eta";
import type { SettingsSnapshot, TrendFilters } from "./context.js";

const eta = new Eta({ autoEscape: true, useWith: true });

const LAYOUT = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><%= it.title %> — Trendy back-office</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://cdn.jsdelivr.net/npm/daisyui@4/dist/full.min.css" rel="stylesheet" type="text/css">
  <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
</head>
<body class="bg-base-200 min-h-screen">
  <div class="navbar bg-base-100 shadow-sm">
    <div class="flex-1">
      <a href="/" class="btn btn-ghost text-xl font-bold">Trendy</a>
      <span class="text-xs uppercase tracking-wider text-base-content/50">back-office</span>
    </div>
    <div class="flex-none gap-1">
      <a href="/trends" class="btn btn-ghost btn-sm">Trends</a>
      <a href="/trends/new" class="btn btn-ghost btn-sm">Manual entry</a>
      <a href="/settings" class="btn btn-ghost btn-sm">Settings</a>
      <a href="/agent-runs" class="btn btn-ghost btn-sm">Agent runs</a>
      <form method="post" action="/api/auth/logout" class="inline">
        <button class="btn btn-ghost btn-sm">Log out</button>
      </form>
    </div>
  </div>
  <main class="p-4 max-w-6xl mx-auto">
    <%~ it.body %>
  </main>
</body>
</html>`;

const LOGIN = `<div class="hero min-h-[60vh]">
  <div class="card w-96 bg-base-100 shadow-xl">
    <div class="card-body">
      <h2 class="card-title">Trendy back-office</h2>
      <p class="text-sm text-base-content/60">Super-user login (PocketBase <code>users</code>, role <code>super_user</code>).</p>
      <form method="post" action="/api/auth/login" class="form-control gap-2">
        <input class="input input-bordered" type="email" name="email" placeholder="email" required autofocus>
        <input class="input input-bordered" type="password" name="password" placeholder="password" required>
        <button class="btn btn-primary" type="submit">Log in</button>
      </form>
      <% if (it.error) { %><div class="alert alert-error text-sm mt-2"><%= it.error %></div><% } %>
    </div>
  </div>
</div>`;

const OVERVIEW = `<h1 class="text-2xl font-bold mb-4">Overview</h1>
<div class="stats shadow mb-6">
  <div class="stat"><div class="stat-title">Ready</div><div class="stat-value text-lg"><%= it.ready %></div></div>
  <div class="stat"><div class="stat-title">Approved</div><div class="stat-value text-lg"><%= it.approved %></div></div>
  <div class="stat"><div class="stat-title">Dismissed</div><div class="stat-value text-lg"><%= it.dismissed %></div></div>
  <div class="stat"><div class="stat-title">In pipeline</div><div class="stat-value text-lg"><%= it.inPipeline %></div></div>
  <div class="stat"><div class="stat-title">Signals</div><div class="stat-value text-lg"><%= it.signals %></div></div>
</div>
<div class="flex gap-2 mb-6">
  <button class="btn btn-primary" x-data x-on:click="fetch('/api/pipeline/run', {method:'POST'}).then(r=>r.json()).then(j=>{alert('Detection run: '+j.detect.trends_created+' new trends'); location.reload();})">Run detection now</button>
  <a href="/trends/new" class="btn btn-outline">Manual trend entry</a>
</div>
<h2 class="text-xl font-bold mb-3">Top trends by score</h2>
<div class="grid grid-cols-1 md:grid-cols-2 gap-3">
  <% for (const t of it.top) { %>
  <a href="/trends/<%= t.id %>" class="card bg-base-100 shadow-sm hover:shadow">
    <div class="card-body p-4">
      <div class="flex justify-between">
        <span class="font-semibold truncate"><%= t.title %></span>
        <span class="badge badge-primary"><%= t.total_score ?? "—" %></span>
      </div>
      <div class="flex gap-1 text-xs text-base-content/60">
        <span class="badge badge-ghost"><%= t.status %></span>
        <span class="badge badge-ghost">risk <%= t.risk_score ?? "—" %></span>
        <% if (t.fast_track) { %><span class="badge badge-warning">fast track</span><% } %>
      </div>
    </div>
  </a>
  <% } %>
</div>`;

const TRENDS = `<h1 class="text-2xl font-bold mb-4">Trends review</h1>
<form method="get" action="/trends" class="flex flex-wrap gap-2 mb-4 items-end">
  <label class="form-control"><span class="label-text text-xs">Status</span>
    <select name="status" class="select select-bordered select-sm">
      <option value="all">all</option>
      <% for (const s of it.statuses) { %><option value="<%= s %>" <%= s === it.filters.status ? "selected" : "" %>><%= s %></option><% } %>
    </select></label>
  <label class="form-control"><span class="label-text text-xs">Geography</span>
    <select name="geography" class="select select-bordered select-sm">
      <option value="">all</option>
      <option value="WW" <%= it.filters.geography === "WW" ? "selected" : "" %>>WW</option>
      <option value="local" <%= it.filters.geography === "local" ? "selected" : "" %>>local</option>
    </select></label>
  <label class="form-control"><span class="label-text text-xs">Min score</span>
    <input class="input input-bordered input-sm w-20" type="number" name="minScore" min="0" max="10" step="0.1" value="<%= it.filters.minScore ?? "" %>"></label>
  <label class="form-control"><span class="label-text text-xs">Search</span>
    <input class="input input-bordered input-sm w-48" type="text" name="q" value="<%= it.filters.q ?? "" %>" placeholder="title…"></label>
  <button class="btn btn-sm" type="submit">Filter</button>
  <a class="btn btn-sm btn-ghost" href="/trends">Reset</a>
</form>
<% if (it.cloud.length) { %>
<div class="mb-4">
  <h3 class="text-xs uppercase tracking-wider text-base-content/50 mb-1">Categories (weight = count, color = avg sensitivity)</h3>
  <div class="flex flex-wrap gap-1">
    <% for (const c of it.cloud) { %>
    <a href="/trends?q=<%= encodeURIComponent(c.category) %>" class="badge" style="font-size:<%= Math.min(1.4, 0.7 + c.count * 0.12) %>rem; background:hsla(<%= 200 - c.avgSensitivity * 20 %>,70%,80%,0.7)"><%= c.category || "uncategorized" %> ×<%= c.count %></a>
    <% } %>
  </div>
</div>
<% } %>
<div class="overflow-x-auto">
  <table class="table table-sm">
    <thead><tr>
      <th>Title</th><th>Status</th><th>Score</th><th>Risk</th><th>Category</th><th>Detected</th><th class="text-right">Actions</th>
    </tr></thead>
    <tbody>
      <% for (const t of it.trends) { %>
      <tr>
        <td><a class="link link-primary" href="/trends/<%= t.id %>"><%= t.title %></a></td>
        <td><span class="badge badge-ghost"><%= t.status %></span></td>
        <td><%= t.total_score ?? "—" %></td>
        <td><%= t.risk_score ?? "—" %></td>
        <td><%= t.category || "—" %></td>
        <td class="text-xs"><%= t.identification_date?.slice(0, 16).replace("T", " ") %></td>
        <td class="text-right whitespace-nowrap">
          <% if (t.status === "ready") { %>
          <button class="btn btn-success btn-xs" x-data x-on:click="fetch('/api/trends/<%= t.id %>/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'approve'})}).then(r=>r.json()).then(j=>{if(j.error){alert(j.error)}else{location.reload()}})">Approve</button>
          <button class="btn btn-error btn-xs" x-data x-on:click="fetch('/api/trends/<%= t.id %>/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'dismiss'})}).then(r=>r.json()).then(j=>{if(j.error){alert(j.error)}else{location.reload()}})">Dismiss</button>
          <% } else { %><span class="text-xs text-base-content/40">—</span><% } %>
        </td>
      </tr>
      <% } %>
      <% if (!it.trends.length) { %><tr><td colspan="7" class="text-center text-base-content/50 py-6">No trends match.</td></tr><% } %>
    </tbody>
  </table>
</div>`;

const TREND_DETAIL = `<a href="/trends" class="link text-sm mb-3 inline-block">← back to trends</a>
<div class="flex justify-between items-start gap-4 mb-4">
  <div>
    <h1 class="text-2xl font-bold"><%= it.trend.title %></h1>
    <div class="flex gap-1 mt-2">
      <span class="badge badge-primary"><%= it.trend.status %></span>
      <span class="badge badge-ghost"><%= it.trend.slug %></span>
      <span class="badge badge-ghost">source: <%= it.trend.source %></span>
      <% if (it.trend.fast_track) { %><span class="badge badge-warning">fast track</span><% } %>
    </div>
  </div>
  <div class="flex gap-2">
    <% if (it.trend.status === "ready") { %>
    <button class="btn btn-success" x-data x-on:click="fetch('/api/trends/<%= it.trend.id %>/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'approve'})}).then(r=>r.json()).then(j=>j.error?alert(j.error):location.reload())">Approve</button>
    <button class="btn btn-error" x-data x-on:click="fetch('/api/trends/<%= it.trend.id %>/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'dismiss'})}).then(r=>r.json()).then(j=>j.error?alert(j.error):location.reload())">Dismiss</button>
    <% } %>
  </div>
</div>
<div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h2 class="card-title text-base">Scores</h2>
      <% for (const [label, key] of [["Velocity","score_velocity"],["Sensitivity","score_sensitivity"],["Competition","score_competition"],["Sustainability","score_sustainability"]]) { %>
      <div class="flex justify-between text-sm"><span><%= label %></span><span><%= it.trend[key] ?? "—" %></span></div>
      <% } %>
      <div class="divider my-1"></div>
      <div class="flex justify-between font-semibold"><span>Total</span><span><%= it.trend.total_score ?? "—" %></span></div>
    </div>
  </div>
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h2 class="card-title text-base">Risk</h2>
      <div class="flex justify-between text-sm"><span>Global</span><span class="<%= (it.trend.risk_score ?? 0) >= 7 ? "text-error font-bold" : "" %>"><%= it.trend.risk_score ?? "—" %></span></div>
      <% for (const [label, key] of [["Copyright","risk_copyright"],["Political","risk_political"],["Adult","risk_adult"],["Health","risk_health"],["Sensitivity","risk_sensitivity"]]) { %>
      <div class="flex justify-between text-sm"><span><%= label %></span><span><%= it.trend[key] ?? "—" %></span></div>
      <% } %>
      <% if (it.trend.risk_factors?.length) { %>
      <ul class="list-disc list-inside text-xs mt-2">
        <% for (const f of it.trend.risk_factors) { %><li><%= f.factor %> — <%= f.severity %>: <%= f.mitigation %></li><% } %>
      </ul>
      <% } %>
    </div>
  </div>
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h2 class="card-title text-base">Evaluation</h2>
      <% if (it.trend.evaluation) { %>
      <p class="text-xs"><%= it.trend.evaluation.rationale %></p>
      <div class="divider my-1"></div>
      <% for (const dim of ["velocity","sensitivity","competition","sustainability"]) { %>
      <div class="text-xs mb-1"><b><%= dim %></b>: <%= it.trend.evaluation[dim]?.score ?? "—" %> — <%= it.trend.evaluation[dim]?.rationale ?? "" %></div>
      <% } %>
      <div class="text-xs mt-1"><b>Lifecycle</b>: <%= it.trend.evaluation.lifecycle %> · <b>Potential</b>: <%= it.trend.evaluation.potential %></div>
      <% } else { %><p class="text-xs text-base-content/50">No evaluation yet.</p><% } %>
    </div>
  </div>
</div>
<div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h2 class="card-title text-base">Report</h2>
      <% if (it.trend.report) { %>
      <dl class="text-sm space-y-1">
        <dt class="font-semibold">Signal</dt><dd><%= it.trend.report.signal %></dd>
        <dt class="font-semibold">Issue</dt><dd><%= it.trend.report.issue %></dd>
        <dt class="font-semibold">Vibe</dt><dd><%= it.trend.report.vibe %></dd>
        <dt class="font-semibold">Rationale</dt><dd><%= it.trend.report.rationale %></dd>
        <dt class="font-semibold">Flags</dt><dd><%= JSON.stringify(it.trend.report.flags) %></dd>
      </dl>
      <% } else { %><p class="text-xs text-base-content/50">No report yet.</p><% } %>
    </div>
  </div>
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h2 class="card-title text-base">Analysis</h2>
      <% if (it.trend.analysis) { %>
      <p class="text-xs mb-1"><b>Market:</b> <%= it.trend.analysis.market?.method ?? "" %></p>
      <div class="text-xs"><b>Geo targets:</b> <%= (it.trend.analysis.geo_targets ?? []).join(", ") || "—" %></div>
      <div class="text-xs"><b>Channels:</b> <%= (it.trend.analysis.channel_targets ?? []).join(", ") || "—" %></div>
      <div class="text-xs mt-1"><b>GTM:</b>
        <ul class="list-disc list-inside">
          <% for (const g of it.trend.analysis.gtm_recommendations ?? []) { %><li><%= g %></li><% } %>
        </ul>
      </div>
      <div class="text-xs mt-1"><b>Personas:</b>
        <ul class="list-disc list-inside">
          <% for (const p of it.trend.analysis.personas ?? []) { %><li><%= p.name %> — <%= p.description %></li><% } %>
        </ul>
      </div>
      <% } else { %><p class="text-xs text-base-content/50">No analysis yet.</p><% } %>
    </div>
  </div>
</div>
<div class="card bg-base-100 shadow-sm mt-4">
  <div class="card-body">
    <h2 class="card-title text-base">Agent runs</h2>
    <table class="table table-xs">
      <thead><tr><th>Stage</th><th>Status</th><th>Run id</th><th>Duration</th><th>Output</th></tr></thead>
      <tbody>
        <% for (const r of it.runs) { %>
        <tr>
          <td><%= r.stage %></td>
          <td><span class="badge badge-ghost"><%= r.status %></span></td>
          <td class="text-xs"><%= r.hermes_run_id || "—" %></td>
          <td class="text-xs"><%= r.duration_ms ?? "—" %>ms</td>
          <td class="text-xs max-w-xs truncate"><%= JSON.stringify(r.output ?? {}) %></td>
        </tr>
        <% } %>
      </tbody>
    </table>
  </div>
</div>`;

const MANUAL_ENTRY = `<h1 class="text-2xl font-bold mb-4">Manual trend entry</h1>
<p class="text-sm text-base-content/60 mb-4">Creates a trend and runs it through report → score → analyze (PRD §4.1 AC4).</p>
<form method="post" action="/api/trends" class="card bg-base-100 shadow-sm max-w-xl">
  <div class="card-body gap-3">
    <label class="form-control"><span class="label-text">Title *</span>
      <input class="input input-bordered" type="text" name="title" required placeholder="e.g. Personalized pet portraits"></label>
    <label class="form-control"><span class="label-text">Category</span>
      <input class="input input-bordered" type="text" name="category" placeholder="lifestyle"></label>
    <label class="form-control"><span class="label-text">Tags (comma separated)</span>
      <input class="input input-bordered" type="text" name="tags" placeholder="pets, gifts"></label>
    <label class="form-control"><span class="label-text">Geography</span>
      <select class="select select-bordered" name="geography">
        <option value="WW">WW</option>
        <option value="local">local</option>
      </select></label>
    <button class="btn btn-primary" type="submit">Create & run pipeline</button>
  </div>
</form>
<% if (it.result) { %>
<div class="alert alert-success mt-4 max-w-xl">
  Created <a class="link" href="/trends/<%= it.result.id %>"><%= it.result.title %></a> → status <b><%= it.result.status %></b> (score <%= it.result.total_score ?? "—" %>, risk <%= it.result.risk_score ?? "—" %>).
</div>
<% } %>`;

const SETTINGS = `<h1 class="text-2xl font-bold mb-4">Settings</h1>
<form method="post" action="/api/settings" class="card bg-base-100 shadow-sm max-w-xl">
  <div class="card-body gap-3">
    <h2 class="card-title text-base">Scoring weights (PRD §4.2)</h2>
    <div class="grid grid-cols-2 gap-3">
      <% for (const w of ["velocity","sensitivity","competition","sustainability"]) { %>
      <label class="form-control"><span class="label-text text-xs"><%= w %></span>
        <input class="input input-bordered input-sm" type="number" name="<%= w %>" min="0" max="1" step="0.05" value="<%= it.settings.scoringWeights[w] ?? 0 %>"></label>
      <% } %>
    </div>
    <h2 class="card-title text-base mt-2">Sources enabled</h2>
    <div class="flex gap-4">
      <% for (const s of ["google_news","serpapi_trends","x_trends","external_events"]) { %>
      <label class="label cursor-pointer gap-2 text-sm">
        <input type="checkbox" class="checkbox checkbox-sm" name="<%= s %>" <%= it.settings.sourcesEnabled[s] ? "checked" : "" %>>
        <span><%= s %></span>
      </label>
      <% } %>
    </div>
    <button class="btn btn-primary" type="submit">Save</button>
    <p class="text-xs text-base-content/50">Domains: <%= it.settings.domains.primary ?? "" %> (stores at /&lt;slug&gt;, back-office at backoffice.&lt;domain&gt;). Model: <%= it.settings.llmModel %>.</p>
  </div>
</form>
<% if (it.saved) { %><div class="alert alert-success mt-4 max-w-xl">Settings saved.</div><% } %>`;

const AGENT_RUNS = `<h1 class="text-2xl font-bold mb-4">Agent runs (audit trail)</h1>
<div class="overflow-x-auto">
  <table class="table table-sm">
    <thead><tr><th>Created</th><th>Stage</th><th>Status</th><th>Trend</th><th>Hermes run</th><th>Duration</th><th>Output</th><th>Error</th></tr></thead>
    <tbody>
      <% for (const r of it.runs) { %>
      <tr>
        <td class="text-xs"><%= r.created ?? "—" %></td>
        <td><%= r.stage %></td>
        <td><span class="badge badge-ghost"><%= r.status %></span></td>
        <td class="text-xs"><%= r.trend ?? "—" %></td>
        <td class="text-xs"><%= r.hermes_run_id || "—" %></td>
        <td class="text-xs"><%= r.duration_ms ?? "—" %>ms</td>
        <td class="text-xs max-w-xs truncate"><%= JSON.stringify(r.output ?? {}) %></td>
        <td class="text-xs max-w-xs truncate"><%= r.error ?? "" %></td>
      </tr>
      <% } %>
    </tbody>
  </table>
</div>`;

export function renderLayout(title: string, body: string): string {
  return eta.renderString(LAYOUT, { title, body });
}

export function renderLogin(error?: string): string {
  return renderLayout("Log in", eta.renderString(LOGIN, { error: error ?? "" }));
}

export interface OverviewData {
  ready: number;
  approved: number;
  dismissed: number;
  inPipeline: number;
  signals: number;
  top: Array<{
    id?: string;
    title: string;
    total_score?: number;
    risk_score?: number;
    status: string;
    fast_track: boolean;
  }>;
}

export function renderOverview(data: OverviewData): string {
  return renderLayout("Overview", eta.renderString(OVERVIEW, data));
}

export function renderTrends(
  trends: Trend[],
  filters: TrendFilters,
  cloud: Array<{ category: string; count: number; avgSensitivity: number }>,
): string {
  const statuses = [
    "all",
    "identified",
    "reported",
    "scored",
    "analyzed",
    "ready",
    "approved",
    "dismissed",
  ];
  return renderLayout(
    "Trends review",
    eta.renderString(TRENDS, { trends, filters, cloud, statuses }),
  );
}

export function renderTrendDetail(trend: Trend, runs: AgentRun[]): string {
  return renderLayout(`Trend — ${trend.title}`, eta.renderString(TREND_DETAIL, { trend, runs }));
}

export function renderManualEntry(result?: Trend): string {
  return renderLayout("Manual entry", eta.renderString(MANUAL_ENTRY, { result: result ?? null }));
}

export function renderSettings(settings: SettingsSnapshot, saved = false): string {
  return renderLayout("Settings", eta.renderString(SETTINGS, { settings, saved }));
}

export function renderAgentRuns(runs: AgentRun[]): string {
  return renderLayout("Agent runs", eta.renderString(AGENT_RUNS, { runs }));
}

/** Build the category tag cloud: weight by count, color by avg sensitivity (PRD §4.4). */
export function buildTagCloud(
  trends: Trend[],
): Array<{ category: string; count: number; avgSensitivity: number }> {
  const groups = new Map<string, { count: number; sensitivitySum: number }>();
  for (const t of trends) {
    const cat = t.category || "";
    const entry = groups.get(cat) ?? { count: 0, sensitivitySum: 0 };
    entry.count += 1;
    entry.sensitivitySum += t.score_sensitivity ?? 0;
    groups.set(cat, entry);
  }
  return [...groups.entries()]
    .map(([category, g]) => ({
      category,
      count: g.count,
      avgSensitivity: g.count > 0 ? g.sensitivitySum / g.count : 0,
    }))
    .sort((a, b) => b.count - a.count);
}
