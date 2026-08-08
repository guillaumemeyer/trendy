import type { OrderStatus, StoreStatus, TrendStatus } from "./schemas.js";

// ─── Trend status machine (PRD §3.3) ─────────────────────────────────────────

const TREND_TRANSITIONS: Record<TrendStatus, readonly TrendStatus[]> = {
  identified: ["reported"],
  reported: ["scored"],
  scored: ["analyzed"],
  analyzed: ["ready"],
  ready: ["approved", "dismissed"],
  approved: [],
  dismissed: [],
};

export function canTransitionTrend(
  from: TrendStatus,
  to: TrendStatus,
): boolean {
  return TREND_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Advance a trend status along the §3.3 machine. Returns the new status or
 * throws when the transition is not allowed (server-side rule, PRD §3.4).
 */
export function advanceTrendStatus(
  from: TrendStatus,
  to: TrendStatus,
): TrendStatus {
  if (!canTransitionTrend(from, to)) {
    throw new Error(
      `Invalid trend transition: ${from} → ${to} (PRD §3.3)`,
    );
  }
  return to;
}

/** Only `ready` trends can be approved (PRD §3.4 hook rule). */
export function canApproveTrend(status: TrendStatus): boolean {
  return status === "ready";
}

// ─── Store status machine (PRD §3.3) ─────────────────────────────────────────

const STORE_TRANSITIONS: Record<StoreStatus, readonly StoreStatus[]> = {
  strategy_review: ["building"],
  building: ["store_review"],
  store_review: ["live"],
  live: ["paused", "archived"],
  paused: ["live", "archived"],
  archived: [],
};

export function canTransitionStore(
  from: StoreStatus,
  to: StoreStatus,
): boolean {
  return STORE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function advanceStoreStatus(
  from: StoreStatus,
  to: StoreStatus,
): StoreStatus {
  if (!canTransitionStore(from, to)) {
    throw new Error(`Invalid store transition: ${from} → ${to} (PRD §3.3)`);
  }
  return to;
}

/** Only `approved` trends can spawn stores (PRD §3.4 hook rule). */
export const TREND_APPROVED_TO_STORE: Record<string, StoreStatus> = {
  approved: "strategy_review",
};

// ─── Order status machine (PRD §4.8) ─────────────────────────────────────────

const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  created: ["submitted", "failed"],
  submitted: ["fulfilled", "failed", "refunded"],
  fulfilled: ["refunded"],
  failed: ["submitted"],
  refunded: [],
};

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function advanceOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
): OrderStatus {
  if (!canTransitionOrder(from, to)) {
    throw new Error(`Invalid order transition: ${from} → ${to} (PRD §4.8)`);
  }
  return to;
}
