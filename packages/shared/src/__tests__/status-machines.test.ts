import { describe, expect, test } from "bun:test";
import {
  advanceStoreStatus,
  advanceTrendStatus,
  canApproveTrend,
  canTransitionOrder,
  canTransitionStore,
  canTransitionTrend,
} from "../status-machines.js";

describe("trend status machine (PRD §3.3)", () => {
  test("advances identified → reported → scored → analyzed → ready", () => {
    expect(advanceTrendStatus("identified", "reported")).toBe("reported");
    expect(advanceTrendStatus("reported", "scored")).toBe("scored");
    expect(advanceTrendStatus("scored", "analyzed")).toBe("analyzed");
    expect(advanceTrendStatus("analyzed", "ready")).toBe("ready");
  });

  test("ready can be approved or dismissed", () => {
    expect(canTransitionTrend("ready", "approved")).toBe(true);
    expect(canTransitionTrend("ready", "dismissed")).toBe(true);
  });

  test("illegal transitions throw", () => {
    expect(() => advanceTrendStatus("identified", "approved")).toThrow();
    expect(() => advanceTrendStatus("ready", "scored")).toThrow();
    expect(() => advanceTrendStatus("dismissed", "approved")).toThrow();
  });

  test("only ready trends can be approved (PRD §3.4 hook rule)", () => {
    expect(canApproveTrend("ready")).toBe(true);
    for (const s of ["identified", "reported", "scored", "analyzed", "approved", "dismissed"]) {
      expect(canApproveTrend(s as never)).toBe(false);
    }
  });
});

describe("store status machine (PRD §3.3)", () => {
  test("strategy_review → building only on APPROVE STRATEGY", () => {
    expect(canTransitionStore("strategy_review", "building")).toBe(true);
    expect(() => advanceStoreStatus("strategy_review", "live")).toThrow();
  });

  test("building → store_review on build completion", () => {
    expect(advanceStoreStatus("building", "store_review")).toBe("store_review");
  });

  test("store_review → live only on APPROVE LIVE", () => {
    expect(canTransitionStore("store_review", "live")).toBe(true);
    expect(() => advanceStoreStatus("store_review", "building")).toThrow();
  });

  test("live can pause/archive; paused can resume", () => {
    expect(canTransitionStore("live", "paused")).toBe(true);
    expect(canTransitionStore("live", "archived")).toBe(true);
    expect(canTransitionStore("paused", "live")).toBe(true);
    expect(canTransitionStore("paused", "archived")).toBe(true);
  });
});

describe("order status machine (PRD §4.8)", () => {
  test("created → submitted on Printful create-order", () => {
    expect(canTransitionOrder("created", "submitted")).toBe(true);
  });
  test("submitted → fulfilled on fulfillment event", () => {
    expect(canTransitionOrder("submitted", "fulfilled")).toBe(true);
  });
  test("rejected transitions throw", () => {
    expect(canTransitionOrder("created", "fulfilled")).toBe(false);
    expect(canTransitionOrder("fulfilled", "submitted")).toBe(false);
  });
});
