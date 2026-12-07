// Pure logic (no game imports): protected regions as bounding boxes. Unit-testable in plain Node.
export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
export const JOIN_POINT = 6, JOIN_BOX = 3, MAX_BOXES = 300;

const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.max(a0, b0) - Math.min(a1, b1));
const dist = (a: Box, b: Box) => Math.max(gap(a.x0, a.x1, b.x0, b.x1), gap(a.y0, a.y1, b.y0, b.y1), gap(a.z0, a.z1, b.z0, b.z1));
const union = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), z1: Math.max(a.z1, b.z1) });
const inside = (b: Box, x: number, y: number, z: number) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1;

export const containsPoint = (list: Box[], x: number, y: number, z: number) => list.some((b) => inside(b, x, y, z));

/** Add a point: join the nearest box within JOIN_POINT (or start a new one), then merge boxes that now lie within JOIN_BOX. True if anything changed. */
export function addPoint(list: Box[], x: number, y: number, z: number): boolean {
  if (containsPoint(list, x, y, z)) return false;
  const p: Box = { x0: x, y0: y, z0: z, x1: x, y1: y, z1: z };
  let best = -1, bd = Infinity;
  list.forEach((b, i) => { const d = dist(b, p); if (d <= JOIN_POINT && d < bd) { bd = d; best = i; } });
  if (best < 0) list.push(p); else list[best] = union(list[best], p);
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < list.length && !merged; i++) for (let j = i + 1; j < list.length; j++) {
      if (dist(list[i], list[j]) <= JOIN_BOX) { list[i] = union(list[i], list[j]); list.splice(j, 1); merged = true; break; }
    }
  }
  while (list.length > MAX_BOXES) list.shift();
  return true;
}

/** Items that mean a person has been here: gathering stays 2 blocks away from them. */
export const isManMade = (id: string) =>
  /(planks|slab|stairs|fence|door|glass|brick|cobblestone|wool|concrete|terracotta|torch|lantern|chest|barrel|crafting_table|furnace|smoker|_bed$|ladder|sign|wall$|polished|smooth|stripped|carpet|scaffolding|campfire|bookshelf|anvil|button|lever|rail|pressure_plate|hay_block|chiseled|cut_|lectern|loom|composter|banner|frame|painting|cauldron|bell)/.test(id.replace("minecraft:", ""));
