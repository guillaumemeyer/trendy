/**
 * Back-office entrypoint (PRD §5.1): `bun run --cwd apps/backoffice dev`
 * serves the app at http://localhost:3002 (PORT env override).
 */

import { logger } from "@trendy/logging";
import { handleRequest } from "./app.js";
import { PocketBaseBackofficeContext } from "./context.js";

const port = Number(process.env.PORT ?? 3002);
const ctx = new PocketBaseBackofficeContext();

Bun.serve({
  port,
  async fetch(request: Request): Promise<Response> {
    try {
      return await handleRequest(request, ctx);
    } catch (error) {
      logger.error({ error: String(error) }, "backoffice: unhandled error");
      return new Response("Internal error", { status: 500 });
    }
  },
});

logger.info({ port }, "back-office listening");
