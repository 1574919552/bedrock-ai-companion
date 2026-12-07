import { BlockPermutation, EntityComponentTypes, ItemStack, Player, type Dimension } from "@minecraft/server";
import { SCAFFOLD_BLOCK } from "./materials";
import { takeOne } from "./inventory";
import { groundY } from "./terrain";

/** A temporary dirt column the companion stands on, so she can reach higher layers like a real player. */
export class Scaffold {
  base = 0;                   // y of the ground-level standing cell
  private top = 0;            // highest placed column cell
  private placed = 0;

  constructor(private dim: Dimension, private p: Player, public x: number, public z: number, private fallbackY: number, private free: boolean) {
    this.reset();
  }

  private reset() {
    this.base = groundY(this.dim, this.x, this.z, this.fallbackY + 3) ?? this.fallbackY;
    this.top = this.base - 1; this.placed = 0;
  }

  /** Move the column: remove the old one (blocks returned) and start a new one at (x, z). No-op if unchanged. */
  moveTo(x: number, z: number): void {
    if (x === this.x && z === this.z) return;
    this.clear();
    this.x = x; this.z = z;
    this.reset();
  }

  /** y of her feet when standing on top of the column (ground level when there is none). */
  standY(): number { return this.top + 1; }

  /** Add one block on top of the column (she must be moved up by one right after). False if out of blocks. */
  raiseOne(): boolean {
    const y = this.top + 1;
    const b = this.dim.getBlock({ x: this.x, y, z: this.z });
    if (!b) return false;
    if (!this.free && !takeOne(this.p, SCAFFOLD_BLOCK)) return false;
    try { b.setPermutation(BlockPermutation.resolve(SCAFFOLD_BLOCK)); } catch { return false; }
    this.top = y; this.placed++;
    return true;
  }

  /** Remove the top block of the column and give it back, so she can climb down one step at a time. */
  lowerOne(): void {
    if (this.top < this.base) return;
    try { this.dim.getBlock({ x: this.x, y: this.top, z: this.z })?.setPermutation(BlockPermutation.resolve("minecraft:air")); } catch { /* ignore */ }
    this.top--;
    if (this.placed > 0) {
      this.placed--;
      if (!this.free) { try { this.p.getComponent(EntityComponentTypes.Inventory)?.container?.addItem(new ItemStack(SCAFFOLD_BLOCK, 1)); } catch { /* inventory full */ } }
    }
  }

  /** Feet y she should stand at for a block at targetY (never below ground). */
  feetFor(targetY: number): number { return Math.max(this.base, targetY - 1); }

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
