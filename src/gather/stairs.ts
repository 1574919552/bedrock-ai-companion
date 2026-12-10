// Pure logic (no game imports): digging DOWN as a staircase, one step per column, so she can always walk back up.
// A step down from feet level y at (x,z) into the neighbour column: dig its blocks at y (head room) and y-1 (the new standing spot);
// the block at y-2 must stay solid as the new floor.
import { diggable } from "./plan.ts";
import { isSolid, nearLiquid, nearManMade, type Src, type V3 } from "../perception/grid.ts";

export const MAX_DEPTH = 10;                    // never deeper than this below where she started
export const DIRS: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export interface StairStep { to: V3; head: V3; up: V3; floor: V3; dir: number }   // up: the cell above `head` (dig it too, so she can walk level into the new column and then step down)   // to: feet cell after the step (block coords); head: block above it (dug first); dig `to` after
const open = (id: string) => id === "minecraft:air";

/** Next step down from `pos` (feet cell, block coords) heading `dir` (0..3; the opposite of `prev` is never used). null = not safe to go that way. */
export function stairStep(src: Src, pos: V3, dir: number, isProtected: (x: number, y: number, z: number) => boolean, floorLimit: number, can: (id: string) => boolean = diggable): StairStep | null {
  const [dx, dz] = DIRS[dir];
  const head = { x: pos.x + dx, y: pos.y, z: pos.z + dz }, to = { x: head.x, y: pos.y - 1, z: head.z }, floor = { x: head.x, y: pos.y - 2, z: head.z }, up = { x: head.x, y: pos.y + 1, z: head.z };
  if (to.y < floorLimit) return null;
  const u = src(up.x, up.y, up.z), h = src(head.x, head.y, head.z), t = src(to.x, to.y, to.z), f = src(floor.x, floor.y, floor.z);
  if (!u || !h || !t || !f) return null;                                     // not loaded
  if (u.liquid || (isSolid(u) && !can(u.id)) || h.liquid || t.liquid || f.liquid || !isSolid(f)) return null;     // water below, a cave below, or lava: do not
  if (!isSolid(t) || !(open(h.id) || can(h.id)) || !can(t.id)) return null; // ores, buildings, bedrock ... stop here
  for (const c of [up, head, to, floor]) {
    if (isProtected(c.x, c.y, c.z) || nearManMade(src, c) || nearLiquid(src, c)) return null;
  }
  return { to, head, up, floor, dir };
}

/** Choose the next step: keep going the same way if possible, else try the sides (never straight back). */
export function nextStep(src: Src, pos: V3, prevDir: number | undefined, isProtected: (x: number, y: number, z: number) => boolean, floorLimit: number, can: (id: string) => boolean = diggable): StairStep | null {
  const back = prevDir === undefined ? -1 : prevDir ^ 1;                   // DIRS pairs are (0,1) (2,3): xor 1 is the opposite
  const order = prevDir === undefined ? [0, 1, 2, 3] : [prevDir, ...[0, 1, 2, 3].filter((d) => d !== prevDir && d !== back)];
  for (const d of order) { const s = stairStep(src, pos, d, isProtected, floorLimit, can); if (s) return s; }
  return null;
}

export interface StairJob { at: V3; last: boolean; step: StairStep }   // last: this is the `to` cell; after it is dug she may step down
/** What to dig next for the staircase: head room (up), then the cell in front (head), then the floor cell she will stand in (to). Always in this order, so she never walks into a block. */
export function stairJob(src: Src, pos: V3, dir: number | undefined, isProtected: (x: number, y: number, z: number) => boolean, floorLimit: number, can: (id: string) => boolean = diggable): StairJob | null {
  const step = nextStep(src, pos, dir, isProtected, floorLimit, can);
  if (!step) return null;
  for (const c of [step.up, step.head]) { const cell = src(c.x, c.y, c.z); if (cell && isSolid(cell)) return { at: c, last: false, step }; }
  return { at: step.to, last: true, step };
}
