/**
 * PocketBase client wrapper for Trendy.
 *
 * Authenticates with an admin (PB_ADMIN_EMAIL/PB_ADMIN_PASSWORD) or a scoped
 * service token (PB_SERVICE_TOKEN — preferred for Hermes + apps, PRD §7).
 * Exposes the raw SDK (`pb`) plus typed domain helpers used by the stage
 * runner, apps and scripts.
 */

import { logger } from "@trendy/logging";
import { EventSource } from "eventsource";
import PocketBase, { type RecordModel } from "pocketbase";

// N.B: Node has no native EventSource — polyfill required for PB realtime.
globalThis.EventSource = EventSource as never;

let pb: PocketBase | undefined;

export interface PocketbaseOpenOptions {
  baseUrl?: string;
  adminEmail?: string;
  adminPassword?: string;
  serviceToken?: string;
}

/** Create a fresh, unauthenticated PocketBase client (no shared state). */
export function createClient(baseUrl?: string): PocketBase {
  const url = (baseUrl ?? process.env.POCKETBASE_URL ?? "http://localhost:8080").replace(
    /\/+$/,
    "",
  );
  const client = new PocketBase(url);
  client.autoCancellation(false);
  return client;
}

/**
 * Initialize the shared PocketBase client.
 * Prefers a service token; falls back to admin auth.
 */
export async function open(options: PocketbaseOpenOptions = {}): Promise<PocketBase> {
  const baseUrl = (
    options.baseUrl ??
    process.env.POCKETBASE_URL ??
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  const serviceToken = options.serviceToken ?? process.env.PB_SERVICE_TOKEN ?? "";

  const client = createClient(baseUrl);

  if (serviceToken) {
    client.authStore.save(serviceToken, null);
    logger.info({ baseUrl }, "PocketBase open (service token)");
  } else {
    const email = options.adminEmail ?? process.env.PB_ADMIN_EMAIL ?? "";
    const password = options.adminPassword ?? process.env.PB_ADMIN_PASSWORD ?? "";
    if (!email || !password) {
      throw new Error("PocketBase: PB_SERVICE_TOKEN or PB_ADMIN_EMAIL/PB_ADMIN_PASSWORD required");
    }
    await client.collection("_superusers").authWithPassword(email, password);
    logger.info({ baseUrl }, "PocketBase open (admin)");
  }

  pb = client;
  return client;
}

export function getPocketBase(): PocketBase {
  if (!pb) {
    throw new Error("PocketBase client not open — call open() first");
  }
  return pb;
}

export async function isHealthy(): Promise<boolean> {
  try {
    const client =
      pb ??
      new PocketBase((process.env.POCKETBASE_URL ?? "http://localhost:8080").replace(/\/+$/, ""));
    const resp = await fetch(`${client.baseUrl}/api/health`);
    return resp.ok;
  } catch {
    return false;
  }
}

// ─── Typed collection helpers ────────────────────────────────────────────────

type RecordFields = RecordModel & Record<string, unknown>;

export async function listAll<T = RecordFields>(
  collection: string,
  options: { filter?: string; sort?: string; perPage?: number } = {},
): Promise<T[]> {
  const client = getPocketBase();
  const perPage = options.perPage ?? 200;
  const records = await client.collection(collection).getFullList<T>({
    filter: options.filter,
    sort: options.sort ?? "-created",
    requestKey: null,
  });
  // getFullList already fetches all pages; keep perPage for compatibility.
  void perPage;
  return records;
}

export async function findFirst<T = RecordFields>(
  collection: string,
  filter: string,
): Promise<T | undefined> {
  const client = getPocketBase();
  const records = await client.collection(collection).getFullList<T>({
    filter,
    requestKey: null,
  });
  return records[0];
}

export async function upsertByUnique<T = RecordFields>(
  collection: string,
  uniqueField: string,
  uniqueValue: string,
  data: Record<string, unknown>,
): Promise<{ record: T; created: boolean }> {
  const client = getPocketBase();
  const existing = await findFirst<T>(collection, `${uniqueField}="${uniqueValue}"`);
  if (existing) {
    const id = (existing as unknown as RecordFields).id;
    const updated = await client.collection(collection).update<T>(id, data);
    return { record: updated, created: false };
  }
  const created = await client.collection(collection).create<T>(data);
  return { record: created, created: true };
}

export type { RecordModel };
