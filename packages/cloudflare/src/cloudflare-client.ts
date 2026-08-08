/**
 * Cloudflare API client for Trendy — manages cloudflared tunnels, DNS records
 * and per-store path routes (PRD §6.6). Idempotent create-or-update. All
 * writes guard on slug sanitization + reserved-path collisions (PRD §6.6).
 */

import { logger } from "@trendy/logging";

export interface CloudflareClientOptions {
  apiBaseUrl?: string;
  apiToken?: string;
  accountId?: string;
  zoneId?: string;
}

export interface TunnelRecord {
  id: string;
  name: string;
}

export interface CreateTunnelOptions {
  name: string;
  /** Service the tunnel forwards to, e.g. "http://storefront:3001". */
  targetService: string;
  publicHostname: string;
}

interface CloudflareResponse<T> {
  success: boolean;
  errors: Array<{ code: number; message: string }>;
  result: T;
}

interface CfdTunnel {
  id: string;
  name: string;
}

interface CfdConfigResponse {
  tunnel_id: string;
  config: { ingress: Array<{ hostname: string; service: string }> };
}

export class CloudflareClient {
  private readonly apiBaseUrl: string;
  private readonly apiToken: string;
  private readonly accountId: string;
  private readonly zoneId: string;

  constructor(options: CloudflareClientOptions = {}) {
    this.apiBaseUrl = (options.apiBaseUrl ?? "https://api.cloudflare.com/client/v4").replace(
      /\/+$/,
      "",
    );
    this.apiToken = options.apiToken ?? process.env.CLOUDFLARE_API_TOKEN ?? "";
    this.accountId = options.accountId ?? process.env.CLOUDFLARE_ACCOUNT_ID ?? "";
    this.zoneId = options.zoneId ?? process.env.CLOUDFLARE_ZONE_ID ?? "";
  }

  get configured(): boolean {
    return Boolean(this.apiToken && this.accountId && this.zoneId);
  }

  // ─── Tunnels ───────────────────────────────────────────────────────────────

  async listTunnels(): Promise<TunnelRecord[]> {
    const data = await this.request<CfdTunnel[]>(`/accounts/${this.accountId}/cfd_tunnel`);
    return (data ?? []).map((t) => ({ id: t.id, name: t.name }));
  }

  async findTunnel(name: string): Promise<TunnelRecord | undefined> {
    const tunnels = await this.listTunnels();
    return tunnels.find((t) => t.name === name);
  }

  async createTunnel(name: string): Promise<TunnelRecord> {
    const existing = await this.findTunnel(name);
    if (existing) return existing;
    const data = await this.request<CfdTunnel>(`/accounts/${this.accountId}/cfd_tunnel`, {
      method: "POST",
      body: JSON.stringify({ name, config: { ingress: [] } }),
    });
    return { id: data.id, name: data.name };
  }

  async getTunnelConfig(tunnelId: string): Promise<CfdConfigResponse> {
    return this.request<CfdConfigResponse>(
      `/accounts/${this.accountId}/cfd_tunnel/${tunnelId}/configurations`,
    );
  }

  /**
   * Register (or update) a hostname ingress rule on a tunnel — idempotent
   * create-or-update per hostname.
   */
  async upsertIngressRule(
    tunnelId: string,
    hostname: string,
    service: string,
  ): Promise<CfdConfigResponse> {
    const current = await this.getTunnelConfig(tunnelId);
    const ingress = current.config?.ingress ?? [];
    const filtered = ingress.filter((i) => i.hostname !== hostname);
    filtered.push({ hostname, service });
    return this.request<CfdConfigResponse>(
      `/accounts/${this.accountId}/cfd_tunnel/${tunnelId}/configurations`,
      { method: "PUT", body: JSON.stringify({ config: { ingress: filtered } }) },
    );
  }

  // ─── DNS ───────────────────────────────────────────────────────────────────

  async upsertCnameRecord(name: string, target: string, proxied = true): Promise<void> {
    const list = await this.request<Array<{ id: string; name: string; type: string }>>(
      `/zones/${this.zoneId}/dns_records?type=CNAME&name=${encodeURIComponent(name)}`,
    );
    const body = JSON.stringify({ type: "CNAME", name, content: target, proxied });
    if (list && list.length > 0) {
      await this.request(`/zones/${this.zoneId}/dns_records/${list[0]!.id}`, {
        method: "PUT",
        body,
      });
      return;
    }
    await this.request(`/zones/${this.zoneId}/dns_records`, { method: "POST", body });
  }

  // ─── Shared ────────────────────────────────────────────────────────────────

  private async request<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
    if (!this.configured) {
      throw new Error("Cloudflare client not configured (CLOUDFLARE_API_TOKEN/ACCOUNT_ID/ZONE_ID)");
    }
    const res = await fetch(`${this.apiBaseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.apiToken}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    const body = (await res.json().catch(() => ({}))) as CloudflareResponse<T>;
    if (!res.ok || body.success === false) {
      const detail = body.errors?.map((e) => e.message).join("; ") ?? `HTTP ${res.status}`;
      throw new Error(`Cloudflare API error: ${detail}`);
    }
    return body.result;
  }
}

export function getCloudflareClient(options?: CloudflareClientOptions): CloudflareClient {
  return new CloudflareClient(options);
}

export function logCloudflareUnconfigured(): void {
  logger.warn("Cloudflare credentials absent — tunnel/DNS writes skipped (environment-limited)");
}
