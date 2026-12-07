import type { Block, Dimension, Vector3 } from "@minecraft/server";
import { isDirt, isLog, isSand, isStone } from "./plan";

export type Kind = "log" | "stone" | "dirt" | "sand";
const MATCH: Record<Kind, (id: string) => boolean> = { log: isLog, stone: isStone, dirt: isDirt, sand: isSand };
export interface Target { at: Vector3; stand: Vector3; kind: Kind }

const R = 16, UP = 10, DOWN = 3;
const NEIGH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const walkable = (b: Block | undefined) => !!b && (b.isAir);

/** A cell where she can stand to reach block `at` (feet cell, air above, solid below). null if none. */
export function standFor(dim: Dimension, at: Vector3): Vector3 | null {
  for (const [dx, dz] of NEIGH) for (const dy of [0, -1, -2, -3]) {
    const f = { x: at.x + dx, y: at.y + dy, z: at.z + dz };
    const feet = dim.getBlock(f), head = dim.getBlock({ ...f, y: f.y + 1 }), floor = dim.getBlock({ ...f, y: f.y - 1 });
    if (walkable(feet) && walkable(head) && floor && !floor.isAir && !floor.isLiquid) return { x: f.x + 0.5, y: f.y, z: f.z + 0.5 };
  }
  return null;
}

/** Nearest blocks of a kind around `c`, reachable from the ground (logs: lowest 4 of each trunk). Sorted by distance. */
export function findTargets(dim: Dimension, c: Vector3, kind: Kind, limit: number): Target[] {
  const match = MATCH[kind];
  const found: Target[] = [];
  const cx = Math.floor(c.x), cz = Math.floor(c.z), cy = Math.floor(c.y);
  const baseY = new Map<string, number>();            // lowest log of each column, for trunk height limits
  for (let x = cx - R; x <= cx + R; x++) for (let z = cz - R; z <= cz + R; z++) {
    for (let y = cy - DOWN; y <= cy + UP; y++) {
      const b = dim.getBlock({ x, y, z });
      if (!b || !match(b.typeId)) continue;
      const k = `${x},${z}`;
      if (kind === "log") { if (!baseY.has(k)) baseY.set(k, y); else if (y - (baseY.get(k) as number) > 3) continue; }
      else if (!exposed(dim, b)) continue;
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
