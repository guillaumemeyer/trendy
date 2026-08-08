/**
 * M1 pipeline trigger (PRD §4.1 AC1/AC4, §9.1.4) — the "run detection now" /
 * manual entry entrypoint used by the back-office and scripts.
 *
 *   bun run m1 detect           # detect → report → score → analyze
 *   bun run m1 manual "<Title>" # manual trend → report → score → analyze
 *
 * Requires a running PocketBase (POCKETBASE_URL + PB_SERVICE_TOKEN or
 * PB_ADMIN_EMAIL/PB_ADMIN_PASSWORD). With XAI_API_KEY set, stages run through
 * the Hermes gateway; without it they degrade to the deterministic
 * fixture-backed runner (PRD §8).
 */

import { logger } from "@trendy/logging";
import { open } from "@trendy/pocketbase";
import { runM1Pipeline } from "./index.js";

const [mode, ...rest] = process.argv.slice(2);

if (mode !== "detect" && mode !== "manual") {
  console.error('usage: bun run m1 detect | manual "<title>"');
  process.exit(2);
}

await open();

if (mode === "manual") {
  const title = rest.join(" ");
  if (!title) {
    console.error('usage: bun run m1 manual "<title>"');
    process.exit(2);
  }
  const result = await runM1Pipeline({ manual: { title } });
  const trend = result.trend;
  console.log(
    JSON.stringify(
      {
        mode: "manual",
        slug: trend?.slug,
        status: trend?.status,
        has_report: Boolean(trend?.report),
        total_score: trend?.total_score,
        risk_score: trend?.risk_score,
        has_analysis: Boolean(trend?.analysis),
        stages: {
          report: result.report.succeeded,
          score: result.score.succeeded,
          analyze: result.analyze.succeeded,
        },
      },
      null,
      2,
    ),
  );
} else {
  const result = await runM1Pipeline();
  console.log(
    JSON.stringify(
      {
        mode: "detect",
        detect: {
          signals_fetched: result.detect?.signalsFetched,
          signals_new: result.detect?.signalsNew,
          trends_created: result.detect?.trendsCreated,
          degraded: result.detect?.degraded,
        },
        stages: {
          report: {
            ok: result.report.ok,
            succeeded: result.report.succeeded,
            failed: result.report.failed,
          },
          score: {
            ok: result.score.ok,
            succeeded: result.score.succeeded,
            failed: result.score.failed,
          },
          analyze: {
            ok: result.analyze.ok,
            succeeded: result.analyze.succeeded,
            failed: result.analyze.failed,
          },
        },
      },
      null,
      2,
    ),
  );
}

logger.info("m1 pipeline run finished");
