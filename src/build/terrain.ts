import type { Block, Dimension, Vector3 } from "@minecraft/server";
import { FOUNDATION_BLOCK, floorColumns, isSoftBlock } from "./materials";
import type { BlockWrite } from "./blueprint";

const solid = (b: Block) => !b.isAir && !b.isLiquid && !isSoftBlock(b.typeId);

/** Would this block stop her body from standing here (solid, not water or a plant)? */
export const blocksBody = (b: Block) => solid(b);

const MAX_DOWN = 12;     // how far to scan for ground
const MAX_FOUNDATION = 4; // deepest foundation column we are willing to fill

/** y of the first free cell above solid, non-liquid ground, scanning down from startY. null if none or water. */
export function groundY(dim: Dimension, x: number, z: number, startY: number): number | null {
  for (let y = startY; y > startY - MAX_DOWN; y--) {
    const b = dim.getBlock({ x, y, z });
    if (!b) return null; // chunk not loaded
    if (b.isLiquid) return null;
    if (solid(b)) return y + 1;
  }
  return null;
}

/** Snap the build origin to the ground. Returns null (with reason) when the spot is unsuitable. */
export function fitOrigin(dim: Dimension, o: Vector3): { origin: Vector3 } | { error: string } {
  const y = groundY(dim, o.x, o.z, o.y + 3);
  if (y === null) return { error: "no solid ground here (water, void or unloaded chunk)" };
  return { origin: { x: o.x, y, z: o.z } };
}

/** Extra writes that fill empty/soft cells under the y==0 floor down to solid ground. */
export function foundation(dim: Dimension, origin: Vector3, writes: BlockWrite[]): BlockWrite[] {
  const extra: BlockWrite[] = [];
  for (const [x, z] of floorColumns(writes)) {
    for (let dy = 1; dy <= MAX_FOUNDATION; dy++) {
      const b = dim.getBlock({ x: origin.x + x, y: origin.y - dy, z: origin.z + z });
      if (!b || b.isLiquid || solid(b)) break;
      extra.push({ x, y: -dy, z, block: FOUNDATION_BLOCK });
    }
  }
  return extra;
}
