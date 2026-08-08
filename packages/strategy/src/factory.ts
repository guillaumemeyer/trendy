/**
 * Production strategy deps factory — the back-office wires this in. POD
 * provider auto-selects (Printful vs mock), chat auto-selects (Hermes vs
 * fixture), Cloudflare skips gracefully when unconfigured (PRD §2.3).
 */

import { getCloudflareClient } from "@trendy/cloudflare";
import { createPodProvider } from "@trendy/pod";
import { createChatProvider } from "./chat.js";
import { PocketBaseStrategyStore } from "./store.js";
import type { StrategyDeps, StrategyStore } from "./types.js";

export function createStrategyDeps(options: { store?: StrategyStore } = {}): StrategyDeps {
  return {
    store: options.store ?? new PocketBaseStrategyStore(),
    pod: createPodProvider(),
    chat: createChatProvider(),
    cloudflare: getCloudflareClient(),
  };
}
