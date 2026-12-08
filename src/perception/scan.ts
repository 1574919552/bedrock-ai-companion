import type { Block, Dimension, Vector3 } from "@minecraft/server";
import { Snapshot, type Cell, type Src } from "./grid";
import { DOWN, MATCH, RANGE, UP, type Target } from "./targets";

const cache = new Map<string, Cell>();
export const AIR_CELL: Cell = { id: "minecraft:air", air: true, liquid: false };
export function toCell(b: Block): Cell {
  const key = `${b.typeId}|${b.isAir ? 1 : 0}${b.isLiquid ? 1 : 0}`;
  let c = cache.get(key);
  if (!c) { c = { id: b.typeId, air: b.isAir, liquid: b.isLiquid }; cache.set(key, c); }
  return c;
}

/** Block source straight from the world (a game call per lookup: fine for a few lookups per tick). */
export const liveSrc = (dim: Dimension): Src => (x, y, z) => { const b = dim.getBlock({ x, y, z }); return b ? toCell(b) : undefined; };

/** Copies the blocks around `c` into a Snapshot a few columns per tick, so there is no lag spike. */
export class Scan {
  readonly snap: Snapshot;
  private x: number;
  private readonly x1: number;
  constructor(private dim: Dimension, c: Vector3, private perTick = 3) {
    const m = RANGE + 3, cx = Math.floor(c.x), cz = Math.floor(c.z), cy = Math.floor(c.y);
    const y0 = cy - DOWN - 4, y1 = cy + UP + 4;
    this.snap = new Snapshot(cx - m, y0, cz - m, 2 * m + 1, y1 - y0 + 1, 2 * m + 1);
    this.x = cx - m; this.x1 = cx + m;
  }
  /** Scan a few more columns. True when the whole box is copied. */
  step(): boolean {
    const s = this.snap, to = Math.min(this.x + this.perTick - 1, this.x1);
    for (let x = this.x; x <= to; x++) for (let z = s.oz; z < s.oz + s.sz; z++) for (let y = s.oy; y < s.oy + s.sy; y++) {
      const b = this.dim.getBlock({ x, y, z });
      if (b) s.set(x, y, z, toCell(b));
    }
    this.x = to + 1;
    return this.x > this.x1;
  }
}

/** Is the block still what we saw (checked live, right before breaking it)? */
export function stillThere(dim: Dimension, t: Target): boolean {
  const b = dim.getBlock(t.at);
  return !!b && MATCH[t.kind](b.typeId);
}
