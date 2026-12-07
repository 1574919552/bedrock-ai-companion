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

const BAND = 3; // she shifts along the wall every BAND blocks instead of every block

/** Where the builder stands for a target cell (relative to the origin): right outside the nearest side of the footprint,
 *  shifted along the wall in bands of BAND blocks, so every target is within arm's reach (~4 blocks). */
export function standCell(b: Bounds, t: { x: number; z: number }): { x: number; z: number } {
  const band = (v: number, lo: number, hi: number) => Math.min(hi, lo + Math.floor((v - lo) / BAND) * BAND + 1);
  const sides = [
    { d: t.x - b.minX, x: b.minX - 1, z: band(t.z, b.minZ, b.maxZ) },
    { d: b.maxX - t.x, x: b.maxX + 1, z: band(t.z, b.minZ, b.maxZ) },
    { d: t.z - b.minZ, x: band(t.x, b.minX, b.maxX), z: b.minZ - 1 },
    { d: b.maxZ - t.z, x: band(t.x, b.minX, b.maxX), z: b.maxZ + 1 },
  ];
  sides.sort((a, c) => a.d - c.d); // smallest distance to a side = nearest side
  return { x: sides[0].x, z: sides[0].z };
}
