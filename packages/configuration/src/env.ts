import process from "node:process";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set in environment variables`);
  }
  return value;
}

export function optionalEnv(name: string, defaultValue = ""): string {
  return process.env[name] ?? defaultValue;
}

export function intEnv(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw) {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? defaultValue : parsed;
}

export function boolEnv(name: string, defaultValue = false): boolean {
  const raw = process.env[name];
  if (raw === undefined) {
    return defaultValue;
  }
  return raw === "true";
}

export function listEnv(
  name: string,
  options: { defaultValue?: string; separator?: string } = {},
): string[] {
  const { defaultValue = "", separator = "," } = options;
  return (process.env[name] ?? defaultValue)
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** `true` when the value is missing, empty, or an explicit placeholder. */
export function isUnsetOrPlaceholder(value: string | undefined): boolean {
  if (!value) {
    return true;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return true;
  }
  return /^(change-me|changeme|your-|xxx|placeholder)/i.test(trimmed);
}

export const nodeEnv = optionalEnv("NODE_ENV", "development");
export const isDevelopment = nodeEnv === "development";
export const isProduction = nodeEnv === "production";
export const logLevel = optionalEnv("LOG_LEVEL", "info");
export const logFileTransportEnabled = boolEnv("LOG_FILE_TRANSPORT", false);
