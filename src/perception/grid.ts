// Pure logic (no game imports): what she can "see" and where she can go, answered from any block source
// (a live dimension or a Snapshot). One definition of "standable", "reachable", "in the way", shared by gathering and walking.
import { isSoftBlock } from "../build/materials.ts";
import { isManMade } from "../gather/boxes.ts";

export interface Cell { id: string; air: boolean; liquid: boolean }
export type Src = (x: number, y: number, z: number) => Cell | undefined;   // undefined = unknown / not loaded
export interface V3 { x: number; y: number; z: number }

export const isSolid = (c?: Cell) => !!c && !c.air && !c.liquid && !isSoftBlock(c.id);
/** Body fits here: air or plants (tall grass, flowers), no water. */
export const passable = (c?: Cell) => !!c && !c.liquid && !isSolid(c);

/** A fixed box of blocks copied out of the world once, so many queries cost no game calls. */
export class Snapshot {
  private cells: Array<Cell | undefined>;
  readonly ox: number; readonly oy: number; readonly oz: number; readonly sx: number; readonly sy: number; readonly sz: number;
  constructor(ox: number, oy: number, oz: number, sx: number, sy: number, sz: number) {
    this.ox = ox; this.oy = oy; this.oz = oz; this.sx = sx; this.sy = sy; this.sz = sz;
    this.cells = new Array(sx * sy * sz);
  }
  private idx(x: number, y: number, z: number) {
    const i = x - this.ox, j = y - this.oy, k = z - this.oz;
    return i < 0 || j < 0 || k < 0 || i >= this.sx || j >= this.sy || k >= this.sz ? -1 : (i * this.sy + j) * this.sz + k;
  }
  set(x: number, y: number, z: number, c: Cell | undefined) { const i = this.idx(x, y, z); if (i >= 0) this.cells[i] = c; }
  src: Src = (x, y, z) => { const i = this.idx(x, y, z); return i < 0 ? undefined : this.cells[i]; };
}

/** Feet y she can stand at in column (x, z) coming from feet level `fromY`: same level, up to `maxUp` steps up (1 = a step, 3 = her jump), or a drop of up to 3. null = blocked. */
export function walkY(src: Src, x: number, z: number, fromY: number, maxUp = 1): number | null {
  const dys = [0];
  for (let u = 1; u <= maxUp; u++) dys.push(u);
  dys.push(-1, -2, -3);
  for (const dy of dys) {
    const y = fromY + dy, feet = src(x, y, z), head = src(x, y + 1, z), floor = src(x, y - 1, z);
    if (!feet || !head || !floor) return null;
    if (passable(feet) && passable(head) && isSolid(floor)) return y;
  }
  return null;
}

/** Can she walk from `a` to `b` over the ground (steps up to `maxUp`, drops) without passing through blocks? */
export function pathClear(src: Src, a: V3, b: V3, maxUp = 1): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2));
  let y = Math.floor(a.y);
  for (let i = 1; i <= n; i++) {
    const t = i / n, next = walkY(src, Math.floor(a.x + (b.x - a.x) * t), Math.floor(a.z + (b.z - a.z) * t), y, maxUp);
    if (next === null) return false;
    y = next;
  }
  return Math.abs(y - Math.floor(b.y)) <= 1;
}

/** The furthest point along the straight line a -> b that she can walk to (a itself when she cannot even start). */
export function farthestClear(src: Src, a: V3, b: V3, maxUp = 1): V3 {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2));
  let y = Math.floor(a.y), best: V3 = { x: a.x, y, z: a.z };
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, next = walkY(src, Math.floor(x), Math.floor(z), y, maxUp);
    if (next === null) break;
    y = next; best = { x, y, z };
  }
  return best;
}

const NEIGH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Every spot to stand and reach block `at`: next to it, feet 1 above to 3 below its level, solid floor. */
export function standCandidates(src: Src, at: V3): V3[] {
  const out: V3[] = [];
  for (const [dx, dz] of NEIGH) for (const dy of [0, 1, -1, -2, -3]) {
    const f = { x: at.x + dx, y: at.y + dy, z: at.z + dz };
    if (passable(src(f.x, f.y, f.z)) && passable(src(f.x, f.y + 1, f.z)) && isSolid(src(f.x, f.y - 1, f.z))) out.push({ x: f.x + 0.5, y: f.y, z: f.z + 0.5 });
  }
  return out;
}
/** First spot from `standCandidates` (null if none). */
export const standFor = (src: Src, at: V3): V3 | null => standCandidates(src, at)[0] ?? null;

/** Has the block at least one open side (so it can be seen / reached from outside)? */
export function exposed(src: Src, x: number, y: number, z: number): boolean {
  return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => passable(src(x + dx, y + dy, z + dz)));
}

/** Solid blocks between her eyes (standing at `stand`) and block `at`, nearest first: dig these out first. */
export function blockersTo(src: Src, stand: V3, at: V3): V3[] {
  const from = { x: stand.x, y: stand.y + 1.6, z: stand.z }, to = { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 };
  const n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * 4), seen = new Set<string>(), out: V3[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n, c = { x: Math.floor(from.x + (to.x - from.x) * t), y: Math.floor(from.y + (to.y - from.y) * t), z: Math.floor(from.z + (to.z - from.z) * t) };
    const k = `${c.x},${c.y},${c.z}`;
    if (seen.has(k) || (c.x === at.x && c.y === at.y && c.z === at.z)) continue;
    seen.add(k);
    if (isSolid(src(c.x, c.y, c.z))) out.push(c);
  }
  return out;
}

/** Anything a person made within `r` blocks? Then it is probably somebody's build. */
export function nearManMade(src: Src, at: V3, r = 2): boolean {
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    const c = src(at.x + dx, at.y + dy, at.z + dz);
    if (c && isManMade(c.id)) return true;
  }
  return false;
}

/** Water or lava within `r` blocks (a cube around the point)? Used to keep her away from liquids: never mine next to them, never stand next to them. */
export function nearLiquid(src: Src, at: V3, r = 1): boolean {
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    if (src(Math.floor(at.x) + dx, Math.floor(at.y) + dy, Math.floor(at.z) + dz)?.liquid) return true;
  }
  return false;
}

/** The block cell her feet are in. Her y is often like 64.9999 (floor() would give the ground block below), so ask walkY for the cell she can really stand in. */
export function feetCell(src: Src, loc: V3): V3 {
  const x = Math.floor(loc.x), z = Math.floor(loc.z), y = walkY(src, x, z, Math.round(loc.y));
  return { x, y: y ?? Math.round(loc.y), z };
}
