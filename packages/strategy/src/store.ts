/**
 * PocketBase-backed `StrategyStore` (production). Mirrors the M1 store
 * pattern: thin typed wrapper over the admin client so strategy stages are
 * deterministic in tests (in-memory store).
 */

import {
  getDomain as configGetDomain,
  getGa4PropertyId as configGetGa4PropertyId,
} from "@trendy/config";
import { getPocketBase, type RecordModel } from "@trendy/pocketbase";
import type { AgentRun, BlogPost, Product, Store, StoreStatus, Trend } from "@trendy/shared";
import type { StrategyStore as StrategyStoreContract } from "./types.js";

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

function toProduct(record: RecordModel): Product {
  return { ...(stripManaged(record) as unknown as Product), id: record.id };
}

function toBlogPost(record: RecordModel): BlogPost {
  const data = stripManaged(record);
  return {
    ...(data as unknown as BlogPost),
    id: record.id,
    published_at: toIso(data.published_at),
  };
}

export class PocketBaseStrategyStore implements StrategyStoreContract {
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

  async createStore(data: Store): Promise<Store> {
    const pb = getPocketBase();
    const created = await pb.collection("stores").create<RecordModel>(stripManaged(data));
    return toStore(created);
  }

  async updateStore(
    id: string,
    data: Partial<Store>,
    options: { approval?: "approve-strategy" | "approve-live" } = {},
  ): Promise<Store> {
    const pb = getPocketBase();
    const headers: Record<string, string> = {};
    if (options.approval) headers["X-Trendy-Approval"] = options.approval;
    const updated = await pb.collection("stores").update<RecordModel>(id, stripManaged(data), {
      headers,
      requestKey: null,
    });
    return toStore(updated);
  }

  async findStoreBySlug(slug: string): Promise<Store | undefined> {
    const pb = getPocketBase();
    const records = await pb
      .collection("stores")
      .getFullList<RecordModel>({ filter: `slug="${slug}"`, requestKey: null });
    return records[0] ? toStore(records[0]) : undefined;
  }

  async findStoreByTrend(trendId: string): Promise<Store | undefined> {
    const pb = getPocketBase();
    const records = await pb
      .collection("stores")
      .getFullList<RecordModel>({ filter: `trend="${trendId}"`, requestKey: null });
    return records[0] ? toStore(records[0]) : undefined;
  }

  async listStoresByStatusIn(statuses: StoreStatus[]): Promise<Store[]> {
    const pb = getPocketBase();
    const filter = statuses.map((s) => `status="${s}"`).join(" || ");
    const records = await pb
      .collection("stores")
      .getFullList<RecordModel>({ filter, sort: "-created", requestKey: null });
    return records.map(toStore);
  }

  async createProduct(data: Product): Promise<Product> {
    const pb = getPocketBase();
    const created = await pb.collection("products").create<RecordModel>(stripManaged(data));
    return toProduct(created);
  }

  async updateProduct(id: string, data: Partial<Product>): Promise<Product> {
    const pb = getPocketBase();
    const updated = await pb.collection("products").update<RecordModel>(id, stripManaged(data), {
      requestKey: null,
    });
    return toProduct(updated);
  }

  async listProductsByStore(storeId: string): Promise<Product[]> {
    const pb = getPocketBase();
    const records = await pb.collection("products").getFullList<RecordModel>({
      filter: `store="${storeId}"`,
      sort: "created",
      requestKey: null,
    });
    return records.map(toProduct);
  }

  async createBlogPost(data: BlogPost): Promise<BlogPost> {
    const pb = getPocketBase();
    const created = await pb.collection("blog_posts").create<RecordModel>(stripManaged(data));
    return toBlogPost(created);
  }

  async updateBlogPost(id: string, data: Partial<BlogPost>): Promise<BlogPost> {
    const pb = getPocketBase();
    const updated = await pb.collection("blog_posts").update<RecordModel>(id, stripManaged(data), {
      requestKey: null,
    });
    return toBlogPost(updated);
  }

  async listBlogPostsByStore(storeId: string): Promise<BlogPost[]> {
    const pb = getPocketBase();
    const records = await pb.collection("blog_posts").getFullList<RecordModel>({
      filter: `store="${storeId}"`,
      sort: "created",
      requestKey: null,
    });
    return records.map(toBlogPost);
  }

  async createAgentRun(data: AgentRun): Promise<AgentRun> {
    const pb = getPocketBase();
    const created = await pb.collection("agent_runs").create<RecordModel>(stripManaged(data));
    return { ...(created as unknown as AgentRun), id: created.id };
  }

  getDomain(): Promise<string> {
    return configGetDomain();
  }

  getGa4PropertyId(): Promise<string> {
    return configGetGa4PropertyId();
  }
}
