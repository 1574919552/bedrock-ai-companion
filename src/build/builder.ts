import { system, world, BlockPermutation, BlockTypes, Player, Dimension, Vector3 } from "@minecraft/server";
import { validateBlueprint, type Blueprint } from "./blueprint";
import { SAMPLES } from "./samples";
import { AIR, SCAFFOLD_BLOCK, boundsOf, buildOrderBySide, describe, missing, routeAround, standCell, tally, type Cell } from "./materials";
import { Scaffold } from "./scaffold";
import { countItems, isCreative, takeOne } from "./inventory";
import { blocksBody, fitOrigin, foundation, groundY } from "./terrain";
import { markBuilt } from "../gather/protect";
import { pickSite, type Col } from "./site";
import { hasWork, isLog, planGather, type GatherPlan } from "../gather/plan";

const PER_TICK = 40;      // block writes per tick (undo only)
const STEP_TICKS = 3;     // pause between two placed blocks (ticks)
const UNDO_DEPTH = 3;

interface Snap { x: number; y: number; z: number; perm: BlockPermutation }
interface Job { dim: Dimension; handle: number; snaps: Snap[]; cleanup: () => void }

const lastBuild = new Map<string, { input: unknown; origin: Vector3 }>();   // for ai:build resume (cancelled or stopped builds)
const parts = new Map<string, { n: number; got: string[]; at: number }>();   // ai:bp pieces of a model-designed blueprint
const MAX_BP_JSON = 12000;
const running = new Map<string, Job>();   // playerId -> active job
const undoStack = new Map<string, Snap[][]>();

/** Process items a few per tick; returns the interval handle. */
function chunked<T>(items: T[], fn: (t: T) => void, done: () => void): number {
  let i = 0;
  const handle = system.runInterval(() => {
    for (let n = 0; n < PER_TICK && i < items.length; n++, i++) fn(items[i]);
    if (i >= items.length) { system.clearRun(handle); done(); }
  }, 1);
  return handle;
}

/** Build origin: 3 blocks in front of the player along the dominant horizontal view axis. */
export function originFor(p: Player): Vector3 {
  const d = p.getViewDirection();
  const dx = Math.abs(d.x) > Math.abs(d.z) ? Math.sign(d.x) : 0;
  const dz = dx === 0 ? Math.sign(d.z) || 1 : 0;
  return { x: Math.floor(p.location.x) + dx * 3, y: Math.floor(p.location.y), z: Math.floor(p.location.z) + dz * 3 };
}

export interface BuildHooks {
  onStart?: (p: Player, origin: Vector3) => void;
  /** stand = where she should be (feet), target = block being placed. */
  /** Returns true once she is in place (the build waits for her). `snap` = hop there at once. */
  onStep?: (p: Player, stand: Vector3, target: Vector3, holding: string, snap?: boolean) => boolean;
  onEnd?: (p: Player) => void;
  /** Gather missing materials, then call done(ok). When absent, missing materials just stop the build. */
  gather?: (p: Player, plan: GatherPlan, done: (ok: boolean) => void) => void;
}

export interface StartOpts { origin?: Vector3; here?: boolean }

/** Column height + penalty for site picking: water 50, trunk 6; null when there is no ground. */
function liveCol(dim: Dimension, refY: number): (x: number, z: number) => Col | null {
  return (x, z) => {
    for (let y = refY + 6; y > refY - 10; y--) {
      const b = dim.getBlock({ x, y, z });
      if (!b) return null;
      if (b.isLiquid) return { y: y + 1, bad: 50 };
      if (blocksBody(b)) return { y: y + 1, bad: isLog(b.typeId) ? 6 : 0 };
    }
    return null;
  };
}

