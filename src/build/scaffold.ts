import { BlockPermutation, EntityComponentTypes, ItemStack, Player, type Dimension } from "@minecraft/server";
import { SCAFFOLD_BLOCK } from "./materials";
import { takeOne } from "./inventory";
import { groundY } from "./terrain";

/** A temporary dirt column the companion stands on, so she can reach higher layers like a real player. */
export class Scaffold {
  readonly base: number;      // y of the ground-level standing cell
  private top: number;        // highest placed column cell
  private placed = 0;

  constructor(private dim: Dimension, private p: Player, readonly x: number, readonly z: number, fallbackY: number, private free: boolean) {
    this.base = groundY(dim, x, z, fallbackY + 3) ?? fallbackY;
    this.top = this.base - 1;
  }

  /** Raise the column so that her feet are at feetY. False if she ran out of scaffold blocks. */
  ensure(feetY: number): boolean {
    while (this.top < feetY - 1) {
      const y = this.top + 1;
      const b = this.dim.getBlock({ x: this.x, y, z: this.z });
      if (!b) return false;
      if (!this.free && !takeOne(this.p, SCAFFOLD_BLOCK)) return false;
      try { b.setPermutation(BlockPermutation.resolve(SCAFFOLD_BLOCK)); } catch { return false; }
      this.top = y; this.placed++;
    }
    return true;
  }

  /** Feet y she should stand at for a block at targetY (never below ground). */
  feetFor(targetY: number): number { return Math.max(this.base, targetY); }

  /** Remove the column and give the blocks back. */
  clear(): void {
    for (let y = this.top; y >= this.base; y--) {
      try { this.dim.getBlock({ x: this.x, y, z: this.z })?.setPermutation(BlockPermutation.resolve("minecraft:air")); } catch { /* ignore */ }
    }
    if (!this.free && this.placed > 0) {
      const c = this.p.getComponent(EntityComponentTypes.Inventory)?.container;
      try { c?.addItem(new ItemStack(SCAFFOLD_BLOCK, this.placed)); } catch { /* inventory full */ }
    }
    this.top = this.base - 1; this.placed = 0;
  }
}
