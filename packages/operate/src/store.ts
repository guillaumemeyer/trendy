/**
 * PocketBase-backed `OpsStore` (production) — live-store reads, KPI evidence
 * and refresh-proposal persistence (PRD §4.10, §4.10.1).
 */

import { getPocketBase, type RecordModel } from "@trendy/pocketbase";
import type {
  BlogPost,
  Order,
  Product,
  RefreshProposal,
  Store,
  StoreStatus,
  Trend,
} from "@trendy/shared";
import type { OpsStore as Contract } from "./types.js";

function toIso(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return undefined;
  return value.includes(" ") ? value.replace(" ", "T") : value;
}

function stripManaged<T extends Record<string, unknown>>(record: T): Record<string, unknown> {
  const { id: _id, created: _created, updated: _updated, ...rest } = record;
  return rest;
}

function toStore(record: RecordModel): Store {
  return { ...(stripManaged(record) as unknown as Store), id: record.id };
}

function toRefreshProposal(record: RecordModel): RefreshProposal {
  const data = stripManaged(record);
  return {
    ...(data as unknown as RefreshProposal),
    id: record.id,
    applied_at: toIso(data.applied_at),
  };
}

export class PocketBaseOpsStore implements Contract {
  async listStoresByStatusIn(statuses: StoreStatus[]): Promise<Store[]> {
    const pb = getPocketBase();
    const filter = statuses.map((s) => `status="${s}"`).join(" || ");
    const records = await pb
      .collection("stores")
      .getFullList<RecordModel>({ filter, sort: "-created", requestKey: null });
    return records.map(toStore);
  }

  async getTrend(id: string): Promise<Trend | undefined> {
    const pb = getPocketBase();
    try {
      const record = await pb.collection("trends").getOne<RecordModel>(id, { requestKey: null });
      const data = stripManaged(record);
      return {
        ...(data as unknown as Trend),
        id: record.id,
        identification_date: toIso(data.identification_date) ?? "",
      };
    } catch {
      return undefined;
    }
  }

  async listProductsByStore(storeId: string): Promise<Product[]> {
    const pb = getPocketBase();
    const records = await pb.collection("products").getFullList<RecordModel>({
      filter: `store="${storeId}"`,
      sort: "created",
      requestKey: null,
    });
    return records.map((r) => ({ ...(stripManaged(r) as unknown as Product), id: r.id }));
  }

  async listBlogPostsByStore(storeId: string): Promise<BlogPost[]> {
    const pb = getPocketBase();
    const records = await pb.collection("blog_posts").getFullList<RecordModel>({
      filter: `store="${storeId}"`,
      sort: "created",
      requestKey: null,
    });
    return records.map((r) => ({
      ...(stripManaged(r) as unknown as BlogPost),
      id: r.id,
      published_at: toIso((r as unknown as { published_at?: unknown }).published_at),
    }));
  }

  async listOrdersByStore(storeId: string): Promise<Order[]> {
    const pb = getPocketBase();
    const records = await pb.collection("orders").getFullList<RecordModel>({
      filter: `store="${storeId}"`,
      sort: "created",
      requestKey: null,
    });
    return records.map((r) => ({ ...(stripManaged(r) as unknown as Order), id: r.id }));
  }

  async countCustomers(): Promise<number> {
    const pb = getPocketBase();
    const records = await pb.collection("customers").getFullList<RecordModel>({ requestKey: null });
    return records.length;
  }

  async createRefreshProposal(data: RefreshProposal): Promise<RefreshProposal> {
    const pb = getPocketBase();
    const created = await pb
      .collection("refresh_proposals")
      .create<RecordModel>(stripManaged(data));
    return toRefreshProposal(created);
  }

  async findRefreshProposal(storeId: string, period: string): Promise<RefreshProposal | undefined> {
    const pb = getPocketBase();
    const records = await pb.collection("refresh_proposals").getFullList<RecordModel>({
      filter: `store="${storeId}" && period="${period}"`,
      requestKey: null,
    });
    return records[0] ? toRefreshProposal(records[0]) : undefined;
  }

  async updateRefreshProposal(
    id: string,
    data: Partial<RefreshProposal>,
  ): Promise<RefreshProposal> {
    const pb = getPocketBase();
    const updated = await pb
      .collection("refresh_proposals")
      .update<RecordModel>(id, stripManaged(data), {
        requestKey: null,
      });
    return toRefreshProposal(updated);
  }

  async listRefreshProposals(limit = 50): Promise<RefreshProposal[]> {
    const pb = getPocketBase();
    const records = await pb
      .collection("refresh_proposals")
      .getFullList<RecordModel>({ sort: "-created", requestKey: null, perPage: limit });
    return records.map(toRefreshProposal);
  }

  async createAgentRun(data: {
    store?: string;
    stage: string;
    status: string;
    output: Record<string, unknown>;
    duration_ms?: number;
  }): Promise<unknown> {
    const pb = getPocketBase();
    return pb.collection("agent_runs").create<RecordModel>(data);
  }
}