export function startBuild(p: Player, input: unknown, hooks: BuildHooks = {}, gathered = false, opts: StartOpts = {}): boolean {
  if (running.has(p.id)) { p.sendMessage("§cA build is already running (ai:cancel to stop)"); return false; }
  const r = validateBlueprint(input, (id) => BlockTypes.get(id) !== undefined);
  if (!r.ok) { p.sendMessage(`§cInvalid blueprint: ${r.error}`); return false; }
  const dim = p.dimension;
  let origin: Vector3;
  if (opts.origin) origin = opts.origin;
  else {
    let want = originFor(p);
    if (!opts.here) {   // bumpy ground, a pond or trees at the pointed spot: pick a flatter spot close by
      const fp = boundsOf(r.writes), site = pickSite(liveCol(dim, want.y), { minX: fp.minX, maxX: fp.maxX, minZ: fp.minZ, maxZ: fp.maxZ }, { x: want.x, z: want.z });
      if (site && site.moved > 0) { want = { x: site.x, y: want.y, z: site.z }; p.sendMessage(`§7Picked a flatter, drier spot ${site.moved} blocks away.`); }
    }
    const fit = fitOrigin(dim, want);
    if ("error" in fit) { p.sendMessage(`§cCannot build here: ${fit.error}`); return false; }
    origin = fit.origin;
  }
  const all = [...foundation(dim, origin, r.writes), ...r.writes];
  const bounds = boundsOf(all);
  const writes = buildOrderBySide(all, bounds);
  // Trees in the way: leaves are cleared before building (restored by ai:undo); a trunk inside the building box means "move".
  const leaves: Vector3[] = [];
  for (let x = bounds.minX - 1; x <= bounds.maxX + 1; x++) for (let z = bounds.minZ - 1; z <= bounds.maxZ + 1; z++) for (let y = 0; y <= bounds.maxY + 1; y++) {
    const b = dim.getBlock({ x: origin.x + x, y: origin.y + y, z: origin.z + z });
    if (!b) continue;
    if (b.typeId.endsWith("_leaves")) leaves.push({ x: b.x, y: b.y, z: b.z });
    else if (isLog(b.typeId) && x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ) { p.sendMessage(`§cA tree trunk is in the way at ${b.x} ${b.y} ${b.z}. Move a few blocks away and try again.`); return false; }
  }
  const free = isCreative(p);
  const first0 = standCell(bounds, writes[0]);
  const scaffold = new Scaffold(dim, p, origin.x + first0.x, origin.z + first0.z, origin.y, free);
  if (!free) {
    const need = tally(writes);
    need.set(SCAFFOLD_BLOCK, (need.get(SCAFFOLD_BLOCK) ?? 0) + bounds.maxY + 3); // scaffold column, returned afterwards
    const lack = missing(need, countItems(p));
    if (lack.size > 0) {
      const plan = planGather(lack);
      if (gathered || !hooks.gather || !hasWork(plan) || plan.unsupported.size > 0) {
        const hint = plan.unsupported.size > 0 ? `\n§7She cannot gather these herself: ${describe(plan.unsupported)}` : "";
        p.sendMessage(`§cMissing materials: ${describe(lack)}${hint}\n§7Put them in your inventory, or switch to creative.`); return false;
      }
      p.sendMessage(`§eMissing ${describe(lack)}; she goes to gather it first.`);
      hooks.gather(p, plan, (ok) => { if (ok && p.isValid) startBuild(p, input, hooks, true, { origin }); else if (p.isValid) p.sendMessage("§cGathering did not finish; build not started."); });
      return true;
    }
  }
  const name = (input as Blueprint).name ?? "blueprint";
  const snaps: Snap[] = [];
  for (const l of leaves) { const b = dim.getBlock(l); if (b) { snaps.push({ x: b.x, y: b.y, z: b.z, perm: b.permutation }); try { b.setType("minecraft:air"); } catch { /* ignore */ } } }
  if (leaves.length > 0) p.sendMessage(`§7Cleared ${leaves.length} leaf blocks in the way.`);
  p.sendMessage(`§aBuilding ${name} (${writes.length} blocks${free ? ", creative: free" : ""})…`);
  hooks.onStart?.(p, origin);
  lastBuild.set(p.id, { input, origin });
  const cleanup = () => scaffold.clear(); // cancel / leave: remove what is left at once (she cannot be hurt by the fall)
  const finishJob = (msg: string) => { cleanup(); finish(p, snaps); p.sendMessage(msg); hooks.onEnd?.(p); };
  const toWorld = (c: Cell, y: number): Vector3 => ({ x: origin.x + c.x + 0.5, y, z: origin.z + c.z + 0.5 });
  // Ground under every stand spot: on a slope each side of the building is at its own height, and a trunk or rock may sit on the ring she walks around.
  const groundOf = (c: Cell) => groundY(dim, origin.x + c.x, origin.z + c.z, origin.y + 3) ?? origin.y;
  const roomAt = (c: Cell) => {
    const y = groundY(dim, origin.x + c.x, origin.z + c.z, origin.y + 3);
    if (y === null) return false;
    const f = dim.getBlock({ x: origin.x + c.x, y, z: origin.z + c.z }), h = dim.getBlock({ x: origin.x + c.x, y: y + 1, z: origin.z + c.z });
    return !!f && !!h && !blocksBody(f) && !blocksBody(h);
  };
  const resolved = new Map<string, Cell>();
  /** The stand spot, moved outwards (up to 3 blocks) when something solid stands on it. Decided once per spot, so the scaffold column does not change the answer later. */
  const resolve = (c: Cell): Cell => {
    const key = `${c.x},${c.z}`, hit = resolved.get(key);
    if (hit) return hit;
    const sx = c.x < bounds.minX ? -1 : c.x > bounds.maxX ? 1 : 0, sz = c.z < bounds.minZ ? -1 : c.z > bounds.maxZ ? 1 : 0;
    let out = c;
    for (let k = 0; k <= 3; k++) { const cand = { x: c.x + sx * k, z: c.z + sz * k }; if (roomAt(cand)) { out = cand; break; } }
    resolved.set(key, out);
    return out;
  };
  let i = 0, cool = 0, curCell: Cell | undefined, route: Vector3[] = [];
  const handle = system.runInterval(() => {
    if (cool > 0) { cool--; return; }
    const w = writes[i];
    const climbDown = (target: Vector3, holdId: string) => { // one step down the column: remove the top block, hop down one
      scaffold.lowerOne();
      hooks.onStep?.(p, toWorld(curCell ?? { x: scaffold.x - origin.x, z: scaffold.z - origin.z }, scaffold.standY()), target, holdId, true);
      cool = 3;
    };
    if (!w) {
      if (scaffold.standY() > scaffold.base) return climbDown({ x: scaffold.x, y: scaffold.base, z: scaffold.z }, ""); // climb down before finishing
      system.clearRun(handle); lastBuild.delete(p.id); return finishJob(`§aDone: ${name}. ai:undo to revert.`);
    }
    const at = { x: origin.x + w.x, y: origin.y + w.y, z: origin.z + w.z };
    const there = dim.getBlock(at);
    if (there && (w.block === AIR ? there.isAir : there.typeId === w.block)) { i++; return; }   // already there (resume): nothing to do
    const cell = resolve(standCell(bounds, w));
    if (!curCell || cell.x !== curCell.x || cell.z !== curCell.z) { // next side: climb down, walk around the corner(s), start a new column
      if (curCell && scaffold.standY() > scaffold.base) return climbDown(at, w.block); // climb down the old column first
      const prev = curCell;
      curCell = cell;
      scaffold.moveTo(origin.x + cell.x, origin.z + cell.z);
      route = [...(prev ? routeAround(bounds, prev, cell).map(resolve) : []), cell].map((c) => toWorld(c, groundOf(c)));
    }
    if (route.length) { if (hooks.onStep?.(p, route[0], at, w.block) ?? true) route.shift(); return; }
    if (scaffold.standY() < scaffold.feetFor(at.y)) { // climb one block up the column
      if (!scaffold.raiseOne()) { system.clearRun(handle); return finishJob("§eOut of scaffold blocks (dirt); stopped."); }
      hooks.onStep?.(p, toWorld(cell, scaffold.standY()), at, w.block, true);
      cool = 2; return;
    }
    if (!(hooks.onStep?.(p, toWorld(cell, scaffold.standY()), at, w.block) ?? true)) return; // still walking / turning
    i++;
    const b = dim.getBlock(at);
    if (!b) return; // chunk not loaded: skip
    if (w.block !== AIR && !free && !takeOne(p, w.block)) {
      system.clearRun(handle);
      return finishJob(`§eOut of ${w.block.replace("minecraft:", "")}; stopped after ${i - 1} blocks.`);
    }
    snaps.push({ x: b.x, y: b.y, z: b.z, perm: b.permutation });
    try { b.setPermutation(BlockPermutation.resolve(w.block)); if (w.block !== AIR) markBuilt(b.x, b.y, b.z); dim.spawnParticle("minecraft:villager_happy", { x: at.x + 0.5, y: at.y + 0.8, z: at.z + 0.5 }); dim.playSound("dig.wood", at); } catch { /* ignore bad state */ }
    cool = STEP_TICKS - 1;
  }, 1);
  running.set(p.id, { dim, handle, snaps, cleanup });
  return true;
}

