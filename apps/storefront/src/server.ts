/**
 * Storefront entrypoint (PRD §5.2): `bun run --cwd apps/storefront dev`
 * serves every store at http://localhost:3001/<slug> (PORT env override).
 */

import { logger } from "@trendy/logging";
import { handleRequest } from "./app.js";
import { PocketBaseStorefrontContext } from "./context.js";

const port = Number(process.env.PORT ?? 3001);
const ctx = new PocketBaseStorefrontContext();

Bun.serve({
  port,
  async fetch(request: Request): Promise<Response> {
    try {
      return await handleRequest(request, ctx);
    } catch (error) {
      logger.error({ error: String(error) }, "storefront: unhandled error");
      return new Response("Internal error", { status: 500 });
    }
  },
});

logger.info({ port }, "storefront listening (multi-tenant /<slug>)");
