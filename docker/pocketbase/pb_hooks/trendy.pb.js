// Trendy — server-side rules (PRD §3.4), PocketBase 0.39.x.
//
// Enforced rules:
//   1. Only `ready` trends can be approved; `dismissed` only from `ready`.
//   2. Only `approved` trends can spawn stores.
//   3. Store stages advance only on Strategy approval / Store review approval
//      (valid transitions only; the two operator-gated transitions require
//      the X-Trendy-Approval header set by the back-office).
//   4. `orders` can only be created/updated by the webhook route using the
//      service token (X-Trendy-Service: 1 header, set by the storefront).
//   5. Slug sanitization + collision check against reserved storefront paths
//      (`/api`, `/admin`, `/_/`, `/terms`, `/privacy`) for trends/stores.
//
// Auth model: superuser/service tokens bypass collection rules; the rules
// below enforce the *transition* invariants that rules cannot express.
//
// NOTE: JSVM handler closures do not capture the file's top-level scope, so
// every handler must require() trendy-helpers.js itself.

// ─── 1. Trends: approval gate + slug safety ──────────────────────────────────

onRecordUpdateRequest(
  (e) => {
    const h = require(`${__hooks}/trendy-helpers.js`);
    if (!h.hasSuperuser(e)) {
      e.next();
      return;
    }
    const rec = e.record;
    const orig = rec.original ? rec.original() : null;
    const newStatus = rec.get("status");
    const oldStatus = orig ? orig.get("status") : null;

    if (newStatus === "approved") {
      if (oldStatus !== "ready") {
        throw e.error(400, "Only `ready` trends can be approved (PRD §3.4).", {});
        return;
      }
      // Approval is one-way (oldStatus must be `ready`), so stamp unconditionally.
      rec.set("approved_at", new Date().toISOString());
    }
    if (newStatus === "dismissed") {
      if (oldStatus !== "ready") {
        throw e.error(400, "Only `ready` trends can be dismissed.", {});
        return;
      }
      rec.set("dismissed_at", new Date().toISOString());
    }
    e.next();
  },
  "trends",
);

onRecordCreateRequest(
  (e) => {
    const h = require(`${__hooks}/trendy-helpers.js`);
    if (!h.hasSuperuser(e)) {
      e.next();
      return;
    }
    if (!h.isSlugSafe(e.record.get("slug"))) {
      throw e.error(400, "Invalid or reserved slug (PRD §3.4).", {});
      return;
    }
    e.next();
  },
  "trends",
);

// ─── 2. Stores: spawn gate, approval transitions, slug safety ────────────────

onRecordCreateRequest(
  (e) => {
    const h = require(`${__hooks}/trendy-helpers.js`);
    if (!h.hasSuperuser(e)) {
      e.next();
      return;
    }
    if (!h.isSlugSafe(e.record.get("slug"))) {
      throw e.error(400, "Invalid or reserved store slug (PRD §3.4).", {});
      return;
    }
    // Only approved trends can spawn stores.
    const trendId = e.record.get("trend");
    if (!trendId) {
      throw e.error(400, "stores.trend is required.", {});
      return;
    }
    const trend = e.app.findRecordById("trends", trendId);
    if (!trend || trend.get("status") !== "approved") {
      throw e.error(400, "Only `approved` trends can spawn stores (PRD §3.4).", {});
      return;
    }
    if (!e.record.get("status")) e.record.set("status", "strategy_review");
    e.next();
  },
  "stores",
);

onRecordUpdateRequest(
  (e) => {
    const h = require(`${__hooks}/trendy-helpers.js`);
    if (!h.hasSuperuser(e)) {
      e.next();
      return;
    }
    const rec = e.record;
    const orig = rec.original ? rec.original() : null;
    const newStatus = rec.get("status");
    const oldStatus = orig ? orig.get("status") : null;
    if (oldStatus === newStatus) {
      e.next();
      return;
    }

    // Allowed transitions from the status machine.
    const allowed = h.STORE_TRANSITIONS[oldStatus] || [];
    if (allowed.indexOf(newStatus) === -1) {
      throw e.error(400, "Illegal store transition " + oldStatus + " → " + newStatus + " (PRD §3.4).", {});
      return;
    }

    // Operator-gated approvals: strategy_review → building and store_review → live.
    if (
      (oldStatus === "strategy_review" && newStatus === "building") ||
      (oldStatus === "store_review" && newStatus === "live")
    ) {
      const v = h.header(e, "X-Trendy-Approval");
      if (v !== "approve-strategy" && v !== "approve-live") {
        throw e.error(400, "Store stage advances only on operator approval (PRD §3.4).", {});
        return;
      }
    }
    e.next();
  },
  "stores",
);

// ─── 3. Orders: webhook/service-token only ──────────────────────────────────

onRecordCreateRequest(
  (e) => {
    const h = require(`${__hooks}/trendy-helpers.js`);
    if (!h.hasSuperuser(e) || !h.isServiceRequest(e)) {
      throw e.error(403, "orders can only be created by the webhook route (service token).", {});
      return;
    }
    e.next();
  },
  "orders",
);

onRecordUpdateRequest(
  (e) => {
    const h = require(`${__hooks}/trendy-helpers.js`);
    if (!h.hasSuperuser(e) || !h.isServiceRequest(e)) {
      throw e.error(403, "orders can only be updated by the webhook route (service token).", {});
      return;
    }
    e.next();
  },
  "orders",
);
