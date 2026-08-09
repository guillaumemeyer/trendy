/**
 * Structural check on the Hermes skill inventory (PRD §10.1): every skill a
 * SKILL.md under `skills/` declares as a dependency must resolve to an
 * existing skill in the repo. A dangling reference would make the Hermes
 * agent fail a skill lookup on the live path (XAI_API_KEY set), so this test
 * keeps the graph closed.
 *
 * Resolution rules (mirroring the Hermes skills mount `./skills`):
 *  - `path/name`  → `skills/path/name/SKILL.md` or `skills/path/name/` (dir)
 *  - bare `name`  → `skills/<any-category>/name/SKILL.md`
 *  - a trailing `(note)` on the dependency line is stripped
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

const ROOT = new URL("../", import.meta.url).pathname;
const SKILLS_DIR = join(ROOT, "skills");

function walkSkillFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkSkillFiles(full));
    else if (entry === "SKILL.md") out.push(full);
  }
  return out;
}

function parseDependencies(markdown: string): string[] {
  const block = markdown.match(/^dependencies:\n((?:^  - .*\n?)+)/m);
  if (!block) return [];
  return block[1]!
    .split("\n")
    .map((line) => line.trim().replace(/^- /, ""))
    .filter(Boolean)
    .map((line) => line.replace(/\s*\(.*\)\s*$/, "").trim());
}

function skillExists(ref: string): boolean {
  const direct = join(SKILLS_DIR, ref, "SKILL.md");
  if (existsSync(direct)) return true;
  const dir = join(SKILLS_DIR, ref);
  if (existsSync(dir) && statSync(dir).isDirectory()) return true;
  // Vendored guidance file (IMPORTED.md "Vendor as-is"): skills/<ref>.md.
  if (existsSync(`${dir}.md`)) return true;
  // Bare name: search any category directory for <name>/SKILL.md.
  const name = ref.includes("/") ? ref.split("/").pop()! : ref;
  return walkSkillFiles(SKILLS_DIR).some((file) => file.endsWith(`/${name}/SKILL.md`));
}

describe("skill dependency graph (PRD §10.1)", () => {
  const skillFiles = walkSkillFiles(SKILLS_DIR);
  test("the skills inventory is non-empty", () => {
    expect(skillFiles.length).toBeGreaterThan(0);
  });

  test("every declared dependency resolves to a skill in the repo", () => {
    const dangling: string[] = [];
    for (const file of skillFiles) {
      const deps = parseDependencies(readFileSync(file, "utf8"));
      for (const dep of deps) {
        if (!skillExists(dep)) dangling.push(`${file.replace(SKILLS_DIR + "/", "")} -> ${dep}`);
      }
    }
    expect(dangling).toEqual([]);
  });
});
