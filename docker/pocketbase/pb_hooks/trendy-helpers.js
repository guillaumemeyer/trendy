// Trendy — shared hook helpers (PRD §3.4). Loaded via require() from
// handler files: `const h = require(`${__hooks}/trendy-helpers.js`)`.
//
// NOTE: In PocketBase 0.39.x JSVM, handler closures do NOT capture the
// file's top-level scope (ReferenceError on top-level `const`/`var`), so
// every handler must require() this module itself, and only module members
// are shared. Request headers are read via e.requestInfo().headers, whose
// keys are normalized to lowercase with underscores (e.g. x_trendy_approval).

module.exports = {
  RESERVED_PATHS: ["/api", "/admin", "/_/", "/terms", "/privacy"],

  // Valid store transitions (mirrors packages/shared status-machines).
  STORE_TRANSITIONS: {
    strategy_review: ["building"],
    building: ["store_review"],
    store_review: ["live"],
    live: ["paused", "archived"],
    paused: ["live"],
    archived: [],
  },

  // Headers dict helper: normalized lowercase/underscore keys.
  header(e, name) {
    const ri = typeof e.requestInfo === "function" ? e.requestInfo() : null;
    if (!ri || !ri.headers) return "";
    const key = name.toLowerCase().replace(/-/g, "_");
    const v = ri.headers[key];
    return v === undefined || v === null ? "" : String(v);
  },

  // The storefront webhook sends X-Trendy-Service: 1 with the service token.
  isServiceRequest(e) {
    return this.header(e, "X-Trendy-Service") === "1";
  },

  hasSuperuser(e) {
    return typeof e.hasSuperuserAuth === "function" ? e.hasSuperuserAuth() : false;
  },

  isSlugSafe(slug) {
    if (typeof slug !== "string" || slug.length === 0) return false;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false;
    for (let i = 0; i < this.RESERVED_PATHS.length; i++) {
      if (slug === this.RESERVED_PATHS[i].replace(/^\//, "")) return false;
    }
    return true;
  },
};
