/**
 * packages/email (PRD §6; M2 messages) — the SMTP adapter must degrade
 * gracefully when SMTP_* env vars are absent, mirroring the PRD's
 * key-optional pattern (mocked providers everywhere else).
 */

import { describe, expect, test } from "bun:test";
import { emailConfigured, getEmailConfig, sendEmail } from "../email.js";

describe("packages/email SMTP adapter (PRD §6)", () => {
  test("emailConfigured requires host, user and pass", () => {
    expect(emailConfigured({ host: "smtp.example.com", user: "u", pass: "p" })).toBe(true);
    expect(emailConfigured({ host: "smtp.example.com", user: "u", pass: "" })).toBe(false);
    expect(emailConfigured({ host: "", user: "u", pass: "p" })).toBe(false);
    expect(emailConfigured({})).toBe(false);
  });

  test("getEmailConfig defaults port and from address", () => {
    const saved: Record<string, string | undefined> = {};
    for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"] as const) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
    try {
      const config = getEmailConfig();
      expect(config.host).toBe("");
      expect(config.port).toBe(587);
      expect(config.from).toContain("trendy.example.com");
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  test("sendEmail skips without SMTP config instead of throwing", async () => {
    const result = await sendEmail(
      { to: "ada@example.com", subject: "Hi", text: "Hello" },
      { host: "", user: "", pass: "" },
    );
    expect(result.ok).toBe(false);
    expect(result.skipped).toBe(true);
    expect(result.error).toContain("SMTP");
  });
});