function finish(p: Player, snaps: Snap[]) {
  running.delete(p.id);
  const st = undoStack.get(p.id) ?? [];
  st.push(snaps);
  while (st.length > UNDO_DEPTH) st.shift();
  undoStack.set(p.id, st);
}

export function cancelBuild(p: Player, onEnd?: () => void) {
  const job = running.get(p.id);
  if (!job) return p.sendMessage("§eNo build running");
  system.clearRun(job.handle);
  job.cleanup();
  finish(p, job.snaps);
  p.sendMessage("§eBuild cancelled (placed blocks can be undone with ai:undo)");
  onEnd?.();
}

export function undoBuild(p: Player) {
  if (running.has(p.id)) return p.sendMessage("§cCancel the running build first");
  const snaps = undoStack.get(p.id)?.pop();
  if (!snaps) return p.sendMessage("§eNothing to undo");
  const dim = p.dimension;
  chunked([...snaps].reverse(), (s) => {
    try { dim.getBlock(s)?.setPermutation(s.perm); } catch { /* ignore */ }
  }, () => p.sendMessage("§aUndone"));
}

export function registerBuilder(hooks: BuildHooks = {}) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player)) return;
    if (ev.id === "ai:build") {
      const msg = ev.message.trim();
      if (msg === "resume") {
        const last = lastBuild.get(p.id);
        if (!last) return void p.sendMessage("§eNothing to resume");
        p.sendMessage("§7Resuming the last build where it stopped…");
        startBuild(p, last.input, hooks, false, { origin: last.origin });
      } else if (msg.startsWith("{")) {
        let json: unknown;
        try { json = JSON.parse(msg); } catch { return void p.sendMessage("§cInvalid JSON"); }
        startBuild(p, json, hooks);
      } else {
        const bp = SAMPLES[msg || "house"];
        if (!bp) return void p.sendMessage(`§cUnknown sample. Available: ${Object.keys(SAMPLES).join(", ")}`);
        startBuild(p, bp, hooks);
      }
    } else if (ev.id === "ai:bp") {   // ai:bp <i>/<n> <text> : a blueprint designed by the model, in pieces (the bridge cannot send one very long command)
      const m = /^(\d+)\/(\d+) ([\s\S]*)$/.exec(ev.message);
      if (!m) return;
      const i = Number(m[1]), n = Number(m[2]);
      let cur = parts.get(p.id);
      if (i === 1 || !cur || cur.n !== n || system.currentTick - cur.at > 600) cur = { n, got: [], at: system.currentTick };
      if (i !== cur.got.length + 1 || n > 60) { parts.delete(p.id); return void p.sendMessage("§cDesign pieces arrived out of order; ask again."); }
      cur.got.push(m[3]); cur.at = system.currentTick; parts.set(p.id, cur);
      if (i < n) return;
      parts.delete(p.id);
      const text = cur.got.join("");
      if (text.length > MAX_BP_JSON) return void p.sendMessage("§cThat design is too big.");
      let json: unknown;
      try { json = JSON.parse(text); } catch { return void p.sendMessage("§cThe design could not be read."); }
      startBuild(p, json, hooks);   // validated again here: block ids, deny list, size limits
    } else if (ev.id === "ai:cancel") cancelBuild(p, () => hooks.onEnd?.(p));
    else if (ev.id === "ai:undo") undoBuild(p);
  });
  // Drop state for players who leave.
  world.afterEvents.playerLeave.subscribe((e) => {
    const job = running.get(e.playerId);
    if (job) { system.clearRun(job.handle); job.cleanup(); }
    running.delete(e.playerId); undoStack.delete(e.playerId); lastBuild.delete(e.playerId);
  });
}
