// Pure logic (no game imports): material accounting and build ordering, unit-testable in plain Node.
import type { BlockWrite } from "./blueprint";

export const FOUNDATION_BLOCK = "minecraft:cobblestone";
export const AIR = "minecraft:air";

/** Place bottom-up so the structure grows like a real build (stable order for tests). */
export function buildOrder(writes: BlockWrite[]): BlockWrite[] {
  return [...writes].sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
}

/** Count how many of each item a build needs (air costs nothing). Block id == item id for the supported blocks. */
export function tally(writes: BlockWrite[]): Map<string, number> {
  const need = new Map<string, number>();
  for (const w of writes) if (w.block !== AIR) need.set(w.block, (need.get(w.block) ?? 0) + 1);
  return need;
}

/** Items still missing given what the player has. Empty map = enough. */
export function missing(need: Map<string, number>, have: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, n] of need) {
    const short = n - (have.get(id) ?? 0);
    if (short > 0) out.set(id, short);
  }
  return out;
}

export function describe(m: Map<string, number>): string {
  return [...m].map(([id, n]) => `${id.replace("minecraft:", "")} x${n}`).join(", ");
}

/** Cells of the y==0 layer that need a foundation column underneath: [x, z] pairs, deduplicated. */
export function floorColumns(writes: BlockWrite[]): Array<[number, number]> {
  const seen = new Set<string>(), out: Array<[number, number]> = [];
  for (const w of writes) {
    if (w.y !== 0 || w.block === AIR) continue;
    const k = `${w.x},${w.z}`;
    if (!seen.has(k)) { seen.add(k); out.push([w.x, w.z]); }
  }
  return out;
}

const SOFT = /(?:^|_)(?:tallgrass|short_grass|tall_grass|fern|large_fern|vine|leaves|sapling|dead_bush|snow_layer|flower|poppy|dandelion|tulip|orchid|allium|azure_bluet|cornflower|lily|mushroom|seagrass|kelp|sweet_berry_bush|double_plant)(?:_|$)/;

/** Blocks that do not count as ground (plants, leaves, snow cover): a build replaces them. */
export function isSoftBlock(typeId: string): boolean {
  return SOFT.test(typeId.replace("minecraft:", ""));
}

export const SCAFFOLD_BLOCK = "minecraft:dirt";
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }

export function boundsOf(writes: BlockWrite[]): Bounds {
  const b: Bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, maxY: 0 };
  for (const w of writes) {
    b.minX = Math.min(b.minX, w.x); b.maxX = Math.max(b.maxX, w.x);
    b.minZ = Math.min(b.minZ, w.z); b.maxZ = Math.max(b.maxZ, w.z);
    b.maxY = Math.max(b.maxY, w.y);
  }
  return b;
}

export type Cell = { x: number; z: number };
/** How many cells outside the footprint she stands: 1 gap block so her hair, skirt and arms do not clip into the walls. */
export const GAP = 2;

/** Which side of the footprint is nearest to the target: 0 x-min, 1 x-max, 2 z-min, 3 z-max. */
export function sideOf(b: Bounds, t: Cell): number {
  const d = [t.x - b.minX, b.maxX - t.x, t.z - b.minZ, b.maxZ - t.z];
  return d.indexOf(Math.min(...d));
}

// Along a side of length <= 7 she stands in the middle (everything is within ~4 blocks); longer sides are split in bands of 5.
const along = (v: number, lo: number, hi: number) =>
  hi - lo + 1 <= 7 ? lo + Math.floor((hi - lo) / 2) : Math.min(hi, lo + Math.floor((v - lo) / 5) * 5 + 2);

/** Where she stands for a target cell (relative to the origin): right outside the nearest side. */
export function standCell(b: Bounds, t: Cell): Cell {
  switch (sideOf(b, t)) {
    case 0: return { x: b.minX - GAP, z: along(t.z, b.minZ, b.maxZ) };
    case 1: return { x: b.maxX + GAP, z: along(t.z, b.minZ, b.maxZ) };
    case 2: return { x: along(t.x, b.minX, b.maxX), z: b.minZ - GAP };
    default: return { x: along(t.x, b.minX, b.maxX), z: b.maxZ + GAP };
  }
}

/** Build one side at a time (bottom-up within a side), so she walks around the building only a few times. */
export function buildOrderBySide(writes: BlockWrite[], b: Bounds): BlockWrite[] {
  const side = new Map(writes.map((w) => [w, sideOf(b, w)] as const));
  return [...writes].sort((p, q) => side.get(p)! - side.get(q)! || p.y - q.y || p.x - q.x || p.z - q.z);
}

/** Corner waypoints for walking around the outside of the footprint (offset GAP) from one stand cell to another, the short way. */
export function routeAround(b: Bounds, from: Cell, to: Cell): Cell[] {
  const x0 = b.minX - GAP, x1 = b.maxX + GAP, z0 = b.minZ - GAP, z1 = b.maxZ + GAP, W = x1 - x0, H = z1 - z0, P = 2 * (W + H);
  const param = (c: Cell) => c.z === z0 ? c.x - x0 : c.x === x1 ? W + (c.z - z0) : c.z === z1 ? W + H + (x1 - c.x) : 2 * W + H + (z1 - c.z);
  const corners: Array<[number, Cell]> = [[0, { x: x0, z: z0 }], [W, { x: x1, z: z0 }], [W + H, { x: x1, z: z1 }], [2 * W + H, { x: x0, z: z1 }]];
  const tf = param(from), tt = param(to), fwd = (tt - tf + P) % P;
  if (fwd === 0) return [];
  const forward = fwd <= P / 2;
  const span = forward ? fwd : P - fwd;
  const out = corners
    .map(([t, c]) => ({ off: forward ? (t - tf + P) % P : (tf - t + P) % P, c }))
    .filter((k) => k.off > 0 && k.off < span)
    .sort((a, c) => a.off - c.off);
  return out.map((k) => k.c);
}
