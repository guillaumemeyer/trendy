import { RESERVED_STOREFRONT_PATHS } from "@trendy/constants";

// ─── Slug / path sanitization (PRD §2.6, §3.4 hook rules) ────────────────────

/**
 * Sanitize a trend/store slug: lowercase, ASCII, hyphens, ≤ 64 chars.
 * The result is always a valid slug for the pb_hooks regex
 * `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` — the 64-char slice can otherwise cut
 * mid-word and leave a trailing hyphen (PRD §3.4 hook rules).
 * Reserved storefront paths (`/api`, `/admin`, `/_/`, `/terms`, `/privacy`)
 * and generic collisions are rejected by `isReservedSlug`.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
}

/** True when a slug collides with a reserved storefront path (PRD §3.4). */
export function isReservedSlug(slug: string): boolean {
  const normalized = `/${slug}`.replace(/\/+$/, "");
  return RESERVED_STOREFRONT_PATHS.some((reserved) => {
    const target = reserved.replace(/\/+$/, "");
    return normalized === target;
  });
}

/** Full slug path check used by pb_hooks before any route writes (PRD §6.6 guard). */
export function validateStoreSlug(slug: string): { ok: boolean; error?: string } {
  if (!slug || slug.length < 2) {
    return { ok: false, error: "Slug must be at least 2 characters" };
  }
  if (slug.length > 64) {
    return { ok: false, error: "Slug must be at most 64 characters" };
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    return { ok: false, error: "Slug must be lowercase alphanumeric with hyphens" };
  }
  if (isReservedSlug(slug)) {
    return { ok: false, error: `Slug '${slug}' is a reserved storefront path (PRD §2.6)` };
  }
  return { ok: true };
}
