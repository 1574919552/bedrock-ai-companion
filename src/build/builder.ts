import { system, world, BlockPermutation, BlockTypes, Player, Dimension, Vector3 } from "@minecraft/server";
import { validateBlueprint, type Blueprint } from "./blueprint";
import { SAMPLES } from "./samples";

const PER_TICK = 40;      // block writes per tick (server stays responsive)
const UNDO_DEPTH = 3;

interface Snap { x: number; y: number; z: number; perm: BlockPermutation }
interface Job { dim: Dimension; handle: number; snaps: Snap[] }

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

export function startBuild(p: Player, input: unknown, origin: Vector3 = originFor(p), onStart?: (o: Vector3) => void, onEnd?: () => void): boolean {
  if (running.has(p.id)) { p.sendMessage("§cA build is already running (ai:cancel to stop)"); return false; }
  const r = validateBlueprint(input, (id) => BlockTypes.get(id) !== undefined);
  if (!r.ok) { p.sendMessage(`§cInvalid blueprint: ${r.error}`); return false; }
  const name = (input as Blueprint).name ?? "blueprint";
  const dim = p.dimension, snaps: Snap[] = [];
  p.sendMessage(`§aBuilding ${name} (${r.writes.length} blocks)…`);
  onStart?.(origin);
  const handle = chunked(r.writes, (w) => {
    const b = dim.getBlock({ x: origin.x + w.x, y: origin.y + w.y, z: origin.z + w.z });
    if (!b) return; // chunk not loaded
    snaps.push({ x: b.x, y: b.y, z: b.z, perm: b.permutation });
    try { b.setPermutation(BlockPermutation.resolve(w.block)); } catch { /* ignore bad state */ }
  }, () => { finish(p, snaps); p.sendMessage(`§aDone: ${name}. ai:undo to revert.`); onEnd?.(); });
  running.set(p.id, { dim, handle, snaps });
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

export function registerBuilder(onBuildStart?: (p: Player, o: Vector3) => void, onBuildEnd?: (p: Player) => void) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player)) return;
    if (ev.id === "ai:build") {
      const msg = ev.message.trim();
      if (msg.startsWith("{")) {
        let json: unknown;
        try { json = JSON.parse(msg); } catch { return void p.sendMessage("§cInvalid JSON"); }
        startBuild(p, json, undefined, (o) => onBuildStart?.(p, o), () => onBuildEnd?.(p));
      } else {
        const bp = SAMPLES[msg || "house"];
        if (!bp) return void p.sendMessage(`§cUnknown sample. Available: ${Object.keys(SAMPLES).join(", ")}`);
        startBuild(p, bp, undefined, (o) => onBuildStart?.(p, o), () => onBuildEnd?.(p));
      }
    } else if (ev.id === "ai:cancel") cancelBuild(p, () => onBuildEnd?.(p));
    else if (ev.id === "ai:undo") undoBuild(p);
  });
  // Drop state for players who leave.
  world.afterEvents.playerLeave.subscribe((e) => {
    const job = running.get(e.playerId);
    if (job) system.clearRun(job.handle);
    running.delete(e.playerId); undoStack.delete(e.playerId);
  });
}
