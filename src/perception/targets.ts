// Pure logic: which blocks around her are worth gathering, and from where. Works on any Src.
import { isDirt, isLog, isSand, isStone } from "../gather/plan.ts";
import { exposed, standFor, type Src, type V3 } from "./grid.ts";

export type Kind = "log" | "stone" | "dirt" | "sand" | "dig";
export interface Target { at: V3; stand: V3; kind: Kind; via?: V3; direct?: boolean }   // direct: dig it as is, no blocker check; via: walk here first, level, before going to `stand` (a step down: go over the edge, then drop)
export const MATCH: Record<Kind, (id: string) => boolean> = { dig: (id) => id !== "minecraft:air" && !id.includes("bedrock"), log: isLog, stone: isStone, dirt: isDirt, sand: isSand };

export const RANGE = 16, UP = 10, DOWN = 3;

/** A trunk with leaves around its top is a tree; a log column without leaves is somebody's building. */
export function isTree(src: Src, x: number, y: number, z: number): boolean {
  let top = y;
  while (top < y + 14 && isLog(src(x, top + 1, z)?.id ?? "")) top++;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 1; dy++)
    if (src(x + dx, top + dy, z + dz)?.id.endsWith("_leaves")) return true;
  return false;
}

/** All candidate blocks of `kind` within RANGE of `c` that have a place to stand, closest first (a trunk bottom-up). */
export function findTargets(src: Src, c: V3, kind: Kind, isProtected: (x: number, y: number, z: number) => boolean, limit = 600): Target[] {
  const match = MATCH[kind], found: Target[] = [], baseY = new Map<string, number>(), tree = new Map<string, boolean>();
  const cx = Math.floor(c.x), cz = Math.floor(c.z), cy = Math.floor(c.y);
  for (let x = cx - RANGE; x <= cx + RANGE; x++) for (let z = cz - RANGE; z <= cz + RANGE; z++) for (let y = cy - DOWN; y <= cy + UP; y++) {
    const cell = src(x, y, z);
    if (!cell || !match(cell.id) || isProtected(x, y, z)) continue;
    const k = `${x},${z}`;
    if (kind === "log") {
      if (!baseY.has(k)) { baseY.set(k, y); tree.set(k, isTree(src, x, y, z)); } else if (y - (baseY.get(k) as number) > 3) continue;
      if (!tree.get(k)) continue;
    } else if (!exposed(src, x, y, z)) continue;
    const stand = standFor(src, { x, y, z });
    if (stand) found.push({ at: { x, y, z }, stand, kind });
  }
  const d = (t: Target) => Math.hypot(t.at.x - c.x, t.at.z - c.z) + Math.abs(t.at.y - c.y) * 0.5;
  found.sort((a, b) => d(a) - d(b) || a.at.y - b.at.y);
  return found.slice(0, limit);
}

/** Tidy digging order for surface blocks: a compact square-ish patch around the closest block (the `count` nearest by Chebyshev distance),
 *  taken row by row, every other row reversed. The result is a flat shallow pit, not a winding ditch. */
export function sweepOrder(cands: Target[], count: number): Target[] {
  if (cands.length === 0) return [];
  const a = cands[0].at;
  const cheb = (t: Target) => Math.max(Math.abs(t.at.x - a.x), Math.abs(t.at.z - a.z));
  const patch = [...cands].sort((p, q) => cheb(p) - cheb(q) || Math.hypot(p.at.x - a.x, p.at.z - a.z) - Math.hypot(q.at.x - a.x, q.at.z - a.z)).slice(0, count);
  const rows = [...new Set(patch.map((t) => t.at.z))].sort((p, q) => p - q);
  return rows.flatMap((z, i) => patch.filter((t) => t.at.z === z).sort((p, q) => (i % 2 === 0 ? p.at.x - q.at.x : q.at.x - p.at.x)));
}
