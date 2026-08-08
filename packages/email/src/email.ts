/**
 * SMTP transactional email via nodemailer. Configured from SMTP_* env vars.
 * Missing SMTP config → `sendEmail` returns `{ ok: false, skipped: true }`
 * (graceful degradation, mirroring the PRD's key-optional pattern).
 */

import { logger } from "@trendy/logging";
import nodemailer from "nodemailer";

export interface EmailMessage {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
}

export interface EmailResult {
  ok: boolean;
  skipped?: boolean;
  messageId?: string;
  error?: string;
}

export interface EmailConfig {
  host?: string;
  port?: number;
  user?: string;
  pass?: string;
  from?: string;
}

export function getEmailConfig(): EmailConfig {
  return {
    host: process.env.SMTP_HOST ?? "",
    port: Number.parseInt(process.env.SMTP_PORT ?? "587", 10),
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.EMAIL_FROM ?? "Trendy <noreply@trendy.example.com>",
  };
}

export function emailConfigured(config: EmailConfig = getEmailConfig()): boolean {
  return Boolean(config.host && config.user && config.pass);
}

export async function sendEmail(
  message: EmailMessage,
  config: EmailConfig = getEmailConfig(),
): Promise<EmailResult> {
  if (!emailConfigured(config)) {
    return { ok: false, skipped: true, error: "SMTP not configured (SMTP_HOST/USER/PASS)" };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.pass },
    });
    const info = await transporter.sendMail({
      from: message.from ?? config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    logger.info({ messageId: info.messageId, to: message.to }, "email sent");
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ error: msg }, "email send failed");
    return { ok: false, error: msg };
  }
}
