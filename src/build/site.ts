// Pure logic (no game imports): pick a flat, dry, tree-free spot for a building near where the player pointed.
export interface Col { y: number; bad: number }          // ground height (first free cell) and a penalty (water 50, trunk 6)
export type ColFn = (x: number, z: number) => Col | null; // null = no ground / not loaded
export interface Foot { minX: number; maxX: number; minZ: number; maxZ: number }
export interface Site { x: number; z: number; score: number; moved: number }

const MARGIN = 1;

/** How bad it is to build with the footprint's corner at (ox,oz): height spread + water + trunks (+1 block margin around). */
export function siteScore(col: ColFn, f: Foot, ox: number, oz: number): number {
  const ys: number[] = []; let bad = 0;
  for (let x = f.minX - MARGIN; x <= f.maxX + MARGIN; x++) for (let z = f.minZ - MARGIN; z <= f.maxZ + MARGIN; z++) {
    const c = col(ox + x, oz + z);
    if (!c) { bad += 50; continue; }
    bad += c.bad;
    const inside = x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ;
    if (inside) ys.push(c.y);
  }
  if (ys.length === 0) return 1e9;
  ys.sort((a, b) => a - b);
  const med = ys[ys.length >> 1];
  return ys.reduce((s, y) => s + Math.min(Math.abs(y - med), 4) * (Math.abs(y - med) > 1 ? 2 : 1), 0) + bad;
}

/** The pointed spot when it is fine, else the best nearby spot when clearly better; null when nothing is usable. */
export function pickSite(col: ColFn, f: Foot, at: { x: number; z: number }, radius = 8): Site | null {
  const cache = new Map<string, Col | null>();
  const memo: ColFn = (x, z) => { const k = `${x},${z}`; if (cache.has(k)) return cache.get(k) ?? null; const c = col(x, z); cache.set(k, c); return c; };
  const here = siteScore(memo, f, at.x, at.z);
  if (here <= 2) return { x: at.x, z: at.z, score: here, moved: 0 };
  let best: Site | null = null;
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
    const d = Math.hypot(dx, dz);
    if (d > radius) continue;
    const s = siteScore(memo, f, at.x + dx, at.z + dz) + d * 0.5;
    if (!best || s < best.score) best = { x: at.x + dx, z: at.z + dz, score: s, moved: Math.round(d) };
  }
  if (best && best.score + 3 < here) return best;
  return here < 1e8 ? { x: at.x, z: at.z, score: here, moved: 0 } : null;
}
