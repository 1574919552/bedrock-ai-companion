// Pure logic (no game imports): "ore sense". Find the wanted ore within a few blocks (even behind rock) and plan a short tunnel branch to it.
import { nearLiquid, type Src, type V3 } from "../perception/grid.ts";
import { oreKind, type OreKind } from "./ore.ts";
import type { Leg } from "./fishbone.ts";

export const SENSE_R = 9;      // horizontal range
export const SENSE_UP = 2;     // she senses this far above the tunnel floor …
export const SENSE_DOWN = 8;   // … and this far below
export const MAX_DETOUR = 12;  // longest side tunnel for one ore

/** Wanted ores around `c`, nearest first. Never ores next to water/lava or protected blocks. */
export function senseOres(src: Src, c: V3, kind: OreKind, isProtected: (x: number, y: number, z: number) => boolean, skip?: Set<string>): V3[] {
  const out: Array<V3 & { d: number }> = [];
  for (let dx = -SENSE_R; dx <= SENSE_R; dx++) for (let dz = -SENSE_R; dz <= SENSE_R; dz++) for (let dy = -SENSE_DOWN; dy <= SENSE_UP; dy++) {
    const o = { x: c.x + dx, y: c.y + dy, z: c.z + dz }, cell = src(o.x, o.y, o.z);
    if (!cell || oreKind(cell.id) !== kind || skip?.has(`${o.x},${o.y},${o.z}`) || isProtected(o.x, o.y, o.z) || nearLiquid(src, o)) continue;
    out.push({ ...o, d: Math.hypot(dx, dz) + Math.abs(dy) * 0.7 });
  }
  return out.sort((a, b) => a.d - b.d).map(({ x, y, z }) => ({ x, y, z }));
}

/** Side tunnel at the floor level of `from`: along x then z until the ore is next to the tunnel (above/below it she has to stand right over it). Empty = nothing to dig / too far. */
export function detourLegs(from: V3, ore: V3, branchId: number): Leg[] {
  const dy = ore.y - from.y;
  if (dy < -1 || dy > 2) return [];
  const near = dy === 0 || dy === 1 ? 1 : 0;
  const legs: Leg[] = [];
  let p = { ...from };
  for (let i = 0; i < MAX_DETOUR + 2; i++) {
    if (Math.abs(ore.x - p.x) + Math.abs(ore.z - p.z) <= near) return legs;
    const dx = ore.x - p.x, dz = ore.z - p.z;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const step = alongX ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dz) };
    const to = { x: p.x + step.x, y: p.y, z: p.z + step.z };
    legs.push({ from: p, to, kind: "branch", branch: branchId, dir: alongX ? (dx > 0 ? 0 : 1) : (dz > 0 ? 2 : 3) });
    p = to;
  }
  return [];
}
