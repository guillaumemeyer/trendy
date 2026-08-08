/**
 * Contracts for M2 operate & optimize (PRD §4.10, §4.10.1).
 */

import type {
  BlogPost,
  Order,
  Product,
  RefreshProposal,
  Store,
  StoreStatus,
  Trend,
} from "@trendy/shared";

export interface OpsStore {
  // live stores + their trend
  listStoresByStatusIn(statuses: StoreStatus[]): Promise<Store[]>;
  getTrend(id: string): Promise<Trend | undefined>;
  // store content (for suggestion context)
  listProductsByStore(storeId: string): Promise<Product[]>;
  listBlogPostsByStore(storeId: string): Promise<BlogPost[]>;
  // KPI evidence (outcome loop)
  listOrdersByStore(storeId: string): Promise<Order[]>;
  countCustomers(): Promise<number>;
  // refresh proposals (suggest-only)
  createRefreshProposal(data: RefreshProposal): Promise<RefreshProposal>;
  findRefreshProposal(storeId: string, period: string): Promise<RefreshProposal | undefined>;
  updateRefreshProposal(id: string, data: Partial<RefreshProposal>): Promise<RefreshProposal>;
  listRefreshProposals(limit?: number): Promise<RefreshProposal[]>;
  // agent audit
  createAgentRun(data: {
    store?: string;
    stage: string;
    status: string;
    output: Record<string, unknown>;
    duration_ms?: number;
  }): Promise<unknown>;
}

export interface ReassessDeps {
  store: OpsStore;
  /** Low-res preview builder for new-concept suggestions (PRD §4.10.1.4). */
  previewUrl?: (seed: string) => string;
  /** Period label (defaults to ISO week of today). */
  period?: string;
}

export interface ReassessReport {
  period: string;
  stores: number;
  proposals: number;
  skipped: number;
  errors: Array<{ store: string; error: string }>;
}

/** Suggestion type — mirrors RefreshSuggestionSchema.type. */
export type SuggestionType = "brand" | "store" | "blog" | "product" | "concept_sku";
