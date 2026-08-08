/**
 * Contracts for the M2 strategy lifecycle (PRD §4.5–§4.7).
 *
 * Same seam philosophy as the M1 pipeline (PRD §8): persistence behind
 * `StrategyStore`, the POD catalog behind `PodProvider` (mock without a
 * token), image previews behind URL builders, and chat behind `ChatProvider`
 * (Hermes in prod, fixture otherwise).
 */

import type { CloudflareClient } from "@trendy/cloudflare";
import type { PodProvider } from "@trendy/pod";
import type {
  AgentRun,
  AgentRunStage,
  BlogPost,
  Product,
  Store,
  StoreStatus,
  Trend,
} from "@trendy/shared";

export interface StrategyStore {
  // trends
  getTrend(id: string): Promise<Trend | undefined>;
  // stores
  createStore(data: Store): Promise<Store>;
  updateStore(
    id: string,
    data: Partial<Store>,
    options?: { approval?: "approve-strategy" | "approve-live" },
  ): Promise<Store>;
  findStoreBySlug(slug: string): Promise<Store | undefined>;
  findStoreByTrend(trendId: string): Promise<Store | undefined>;
  listStoresByStatusIn(statuses: StoreStatus[]): Promise<Store[]>;
  // products
  createProduct(data: Product): Promise<Product>;
  updateProduct(id: string, data: Partial<Product>): Promise<Product>;
  listProductsByStore(storeId: string): Promise<Product[]>;
  // blog
  createBlogPost(data: BlogPost): Promise<BlogPost>;
  updateBlogPost(id: string, data: Partial<BlogPost>): Promise<BlogPost>;
  listBlogPostsByStore(storeId: string): Promise<BlogPost[]>;
  // audit
  createAgentRun(data: AgentRun): Promise<AgentRun>;
  // settings
  getDomain(): Promise<string>;
  getGa4PropertyId(): Promise<string>;
}

export interface ChatResult {
  ok: boolean;
  content: string;
  error?: string;
}

export interface ChatProvider {
  chat(message: string, options?: { systemPrompt?: string }): Promise<ChatResult>;
}

export interface StrategyDeps {
  store: StrategyStore;
  pod: PodProvider;
  chat: ChatProvider;
  /** Cloudflare client — mocked/skipped when unconfigured (PRD §4.7 AC2). */
  cloudflare?: CloudflareClient;
}

// ─── Reports ─────────────────────────────────────────────────────────────────

export interface StageRecord {
  stage: AgentRunStage;
  ok: boolean;
  processed: number;
  error?: string;
}

export interface StrategyPipelineReport {
  store: Store;
  skipped: boolean;
  stages: StageRecord[];
  products: number;
  blogPosts: number;
  concepts: number;
}

export interface ChatRefinementResult {
  reply: string;
  store: Store;
  rerunStages: AgentRunStage[];
}

export interface BuildPipelineReport {
  store: Store;
  stages: StageRecord[];
  products: number;
  blogPosts: number;
  searchIndex: { count: number };
}

export interface LiveActionResult {
  action: "printful_sync" | "mockups_finalized" | "cloudflare_route" | "stripe_webhook";
  ok: boolean;
  detail: string;
}

export interface ApproveLiveReport {
  store: Store;
  actions: LiveActionResult[];
}
