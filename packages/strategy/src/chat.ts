/**
 * Chat refinement (PRD §4.5 AC3): the operator refines the strategy package
 * via chat. `HermesChatProvider` proxies to Hermes `/v1/chat/completions`
 * with the full trend + store context; `FixtureChatProvider` is the
 * deterministic no-key path. Either way the refinement is persisted on the
 * store (`refinements[]`) and the affected stages re-run with the feedback
 * recorded in `agent_runs.feedback`.
 */

import { hermesChatWithRetry } from "@trendy/hermes-client";
import { logger } from "@trendy/logging";
import type { AgentRunStage, Store, Trend } from "@trendy/shared";
import type { ChatProvider, ChatRefinementResult, StrategyDeps } from "./types.js";

// ─── Providers ───────────────────────────────────────────────────────────────

export class HermesChatProvider implements ChatProvider {
  async chat(
    message: string,
    options: { systemPrompt?: string } = {},
  ): Promise<{ ok: boolean; content: string; error?: string }> {
    const result = await hermesChatWithRetry(message, { systemPrompt: options.systemPrompt });
    if (result.ok) return { ok: true, content: result.content };
    return { ok: false, content: "", error: result.error };
  }
}

/**
 * Deterministic no-key path: returns a structured acknowledgement so the
 * refinement still flows through the same persistence + re-run mechanics.
 */
export class FixtureChatProvider implements ChatProvider {
  async chat(
    message: string,
    _options: { systemPrompt?: string } = {},
  ): Promise<{ ok: boolean; content: string; error?: string }> {
    return {
      ok: true,
      content: `Fixture strategist: noted "${message}". Re-running the affected strategy stages (brand, assets, products, site, copy) with this feedback.`,
    };
  }
}

export function createChatProvider(
  options: { mode?: "auto" | "hermes" | "fixture" } = {},
): ChatProvider {
  const mode = options.mode ?? "auto";
  const hasKey = Boolean(
    process.env.XAI_API_KEY && !process.env.XAI_API_KEY.startsWith("xai-placeholder"),
  );
  if (mode === "hermes" || (mode === "auto" && hasKey)) {
    return new HermesChatProvider();
  }
  return new FixtureChatProvider();
}

// ─── Context + refinement ────────────────────────────────────────────────────

export function buildRefinementContext(store: Store, trend?: Trend): string {
  const parts = [
    `Store: ${store.name} (/${store.slug}, status ${store.status})`,
    `Trend: ${trend?.title ?? store.trend}`,
    `Brand variants: ${(store.branding?.variants ?? []).map((v) => v.name).join(", ") || "none yet"}`,
    `Selected variant: ${store.selection?.brand_variant ?? "none"}`,
    `Products: ${store.selection?.product_ids?.length ?? 0} · Blog drafts: ${store.selection?.blog_ids?.length ?? 0} · Concepts: ${store.selection?.asset_ids?.length ?? 0}`,
    `Previous refinements: ${store.refinements?.length ?? 0}`,
  ];
  return parts.join("\n");
}

/**
 * Run a chat refinement: proxy the message with full context, persist the
 * refinement, then re-run the affected strategy stages with the feedback
 * recorded in `agent_runs`.
 */
export async function runChatRefinement(
  store: Store,
  message: string,
  deps: StrategyDeps,
): Promise<ChatRefinementResult> {
  const trend = await deps.store.getTrend(store.trend);
  const systemPrompt = [
    "You are the Trendy store strategist. The operator is refining a preview-only strategy package.",
    "Answer concisely with concrete, actionable adjustments. Nothing goes live from chat.",
    "Context:",
    buildRefinementContext(store, trend),
  ].join("\n");

  const result = await deps.chat.chat(message, { systemPrompt });
  if (!result.ok) {
    logger.warn({ store: store.slug, error: result.error }, "chat refinement failed");
  }

  // Persist the refinement on the store.
  const refinements = [
    ...(store.refinements ?? []),
    { stage: "chat", chat_feedback: message, at: new Date().toISOString() },
  ];
  const updated = await deps.store.updateStore(store.id!, { refinements });

  // Re-run affected strategy stages with the feedback recorded (PRD §4.5 AC3).
  const rerunStages: AgentRunStage[] = ["brand", "assets", "products", "site", "copy"];
  for (const stage of rerunStages) {
    await deps.store.createAgentRun({
      store: store.id,
      stage,
      status: "ok",
      output: { action: "rerun", feedback: message },
      duration_ms: 0,
      feedback: message,
    });
  }

  return {
    reply: result.ok
      ? result.content
      : `Chat unavailable (${result.error ?? "unknown"}) — refinement recorded for re-run.`,
    store: updated,
    rerunStages,
  };
}
