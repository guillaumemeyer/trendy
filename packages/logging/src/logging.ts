import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import pino from "pino";
import {
  isDevelopment,
  logFileTransportEnabled,
  logLevel,
} from "@trendy/configuration";

async function ensureLogsDirectory(): Promise<string> {
  const logsDir = join(process.cwd(), "logs");
  await mkdir(logsDir, { recursive: true });
  return logsDir;
}

async function createLogger(): Promise<pino.Logger> {
  if (isDevelopment) {
    const targets: pino.TransportTargetOptions[] = [
      {
        target: "pino-pretty",
        level: logLevel,
        options: {
          colorize: true,
          levelFirst: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        },
      },
    ];

    if (logFileTransportEnabled) {
      const logsDir = await ensureLogsDirectory();
      const logFilePath = join(
        logsDir,
        `app-${new Date().toISOString().split("T")[0]}.log`,
      );
      targets.push({
        target: "pino/file",
        level: logLevel,
        options: { destination: logFilePath, mkdir: true },
      });
    }

    return pino({ level: logLevel }, pino.transport({ targets }));
  }

  return pino({ level: logLevel });
}

let loggerInstance: pino.Logger = pino({ level: logLevel });

createLogger()
  .then((log) => {
    loggerInstance = log;
  })
  .catch((error) => {
    console.error("Failed to initialize file logging:", error);
  });

export const logger = new Proxy({} as pino.Logger, {
  get(_target, prop) {
    return loggerInstance[prop as keyof pino.Logger];
  },
});

export type Logger = pino.Logger;
