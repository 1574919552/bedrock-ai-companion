import { system, world, BlockPermutation, BlockTypes, Player, Dimension, Vector3 } from "@minecraft/server";
import { validateBlueprint, type Blueprint } from "./blueprint";
import { SAMPLES } from "./samples";
import { AIR, SCAFFOLD_BLOCK, boundsOf, buildOrder, describe, missing, standSpot, tally } from "./materials";
import { Scaffold } from "./scaffold";
import { countItems, isCreative, takeOne } from "./inventory";
import { fitOrigin, foundation } from "./terrain";

const PER_TICK = 40;      // block writes per tick (undo only)
const STEP_TICKS = 3;     // one block every 3 ticks (~6.7 blocks/s) while building
const COMPANION_STEP = 6; // move the companion next to the work every N blocks
const UNDO_DEPTH = 3;

interface Snap { x: number; y: number; z: number; perm: BlockPermutation }
interface Job { dim: Dimension; handle: number; snaps: Snap[]; cleanup: () => void }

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
  onStep?: (p: Player, stand: Vector3, target: Vector3) => void;
  onEnd?: (p: Player) => void;
}

export function startBuild(p: Player, input: unknown, hooks: BuildHooks = {}): boolean {
  if (running.has(p.id)) { p.sendMessage("§cA build is already running (ai:cancel to stop)"); return false; }
  const r = validateBlueprint(input, (id) => BlockTypes.get(id) !== undefined);
  if (!r.ok) { p.sendMessage(`§cInvalid blueprint: ${r.error}`); return false; }
  const dim = p.dimension;
  const fit = fitOrigin(dim, originFor(p));
  if ("error" in fit) { p.sendMessage(`§cCannot build here: ${fit.error}`); return false; }
  const origin = fit.origin;
  const writes = buildOrder([...foundation(dim, origin, r.writes), ...r.writes]);
  const free = isCreative(p);
  const bounds = boundsOf(writes);
  const spot = standSpot(bounds, { x: p.location.x - origin.x, z: p.location.z - origin.z });
  const scaffold = new Scaffold(dim, p, origin.x + spot.x, origin.z + spot.z, origin.y, free);
  if (!free) {
    const need = tally(writes);
    need.set(SCAFFOLD_BLOCK, (need.get(SCAFFOLD_BLOCK) ?? 0) + bounds.maxY + 2); // scaffold column, returned afterwards
    const lack = missing(need, countItems(p));
    if (lack.size > 0) { p.sendMessage(`§cMissing materials: ${describe(lack)}\n§7Put them in your inventory (gathering by the companion is not implemented yet), or switch to creative.`); return false; }
  }
  const name = (input as Blueprint).name ?? "blueprint";
  const snaps: Snap[] = [];
  p.sendMessage(`§aBuilding ${name} (${writes.length} blocks${free ? ", creative: free" : ""})…`);
  hooks.onStart?.(p, origin);
  const standAt = (y: number): Vector3 => ({ x: scaffold.x + 0.5, y, z: scaffold.z + 0.5 });
  const cleanup = () => {
    hooks.onStep?.(p, standAt(scaffold.base), standAt(scaffold.base)); // climb down before the column goes away
    scaffold.clear();
  };
  const finishJob = (msg: string) => { cleanup(); finish(p, snaps); p.sendMessage(msg); hooks.onEnd?.(p); };
  let i = 0;
  const handle = system.runInterval(() => {
    const w = writes[i++];
    if (!w) { system.clearRun(handle); return finishJob(`§aDone: ${name}. ai:undo to revert.`); }
    const at = { x: origin.x + w.x, y: origin.y + w.y, z: origin.z + w.z };
    if (i % COMPANION_STEP === 1) {
      if (!scaffold.ensure(scaffold.feetFor(at.y))) { system.clearRun(handle); return finishJob("§eOut of scaffold blocks (dirt); stopped."); }
      hooks.onStep?.(p, standAt(scaffold.feetFor(at.y)), at);
    }
    const b = dim.getBlock(at);
    if (!b) return; // chunk not loaded: skip
    if (w.block !== AIR && !free && !takeOne(p, w.block)) {
      system.clearRun(handle);
      return finishJob(`§eOut of ${w.block.replace("minecraft:", "")}; stopped after ${i - 1} blocks.`);
    }
    snaps.push({ x: b.x, y: b.y, z: b.z, perm: b.permutation });
    try { b.setPermutation(BlockPermutation.resolve(w.block)); dim.spawnParticle("minecraft:villager_happy", { x: at.x + 0.5, y: at.y + 0.8, z: at.z + 0.5 }); dim.playSound("dig.wood", at); } catch { /* ignore bad state */ }
  }, STEP_TICKS);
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
      if (msg.startsWith("{")) {
        let json: unknown;
        try { json = JSON.parse(msg); } catch { return void p.sendMessage("§cInvalid JSON"); }
        startBuild(p, json, hooks);
      } else {
        const bp = SAMPLES[msg || "house"];
        if (!bp) return void p.sendMessage(`§cUnknown sample. Available: ${Object.keys(SAMPLES).join(", ")}`);
        startBuild(p, bp, hooks);
      }
    } else if (ev.id === "ai:cancel") cancelBuild(p, () => hooks.onEnd?.(p));
    else if (ev.id === "ai:undo") undoBuild(p);
  });
  // Drop state for players who leave.
  world.afterEvents.playerLeave.subscribe((e) => {
    const job = running.get(e.playerId);
    if (job) { system.clearRun(job.handle); job.cleanup(); }
    running.delete(e.playerId); undoStack.delete(e.playerId);
  });
}
