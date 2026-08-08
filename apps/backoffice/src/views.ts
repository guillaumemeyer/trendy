/**
 * Back-office pages — eta-rendered HTML (Tailwind + daisyUI + Alpine.js,
 * PRD §5.1). Server-rendered from PocketBase data; Alpine drives the
 * Dismiss/Approve actions via the JSON API.
 */

import type {
  AgentRun,
  BlogPost,
  Order,
  Product,
  RefreshProposal,
  Store,
  Trend,
} from "@trendy/shared";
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
      <a href="/stores" class="btn btn-ghost btn-sm">Stores</a>
      <a href="/refresh-proposals" class="btn btn-ghost btn-sm">Refresh proposals</a>
      <a href="/orders" class="btn btn-ghost btn-sm">Orders</a>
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
      <form method="post" action="/api/auth/login" class="form-control gap-2" id="login-form">
        <input class="input input-bordered" type="email" name="email" placeholder="email" required autofocus>
        <input class="input input-bordered" type="password" name="password" placeholder="password" required>
        <button class="btn btn-primary" type="submit">Log in</button>
      </form>
      <div id="login-error" class="alert alert-error text-sm mt-2 hidden"></div>
      <% if (it.error) { %><div class="alert alert-error text-sm mt-2"><%= it.error %></div><% } %>
      <script>
        document.getElementById("login-form").addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const form = ev.currentTarget;
          const errBox = document.getElementById("login-error");
          const res = await fetch(form.action, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email: form.email.value, password: form.password.value }),
          });
          if (res.ok) { window.location.href = "/"; return; }
          errBox.classList.remove("hidden");
          errBox.textContent = "Invalid credentials — not a super-user or bad password.";
        });
      </script>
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
    <% if (it.trend.status === "approved") { %>
    <button class="btn btn-primary" x-data x-on:click="fetch('/api/trends/<%= it.trend.id %>/strategy',{method:'POST'}).then(r=>r.json()).then(j=>{if(j.error){alert(j.error)}else{location.href='/stores/'+j.store.id}})">Generate store</button>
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

// ─── M2: stores / strategy / review / operate (PRD §4.5–§4.10) ──────────────

const STORE_STATUS_FILTERS = [
  "all",
  "strategy_review",
  "building",
  "store_review",
  "live",
  "paused",
  "archived",
] as const;

const STORES = `<h1 class="text-2xl font-bold mb-4">Stores</h1>
<form method="get" action="/stores" class="flex flex-wrap gap-2 mb-4 items-end">
  <label class="form-control"><span class="label-text text-xs">Status</span>
    <select name="status" class="select select-bordered select-sm">
      <% for (const s of it.statuses) { %><option value="<%= s %>" <%= s === it.status ? "selected" : "" %>><%= s %></option><% } %>
    </select></label>
  <button class="btn btn-sm" type="submit">Filter</button>
  <a class="btn btn-sm btn-ghost" href="/stores">Reset</a>
</form>
<div class="overflow-x-auto">
  <table class="table table-sm">
    <thead><tr><th>Name</th><th>Slug</th><th>Status</th><th>Brand variant</th><th>Tone</th><th>Products</th><th class="text-right">Open</th></tr></thead>
    <tbody>
      <% for (const s of it.stores) { %>
      <tr>
        <td class="font-semibold"><%= s.name %></td>
        <td class="text-xs"><%= s.slug %></td>
        <td><span class="badge badge-ghost"><%= s.status %></span></td>
        <td class="text-xs"><%= s.selection?.brand_variant || "—" %></td>
        <td class="text-xs"><%= s.tone || "—" %></td>
        <td class="text-xs"><%= s.printful?.product_ids?.length ?? 0 %></td>
        <td class="text-right"><a class="btn btn-xs btn-outline" href="/stores/<%= s.id %>">Review</a></td>
      </tr>
      <% } %>
      <% if (!it.stores.length) { %><tr><td colspan="7" class="text-center text-base-content/50 py-6">No stores yet — approve a trend, then "Generate store" from the trend detail page.</td></tr><% } %>
    </tbody>
  </table>
</div>`;

const STORE_DETAIL = `<a href="/stores" class="link text-sm mb-3 inline-block">← back to stores</a>
<div class="flex justify-between items-start gap-4 mb-4">
  <div>
    <h1 class="text-2xl font-bold"><%= it.store.name %></h1>
    <div class="flex gap-1 mt-2 flex-wrap">
      <span class="badge badge-primary"><%= it.store.status %></span>
      <span class="badge badge-ghost"><%= it.store.slug %></span>
      <% if (it.store.selection?.brand_variant) { %><span class="badge badge-ghost">variant: <%= it.store.selection.brand_variant %></span><% } %>
      <% if (it.store.tone) { %><span class="badge badge-ghost">tone: <%= it.store.tone %></span><% } %>
      <% if (it.store.urls?.domain) { %><a class="badge badge-outline" href="http://<%= it.store.urls.domain %>" target="_blank" rel="noopener"><%= it.store.urls.domain %></a><% } %>
    </div>
    <% if (it.trend) { %>
    <div class="text-xs text-base-content/60 mt-1">Trend: <a class="link" href="/trends/<%= it.trend.id %>"><%= it.trend.title %></a> (score <%= it.trend.total_score ?? "—" %>, risk <%= it.trend.risk_score ?? "—" %>)</div>
    <% } %>
  </div>
  <div class="flex gap-2 flex-wrap justify-end">
    <% if (it.store.status === "strategy_review") { %>
    <button class="btn btn-success btn-sm" x-data x-on:click="fetch('/api/stores/<%= it.store.id %>/strategy',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'approve'})}).then(r=>r.json()).then(j=>j.error?alert(j.error):location.reload())">Approve strategy → building</button>
    <% } %>
    <% if (it.store.status === "building") { %>
    <button class="btn btn-primary btn-sm" x-data x-on:click="fetch('/api/stores/<%= it.store.id %>/review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'build'})}).then(r=>r.json()).then(j=>j.error?alert(j.error):location.reload())">Build → store review</button>
    <% } %>
    <% if (it.store.status === "store_review") { %>
    <button class="btn btn-success btn-sm" x-data x-on:click="fetch('/api/stores/<%= it.store.id %>/review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'approve_live'})}).then(r=>r.json()).then(j=>{if(j.error){alert(j.error)}else{alert('Live. Actions: '+j.actions.map(a=>a.action+'='+(a.ok?'ok':'fail')).join(', ')); location.reload();}})">Approve live</button>
    <% } %>
  </div>
</div>
<div class="card bg-base-100 shadow-sm mb-4">
  <div class="card-body p-4">
    <h2 class="card-title text-base">Store config</h2>
    <dl class="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
      <div><dt class="text-base-content/50">slug_path</dt><dd><%= it.store.urls?.slug_path || "—" %></dd></div>
      <div><dt class="text-base-content/50">domain</dt><dd><%= it.store.urls?.domain || "—" %></dd></div>
      <div><dt class="text-base-content/50">tunnel_route_id</dt><dd><%= it.store.urls?.tunnel_route_id || "—" %></dd></div>
      <div><dt class="text-base-content/50">GA4 dimension</dt><dd><%= it.store.analytics?.store_dimension || "—" %></dd></div>
      <div><dt class="text-base-content/50">Events</dt><dd><%= (it.store.analytics?.events ?? []).join(", ") || "—" %></dd></div>
      <div><dt class="text-base-content/50">Cart UI</dt><dd><%= it.store.checkout?.cart_ui ? "on" : "off" %></dd></div>
      <div><dt class="text-base-content/50">Stripe</dt><dd><%= it.store.checkout?.stripe_keys?.publishable || "—" %></dd></div>
      <div><dt class="text-base-content/50">Printful synced</dt><dd><%= it.store.printful?.synced_at || "—" %> (<%= it.store.printful?.product_ids?.length ?? 0 %> ids)</dd></div>
    </dl>
  </div>
</div>
<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h2 class="card-title text-base">Brand variants (3 generated)</h2>
      <div class="grid grid-cols-1 gap-3">
        <% for (const v of it.store.branding?.variants ?? []) { %>
        <div class="border rounded-lg p-3 <%= v.slug === it.store.selection?.brand_variant ? "border-primary ring-1 ring-primary" : "" %>">
          <div class="flex items-center gap-2">
            <span class="font-semibold"><%= v.name %></span>
            <span class="badge badge-ghost text-xs"><%= v.tone %></span>
          </div>
          <div class="flex gap-1 mt-2">
            <% for (const c of v.colors) { %><span class="w-5 h-5 rounded-full border border-base-300" style="background:<%= c %>"></span><% } %>
          </div>
          <p class="text-xs text-base-content/60 mt-2 line-clamp-3"><%= v.design_md %></p>
          <button class="btn btn-xs mt-2 <%= v.slug === it.store.selection?.brand_variant ? "btn-primary" : "btn-outline" %>" x-data x-on:click="fetch('/api/stores/<%= it.store.id %>/strategy',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'select_variant',variant:'<%= v.slug %>'})}).then(r=>r.json()).then(j=>j.error?alert(j.error):location.reload())"><%= v.slug === it.store.selection?.brand_variant ? "Selected" : "Select" %></button>
        </div>
        <% } %>
      </div>
    </div>
  </div>
  <div class="card bg-base-100 shadow-sm">
    <div class="card-body">
      <h2 class="card-title text-base">Concept assets (<%= it.store.selection?.asset_ids?.length ?? 0 %>)</h2>
      <div class="grid grid-cols-3 md:grid-cols-4 gap-2">
        <% for (const url of it.store.selection?.asset_ids ?? []) { %>
        <img src="<%= url %>" class="rounded-md aspect-square object-cover border border-base-300" loading="lazy" alt="concept asset">
        <% } %>
      </div>
    </div>
  </div>
</div>
<div class="card bg-base-100 shadow-sm mt-4">
  <div class="card-body">
    <h2 class="card-title text-base">Products (<%= it.products.length %>)</h2>
    <div class="overflow-x-auto">
      <table class="table table-xs">
        <thead><tr><th></th><th>Name</th><th>Type</th><th>Price</th><th>Compare at</th><th>Status</th><th>Sync id</th><th>Mockup</th></tr></thead>
        <tbody>
          <% for (const p of it.products) { %>
          <tr>
            <td><% const thumb = p.printful?.mockup_url || p.printful?.preview_url || p.mockups?.[0]; if (thumb) { %><img class="w-10 h-10 rounded object-cover" src="<%= thumb %>" loading="lazy"><% } %></td>
            <td class="font-semibold"><%= p.name %></td>
            <td><%= p.type %></td>
            <td>$<%= (p.pricing?.base ?? 0).toFixed(2) %></td>
            <td class="text-xs"><%= p.pricing?.compare_at ? "$" + p.pricing.compare_at.toFixed(2) : "—" %></td>
            <td><span class="badge badge-ghost"><%= p.status %></span></td>
            <td class="text-xs"><%= p.printful?.sync_id ?? "—" %></td>
            <td class="text-xs"><%= p.printful?.mockup_url ? "hd" : p.printful?.preview_url ? "preview" : "—" %></td>
          </tr>
          <% } %>
          <% if (!it.products.length) { %><tr><td colspan="8" class="text-center text-base-content/50 py-4">No products yet.</td></tr><% } %>
        </tbody>
      </table>
    </div>
  </div>
</div>
<div class="card bg-base-100 shadow-sm mt-4">
  <div class="card-body">
    <h2 class="card-title text-base">Blog drafts (<%= it.posts.length %>)</h2>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <% for (const b of it.posts) { %>
      <div class="border rounded-lg p-3">
        <div class="flex justify-between gap-2">
          <span class="font-semibold text-sm"><%= b.title %></span>
          <span class="badge badge-ghost text-xs shrink-0"><%= b.status %></span>
        </div>
        <div class="text-xs text-base-content/60 mt-1"><%= b.seo?.title || b.slug %></div>
        <% const ill = b.seo?.illustration || b.illustration; if (ill) { %><img class="w-full h-24 object-cover rounded mt-2" src="<%= ill %>" loading="lazy"><% } %>
      </div>
      <% } %>
      <% if (!it.posts.length) { %><p class="text-center text-base-content/50 py-4 col-span-2">No blog posts yet.</p><% } %>
    </div>
  </div>
</div>
<div class="card bg-base-100 shadow-sm mt-4">
  <div class="card-body">
    <h2 class="card-title text-base">Chat refinement (PRD §4.5 AC4)</h2>
    <div x-data="{ message: '', reply: '', busy: false }">
      <div class="flex gap-2">
        <input class="input input-bordered input-sm flex-1" type="text" x-model="message" placeholder="e.g. Make the copy more playful and target pet owners">
        <button class="btn btn-sm btn-primary" x-bind:disabled="busy || !message.trim()" x-on:click="busy=true; fetch('/api/stores/<%= it.store.id %>/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message})}).then(r=>r.json()).then(j=>{reply=j.reply || j.error || ''; busy=false; if(!j.error){setTimeout(()=>location.reload(), 600)}})">Refine</button>
      </div>
      <p class="text-xs text-base-content/50 mt-1">Appends the feedback to the store refinements and reruns brand/assets/products/site/copy stages.</p>
      <div x-show="reply" class="alert alert-info text-sm mt-2" x-text="reply"></div>
    </div>
    <% if (it.store.refinements?.length) { %>
    <div class="divider my-2"></div>
    <div class="text-xs space-y-1">
      <% for (const r of it.store.refinements) { %>
      <div class="border-l-2 border-primary pl-2"><b><%= r.stage %></b> · <%= r.chat_feedback %> <span class="text-base-content/40">(<%= r.at %>)</span></div>
      <% } %>
    </div>
    <% } %>
  </div>
</div>
<div class="card bg-base-100 shadow-sm mt-4">
  <div class="card-body">
    <h2 class="card-title text-base">Agent runs (<%= it.runs.length %>)</h2>
    <div class="overflow-x-auto">
      <table class="table table-xs">
        <thead><tr><th>Stage</th><th>Status</th><th>Run id</th><th>Duration</th><th>Feedback</th><th>Output</th></tr></thead>
        <tbody>
          <% for (const r of it.runs) { %>
          <tr>
            <td><%= r.stage %></td>
            <td><span class="badge badge-ghost"><%= r.status %></span></td>
            <td class="text-xs"><%= r.hermes_run_id || "—" %></td>
            <td class="text-xs"><%= r.duration_ms ?? "—" %>ms</td>
            <td class="text-xs max-w-xs truncate"><%= r.feedback || "" %></td>
            <td class="text-xs max-w-xs truncate"><%= JSON.stringify(r.output ?? {}) %></td>
          </tr>
          <% } %>
        </tbody>
      </table>
    </div>
  </div>
</div>`;

const REFRESH_PROPOSALS = `<h1 class="text-2xl font-bold mb-4">Refresh proposals (suggest-only)</h1>
<div class="flex gap-2 mb-4">
  <button class="btn btn-primary btn-sm" x-data x-on:click="fetch('/api/operate/reassess',{method:'POST'}).then(r=>r.json()).then(j=>{if(j.error){alert(j.error)}else{alert('Reassessment: '+j.proposals+' proposals for '+j.stores+' stores (skipped '+j.skipped+')'); location.reload();}})">Run weekly reassessment</button>
  <button class="btn btn-outline btn-sm" x-data x-on:click="fetch('/api/operate/outcome-loop',{method:'POST'}).then(r=>r.json()).then(j=>{if(j.error){alert(j.error)}else{alert('Recalibration suggestion written (converting '+j.evidence.converting+', non-converting '+j.evidence.nonConverting+')'); location.reload();}})">Run outcome loop</button>
</div>
<% for (const p of it.proposals) { %>
<div class="card bg-base-100 shadow-sm mb-3">
  <div class="card-body p-4">
    <div class="flex justify-between items-start gap-2">
      <div>
        <h2 class="font-semibold">Store <a class="link" href="/stores/<%= p.store %>"><%= p.store %></a> · week <span class="badge badge-ghost"><%= p.period %></span></h2>
        <div class="text-xs text-base-content/60 mt-1">
          total score <%= p.trend_evolution?.total_score ?? "—" %> · risk <%= p.trend_evolution?.risk_score ?? "—" %> · lifecycle delta <%= p.trend_evolution?.lifecycle_delta || "—" %>
          · kpi deltas <%= JSON.stringify(p.trend_evolution?.kpi_deltas ?? {}) %>
        </div>
      </div>
      <div class="flex gap-1 shrink-0">
        <span class="badge <%= p.status === "proposed" ? "badge-warning" : p.status === "approved" ? "badge-info" : p.status === "applied" ? "badge-success" : "badge-ghost" %>"><%= p.status %></span>
        <% if (p.status === "proposed") { %>
        <button class="btn btn-success btn-xs" x-data x-on:click="fetch('/api/refresh-proposals/<%= p.id %>',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({status:'approved'})}).then(r=>r.json()).then(j=>j.error?alert(j.error):location.reload())">Approve</button>
        <button class="btn btn-error btn-xs" x-data x-on:click="fetch('/api/refresh-proposals/<%= p.id %>',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({status:'dismissed'})}).then(r=>r.json()).then(j=>j.error?alert(j.error):location.reload())">Dismiss</button>
        <% } %>
      </div>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
      <% for (const s of p.suggestions) { %>
      <div class="border rounded-lg p-2 text-xs">
        <span class="badge badge-ghost badge-xs"><%= s.type %></span>
        <b><%= s.summary %></b>
        <p class="text-base-content/60 mt-1"><%= s.rationale %></p>
        <% if (s.assets?.length) { %><div class="flex gap-1 mt-1"><% for (const a of s.assets) { %><img class="w-12 h-12 rounded object-cover" src="<%= a %>" loading="lazy"><% } %></div><% } %>
      </div>
      <% } %>
    </div>
  </div>
</div>
<% } %>
<% if (!it.proposals.length) { %><p class="text-center text-base-content/50 py-8">No refresh proposals yet — run the weekly reassessment above.</p><% } %>`;

const ORDERS = `<h1 class="text-2xl font-bold mb-4">Orders</h1>
<div class="overflow-x-auto">
  <table class="table table-sm">
    <thead><tr><th>Id</th><th>Store</th><th>Status</th><th>Items</th><th>Subtotal</th><th>Total</th><th>Printful</th></tr></thead>
    <tbody>
      <% for (const o of it.orders) { %>
      <tr>
        <td class="text-xs"><%= o.id %></td>
        <td class="text-xs"><a class="link" href="/stores/<%= o.store %>"><%= o.store %></a></td>
        <td><span class="badge badge-ghost"><%= o.status %></span></td>
        <td class="text-xs"><%= o.items.map(i => i.qty + "× " + i.product).join(", ") || "—" %></td>
        <td>$<%= (o.amounts?.subtotal ?? 0).toFixed(2) %></td>
        <td class="font-semibold">$<%= (o.amounts?.total ?? 0).toFixed(2) %></td>
        <td class="text-xs"><%= o.printful?.order_id ? "#" + o.printful.order_id + " " + o.printful.status : "—" %></td>
      </tr>
      <% } %>
      <% if (!it.orders.length) { %><tr><td colspan="7" class="text-center text-base-content/50 py-6">No orders yet — storefront checkout + Stripe webhook create them.</td></tr><% } %>
    </tbody>
  </table>
</div>`;

export function renderStores(stores: Store[], status: "all" | Store["status"]): string {
  return renderLayout(
    "Stores",
    eta.renderString(STORES, { stores, status, statuses: STORE_STATUS_FILTERS }),
  );
}

export function renderStoreDetail(
  store: Store,
  data: { trend?: Trend; products: Product[]; posts: BlogPost[]; runs: AgentRun[] },
): string {
  return renderLayout(`Store — ${store.name}`, eta.renderString(STORE_DETAIL, { store, ...data }));
}

export function renderRefreshProposals(proposals: RefreshProposal[]): string {
  return renderLayout("Refresh proposals", eta.renderString(REFRESH_PROPOSALS, { proposals }));
}

export function renderOrders(orders: Order[]): string {
  return renderLayout("Orders", eta.renderString(ORDERS, { orders }));
}
