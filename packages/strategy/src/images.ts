/**
 * Preview image URL builders (PRD §4.5/§4.7 — low-res first, HD at live;
 * §6.9 Unsplash source pattern). Deterministic per seed so re-runs and tests
 * are stable. The xAI image API lane plugs in behind the same signatures.
 */

const UNSPLASH_BASE = "https://images.unsplash.com/photo-";

/** FNV-1a hash → stable positive int from any seed string. */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic Unsplash-style photo id for a seed. */
export function photoIdFor(seed: string): number {
  return 1500_000_000 + (hashSeed(seed) % 900_000_000);
}

/** LOW-RES preview (strategy stage — bounded cost, PRD §4.5). */
export function previewImageUrl(seed: string, w = 400, q = 60): string {
  return `${UNSPLASH_BASE}${photoIdFor(seed)}?w=${w}&q=${q}&auto=format&fit=crop`;
}

/** Final HD asset (only after Store review approval — PRD §4.7). */
export function hdImageUrl(seed: string): string {
  return previewImageUrl(seed, 1200, 80);
}
