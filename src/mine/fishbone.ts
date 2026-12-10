// Pure logic (no game imports): fishbone mining. Stairs down to the ore level, then a main tunnel (1 wide, 2 high) with a side branch
// to the left and right every `spacing` columns. With spacing 3 every stone block is next to some tunnel, so every ore in the area shows.
import { nextStep, DIRS } from "../gather/stairs.ts";
import { blockersTo, isSolid, nearLiquid, nearManMade, type Src, type V3 } from "../perception/grid.ts";
import { isOre } from "./ore.ts";

export interface MineOpts { y: number; len: number; branchLen: number; spacing: number; can: (id: string) => boolean }
export interface Leg { from: V3; to: V3; kind: "down" | "main" | "branch"; branch: number; dir: number }
type Prot = (x: number, y: number, z: number) => boolean;

const at = (p: V3, dir: number, n = 1): V3 => ({ x: p.x + DIRS[dir][0] * n, y: p.y, z: p.z + DIRS[dir][1] * n });
const sides = (dir: number) => (dir < 2 ? [2, 3] : [0, 1]);

/** May she dig out `to` (feet cell) and walk into it? Floor must be solid, no liquid near, no buildings or protected blocks. */
export function legOk(src: Src, to: V3, isProtected: Prot, can: (id: string) => boolean): boolean {
  const head = { x: to.x, y: to.y + 1, z: to.z }, floor = { x: to.x, y: to.y - 1, z: to.z };
  const a = src(to.x, to.y, to.z), b = src(head.x, head.y, head.z), f = src(floor.x, floor.y, floor.z);
  if (!a || !b || !f || !isSolid(f) || f.liquid) return false;
  if (!(a.air || can(a.id)) || !(b.air || can(b.id))) return false;
  return [to, head, floor].every((c) => !isProtected(c.x, c.y, c.z) && !nearLiquid(src, c) && !nearManMade(src, c));
}

/** The walk plan, produced one leg at a time. Call next(), dig, then done(leg). */
export class Fishbone {
  pos: V3; dir = 0; col = 0; phase: "down" | "main" = "down"; bonesDone = 0;
  private queue: Leg[] = []; private branchId = 0; private prevDir: number | undefined;
  private o: MineOpts;
  constructor(start: V3, o: MineOpts) { this.pos = start; this.o = o; }

  /** Next leg to dig, or null when the pattern is complete or it is unsafe to continue. */
  next(src: Src, isProtected: Prot): Leg | null {
    for (;;) {
      if (this.queue.length === 0 && !this.refill(src, isProtected)) return null;
      const leg = this.queue[0];
      if (leg.kind === "down" || legOk(src, leg.to, isProtected, this.o.can)) return leg;
      if (leg.kind === "main") { this.queue = []; return null; }       // main tunnel blocked (water, building, ore-less void): that is the end
      this.queue = this.queue.filter((l) => l.branch !== leg.branch);  // a branch is blocked: skip the rest of it, carry on
    }
  }
  private refill(src: Src, isProtected: Prot): boolean {
    if (this.phase === "down") {
      if (this.pos.y > this.o.y) {
        const s = nextStep(src, this.pos, this.prevDir, isProtected, this.o.y, this.o.can);
        if (!s) return false;
        this.queue.push({ from: this.pos, to: s.to, kind: "down", branch: 0, dir: s.dir });
        return true;
      }
      this.phase = "main"; this.dir = this.prevDir ?? 0;
    }
    if (this.col >= this.o.len) return false;
    this.queue.push({ from: this.pos, to: at(this.pos, this.dir), kind: "main", branch: 0, dir: this.dir });
    return true;
  }
  /** Dig a side tunnel first (ore sense). Blocked legs only drop this detour. */
  detour(legs: Leg[]): void { this.queue.unshift(...legs); }
  newBranchId(): number { return ++this.branchId; }
  /** The wanted ore is deeper than the tunnel: stairs down to that level, then the main tunnel goes on from there. */
  dive(y: number): void { if (y < this.pos.y && this.phase === "main" && this.queue.every((l) => l.kind !== "down")) { this.o.y = y; this.phase = "down"; this.queue = []; this.col = 0; } }
  /** The pattern ended without the wanted ore: carry the main tunnel on for another `len` columns. */
  extend(): boolean { if (this.phase !== "main" || this.queue.length > 0 || this.col < this.o.len) return false; this.col = 0; return true; }
  /** The leg at the head of the queue was dug and she stepped in. */
  done(leg: Leg): void {
    if (this.queue[0] === leg) this.queue.shift();
    if (leg.kind === "branch") return;
    this.pos = leg.to; this.prevDir = leg.dir;
    if (leg.kind !== "main") return;
    this.col++;
    if (this.col % this.o.spacing !== 0) return;
    const legs: Leg[] = [];
    for (const s of sides(this.dir)) {
      const id = ++this.branchId;
      for (let j = 1; j <= this.o.branchLen; j++) legs.push({ from: at(this.pos, s, j - 1), to: at(this.pos, s, j), kind: "branch", branch: id, dir: s });
    }
    this.queue.unshift(...legs); this.bonesDone++;
  }
}

/** Ores she can see from `stand` (feet cell) right next to the open cells `cells`: not behind rock, within arm's reach, not near liquid. */
export function visibleOres(src: Src, stand: V3, cells: V3[], isProtected: Prot, reach = 4.5): V3[] {
  const eye = { x: stand.x + 0.5, y: stand.y + 1.6, z: stand.z + 0.5 }, seen = new Set<string>(), out: V3[] = [];
  for (const c of cells) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    const o = { x: c.x + dx, y: c.y + dy, z: c.z + dz }, k = `${o.x},${o.y},${o.z}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const cell = src(o.x, o.y, o.z);
    if (!cell || !isOre(cell.id) || isProtected(o.x, o.y, o.z) || nearLiquid(src, o)) continue;
    if (Math.hypot(o.x + 0.5 - eye.x, o.y + 0.5 - eye.y, o.z + 0.5 - eye.z) > reach) continue;
    if (blockersTo(src, { x: stand.x + 0.5, y: stand.y, z: stand.z + 0.5 }, o).length === 0) out.push(o);
  }
  return out;
}
