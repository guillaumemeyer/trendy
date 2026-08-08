/**
 * Secret-leak test (PRD §7, §8): scans every git-tracked file (plus the
 * repo-local `logs/` dir when present) for high-confidence credential
 * patterns and flags any hits. Fails the build on a leak — no upstream keys
 * may live in tracked files or captured logs.
 *
 * Deliberately high-precision: only real-looking secrets are flagged, so
 * `.env.example` placeholders (`change-me-*`, `example`, `placeholder`) and
 * dev-only mock values (`pk_test_placeholder`, `whsec_trendy_dev`) pass.
 */

import { describe, expect, test } from "bun:test";

const ROOT = new URL("../", import.meta.url).pathname;

/** Real-looking credential values (high confidence, flagged unconditionally). */
const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ["Stripe live secret key", /sk_live_[A-Za-z0-9]{10,}/],
  ["Stripe live publishable key", /pk_live_[A-Za-z0-9]{10,}/],
  ["Stripe test secret key (real-looking)", /sk_test_[A-Za-z0-9]{24,}/],
  ["Slack token (xox*)", /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["GitHub PAT", /\bghp_[A-Za-z0-9]{20,}\b/],
  ["GitHub fine-grained PAT", /\bgithub_pat_[A-Za-z0-9_]{30,}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{30,}\b/],
  ["xAI API key", /\bxai-[A-Za-z0-9]{16,}\b/],
  ["OpenAI API key", /\bsk-proj-[A-Za-z0-9_-]{20,}\b/],
  ["SendGrid key", /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/],
  ["Private key block", /-----BEGIN (RSA |EC |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/],
  ["Generic long bearer token", /(?:Bearer|bearer)\s+[A-Za-z0-9._~+/=-]{40,}/],
];

/**
 * Assignment-style secrets: KEY=value lines where the value is long and not
 * obviously a placeholder. Compromised X v1.1 credentials from PRD §7 go in
 * this list verbatim once rotated values are known (the notes were shared in
 * plaintext; nothing of theirs may ship).
 */
const COMPROMISED_X_V11: string[] = [];

/** Substrings that mark a value as an intentional placeholder/dev mock. */
const PLACEHOLDER_MARKERS = [
  "change-me",
  "placeholder",
  "example",
  "your-",
  "your_",
  "xxxx",
  "xxxxx",
  "<your",
  "<insert",
  "lorem",
  "TODO",
  "FIXME",
  "test",
  "dev",
  "mock",
  "dummy",
];

function isPlaceholder(value: string): boolean {
  const v = value.toLowerCase();
  return PLACEHOLDER_MARKERS.some((m) => v.includes(m.toLowerCase()));
}

const ASSIGNMENT_PATTERN =
  /\b(api[_-]?key|secret|token|password|passwd|private[_-]?key|client[_-]?secret|access[_-]?key|auth)\b\s*[=:]\s*["']([^"'\s]{20,})["']/gi;

/** Values that are just env-var NAMES (e.g. `SPREADCONNECT_API_TOKEN`) are references, not secrets. */
const ENV_NAME_STYLE = /^[A-Z][A-Z0-9_]*$/;

interface Hit {
  file: string;
  line: number;
  kind: string;
}

async function listTrackedFiles(): Promise<string[]> {
  const proc = Bun.spawn(["git", "ls-files"], { cwd: ROOT, stdout: "pipe" });
  const out = await new Response(proc.stdout).text();
  return out
    .split("\n")
    .map((f) => f.trim())
    .filter(Boolean);
}

async function scanFile(file: string, hits: Hit[]): Promise<void> {
  const abs = `${ROOT}${file}`;
  const text = await Bun.file(abs).text();
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    for (const [kind, re] of SECRET_PATTERNS) {
      if (re.test(line)) {
        hits.push({ file, line: i + 1, kind });
      }
    }
    for (const cred of COMPROMISED_X_V11) {
      if (cred.length > 0 && line.includes(cred)) {
        hits.push({ file, line: i + 1, kind: "compromised X v1.1 credential" });
      }
    }
    ASSIGNMENT_PATTERN.lastIndex = 0;
    let m: RegExpExecArray | null;
    for (;;) {
      m = ASSIGNMENT_PATTERN.exec(line);
      if (!m) break;
      const value = m[2] ?? "";
      if (!isPlaceholder(value) && !ENV_NAME_STYLE.test(value)) {
        hits.push({ file, line: i + 1, kind: `assignment secret (${m[1]})` });
      }
    }
  }
}

describe("secret-leak scan (PRD §7, §8)", () => {
  test("no upstream credentials in tracked files or repo logs", async () => {
    const files = await listTrackedFiles();
    expect(files.length).toBeGreaterThan(100);

    const hits: Hit[] = [];
    for (const file of files) {
      // Skip non-text / generated assets and vendored reference dumps.
      if (/\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|lockb)$/.test(file)) continue;
      await scanFile(file, hits);
    }

    // Repo-local captured logs (git-ignored) must also be clean.
    for (const dir of ["logs"]) {
      const walk = new Bun.Glob(`${dir}/**/*`).scan({ cwd: ROOT, absolute: false });
      for await (const rel of walk) {
        if (!(await Bun.file(`${ROOT}${rel}`).exists())) continue;
        await scanFile(rel, hits);
      }
    }

    const summary = hits
      .slice(0, 20)
      .map((h) => `  ${h.file}:${h.line} — ${h.kind}`)
      .join("\n");
    expect(hits, `secret-leak hits:\n${summary}`).toEqual([]);
  });
});
