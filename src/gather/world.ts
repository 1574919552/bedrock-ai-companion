import type { Block, Dimension, Vector3 } from "@minecraft/server";
import { isProtected } from "./protect";
import { isManMade } from "./boxes";
import { isSoftBlock } from "../build/materials";
import { isDirt, isLog, isSand, isStone } from "./plan";

export type Kind = "log" | "stone" | "dirt" | "sand" | "dig";
const MATCH: Record<Kind, (id: string) => boolean> = { dig: (id) => id !== "minecraft:air" && !id.includes("bedrock"), log: isLog, stone: isStone, dirt: isDirt, sand: isSand };
export interface Target { at: Vector3; stand: Vector3; kind: Kind }

const R = 16, UP = 10, DOWN = 3;
const NEIGH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const walkable = (b: Block | undefined) => !!b && (b.isAir || isSoftBlock(b.typeId)); // tall grass and flowers do not stop her

/** A cell where she can stand to reach block `at` (feet cell, air above, solid below). null if none. */
export function standFor(dim: Dimension, at: Vector3): Vector3 | null {
  for (const [dx, dz] of NEIGH) for (const dy of [0, 1, -1, -2, -3]) {
    const f = { x: at.x + dx, y: at.y + dy, z: at.z + dz };
    const feet = dim.getBlock(f), head = dim.getBlock({ ...f, y: f.y + 1 }), floor = dim.getBlock({ ...f, y: f.y - 1 });
    if (walkable(feet) && walkable(head) && floor && !floor.isAir && !floor.isLiquid) return { x: f.x + 0.5, y: f.y, z: f.z + 0.5 };
  }
  return null;
}

/** Nearest blocks of a kind around `c`, reachable from the ground (logs: lowest 4 of each trunk). Sorted by distance. */
export const RANGE = R;
/** Scan only the columns x0..x1 (default: the whole range), so a big scan can be spread over several ticks. */
export function findTargets(dim: Dimension, c: Vector3, kind: Kind, limit: number, xFrom = Math.floor(c.x) - R, xTo = Math.floor(c.x) + R): Target[] {
  const match = MATCH[kind];
  const found: Target[] = [];
  const cx = Math.floor(c.x), cz = Math.floor(c.z), cy = Math.floor(c.y);
  const naturalTree = new Map<string, boolean>();
  const baseY = new Map<string, number>();            // lowest log of each column, for trunk height limits
  for (let x = xFrom; x <= xTo; x++) for (let z = cz - R; z <= cz + R; z++) {
    for (let y = cy - DOWN; y <= cy + UP; y++) {
      const b = dim.getBlock({ x, y, z });
      if (!b || !match(b.typeId) || isProtected(x, y, z)) continue;
      const k = `${x},${z}`;
      if (kind === "log") { if (!baseY.has(k)) { baseY.set(k, y); naturalTree.set(k, isTree(dim, x, y, z)); } else if (y - (baseY.get(k) as number) > 3) continue; }
      else if (!exposed(dim, b)) continue;
      if (kind === "log" && !naturalTree.get(k)) continue;
      const stand = standFor(dim, b);
      if (stand) found.push({ at: { x, y, z }, stand, kind });
    }
  }
  const d = (t: Target) => Math.hypot(t.at.x - c.x, t.at.z - c.z) + Math.abs(t.at.y - c.y) * 0.5;
  found.sort((a, b) => d(a) - d(b) || a.at.y - b.at.y);   // closest first; within a trunk bottom-up
  return found.slice(0, limit);
}

function exposed(dim: Dimension, b: Block): boolean {
  return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => dim.getBlock({ x: b.x + dx, y: b.y + dy, z: b.z + dz })?.isAir);
}

/** Is `t` still the block we saw (another break or growth may have changed it)? */
export function stillThere(dim: Dimension, t: Target): boolean {
  const b = dim.getBlock(t.at);
  return !!b && MATCH[t.kind](b.typeId);
}

const isSolid = (b: Block | undefined) => !!b && !b.isAir && !b.isLiquid && !isSoftBlock(b.typeId);

/** Feet y she can stand at in column (x, z) when coming from feet level `fromY`: same level, one step up, or down up to 3. null = blocked. */
export function walkY(dim: Dimension, x: number, z: number, fromY: number): number | null {
  for (const dy of [0, 1, -1, -2, -3]) {
    const y = fromY + dy;
    const feet = dim.getBlock({ x, y, z }), head = dim.getBlock({ x, y: y + 1, z }), floor = dim.getBlock({ x, y: y - 1, z });
    if (!feet || !head || !floor) return null;
    if (!isSolid(feet) && !isSolid(head) && !feet.isLiquid && isSolid(floor)) return y;
  }
  return null;
}

/** Can she walk from `a` to `b` over the ground (steps up one block, drops down), without going through blocks? */
export function pathClear(dim: Dimension, a: Vector3, b: Vector3): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2));
  let y = Math.floor(a.y);
  for (let i = 1; i <= n; i++) {
    const t = i / n, next = walkY(dim, Math.floor(a.x + (b.x - a.x) * t), Math.floor(a.z + (b.z - a.z) * t), y);
    if (next === null) return false;
    y = next;
  }
  return Math.abs(y - Math.floor(b.y)) <= 1;
}

/** Solid blocks between her eyes (standing at `stand`) and the target block, nearest first: she has to dig these out first. */
export function blockersTo(dim: Dimension, stand: Vector3, at: Vector3): Vector3[] {
  const from = { x: stand.x, y: stand.y + 1.6, z: stand.z }, to = { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 };
  const n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * 4), seen = new Set<string>(), out: Vector3[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n, c = { x: Math.floor(from.x + (to.x - from.x) * t), y: Math.floor(from.y + (to.y - from.y) * t), z: Math.floor(from.z + (to.z - from.z) * t) };
    const k = `${c.x},${c.y},${c.z}`;
    if (seen.has(k) || (c.x === at.x && c.y === at.y && c.z === at.z)) continue;
    seen.add(k);
    if (isSolid(dim.getBlock(c))) out.push(c);
  }
  return out;
}

/** A trunk with leaves around its top is a tree; a log column without leaves is somebody's building. */
function isTree(dim: Dimension, x: number, y: number, z: number): boolean {
  let top = y;
  while (top < y + 14 && isLog(dim.getBlock({ x, y: top + 1, z })?.typeId ?? "")) top++;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 1; dy++)
    if (dim.getBlock({ x: x + dx, y: top + dy, z: z + dz })?.typeId.endsWith("_leaves")) return true;
  return false;
}

/** Anything a person made within `r` blocks (planks, glass, torches ...)? Then it is probably somebody's build: leave it alone. */
export function nearManMade(dim: Dimension, at: Vector3, r = 2): boolean {
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    const id = dim.getBlock({ x: at.x + dx, y: at.y + dy, z: at.z + dz })?.typeId;
    if (id && isManMade(id)) return true;
  }
  return false;
}
