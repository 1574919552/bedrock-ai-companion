import { Player, system, world, type Vector3 } from "@minecraft/server";
import { isProtected } from "../gather/protect";
import { give, type GatherHooks } from "../gather/gather";
import { blockersTo, feetCell, isSolid } from "../perception/grid";
import { liveSrc } from "../perception/scan";
import { entityOf } from "../companion/companion";
import { Fishbone, visibleOres, type Leg } from "./fishbone";
import { detourLegs, senseOres } from "./xray";
import { BEST_Y, ORE_KINDS, blockDrop, isOre, mineable, oreKind, type OreKind } from "./ore";

const GIVE_UP = 240;
export interface MineRequest { ore?: OreKind; count: number; y?: number; len: number; branchLen: number; spacing: number; fast: boolean }
interface Job { at: Vector3; stand: Vector3; leg?: Leg; via?: Vector3 }

const jobs = new Map<string, { handle: number; stop: () => void }>();
export const isMining = (p: Player) => jobs.has(p.id);
const center = (v: Vector3): Vector3 => ({ x: Math.floor(v.x) + 0.5, y: Math.floor(v.y), z: Math.floor(v.z) + 0.5 });

/** Fishbone mining: stairs down to the ore level, then a main tunnel with branches; ores she can see are mined (veins followed), everything else goes to the owner. */
export function startMine(p: Player, req: MineRequest, hooks: GatherHooks, done: (ok: boolean) => void): void {
  if (jobs.has(p.id)) return void p.sendMessage("§cShe is already busy (ai:cancel to stop)");
  const dim = p.dimension, body = entityOf(p), origin = body?.location ?? p.location, src = liveSrc(dim);
  const start = feetCell(src, origin);
  const y = req.y ?? (req.ore ? BEST_Y[req.ore] : start.y - 10);
  const fb = new Fishbone(start, { y, len: req.len, branchLen: req.branchLen, spacing: req.spacing, can: mineable });
  const bag = new Map<string, number>(), oreGot: Record<string, number> = {};
  const ticks = (req.fast ? 0.4 : 1) * 14;
  const pending: Array<{ at: Vector3; stand: Vector3 }> = [];   // ores she has seen and will mine next (and where she stands to do it)
  const tried = new Set<string>();                     // ores already scheduled by the ore sense
  let lastSense = "", extended = 0;
  let cur: Job | undefined, goal: Job | undefined, swing = 0, waited = 0, fails = 0, dug = 0;
  const wanted = () => (req.ore ? oreGot[req.ore] ?? 0 : 0);
  hooks.start?.(p);
  p.sendMessage(`§eMining ${req.ore ?? "tunnel"}: down to y=${y}, then main tunnel ${req.len} with branches ${req.branchLen} every ${req.spacing} blocks.`);
  const finish = (ok: boolean) => {
    system.clearRun(handle); jobs.delete(p.id);
    for (const [id, n] of bag) give(p, id, n);
    const ores = Object.entries(oreGot).map(([k, n]) => `${k} ${n}`).join(", ") || "no ore";
    const short = req.ore && wanted() < req.count;
    p.sendMessage(`${short ? "§e" : "§a"}Mining ${short ? `stopped: only ${wanted()}/${req.count} ${req.ore} found` : "done"}: ${ores}; dug ${dug} blocks (everything is in your inventory).`);
    const b = entityOf(p);
    if (b?.isValid) { try { b.teleport(origin, { dimension: dim }); } catch { /* ignore */ } }   // the way back is long: put her at the entrance
    hooks.end?.(p);
    done(ok);
  };
  const look = (stand: Vector3, cells: Vector3[]) => pending.push(...visibleOres(src, { x: Math.floor(stand.x), y: Math.floor(stand.y), z: Math.floor(stand.z) }, cells, isProtected).map((at) => ({ at, stand: center(stand) })));
  /** Ore sense: the wanted ore somewhere near (behind rock too)? Dig a side tunnel to it, or go down to its level. */
  const sense = () => {
    if (!req.ore || fb.phase !== "main") return;
    const key = `${fb.pos.x},${fb.pos.y},${fb.pos.z}`;
    if (key === lastSense) return;
    lastSense = key;
    const o = senseOres(src, fb.pos, req.ore, isProtected, tried)[0];
    if (!o) return;
    if (o.y - fb.pos.y < -1) { fb.dive(o.y); p.sendMessage(`§7She senses ${req.ore} ${fb.pos.y - o.y} blocks below and heads down.`); return; }
    tried.add(`${o.x},${o.y},${o.z}`);
    const legs = detourLegs(fb.pos, o, fb.newBranchId());
    if (legs.length > 0) { fb.detour(legs); p.sendMessage(`§7She senses ${req.ore} ${legs.length} blocks away and digs towards it.`); }
  };
  const pick = (): Job | undefined => {
    while (pending.length) {
      const o = pending.shift() as { at: Vector3; stand: Vector3 };
      if (isOre(src(o.at.x, o.at.y, o.at.z)?.id ?? "")) return o;
    }
    sense();
    const leg = fb.next(src, isProtected);
    if (!leg) return undefined;
    const stand = center(leg.from), b = entityOf(p)?.location;
    const via = leg.kind === "down" && b && b.y - stand.y > 0.5 && Math.hypot(b.x - stand.x, b.z - stand.z) < 1.8 ? { x: stand.x, y: b.y, z: stand.z } : undefined;   // level over the edge first, then drop
    const up = { x: leg.to.x, y: leg.from.y + 1, z: leg.to.z }, upId = src(up.x, up.y, up.z);
    if (leg.kind === "down" && upId && isSolid(upId)) return { at: up, stand, via };   // head room above the next step
    return { at: leg.to, stand, leg, via };
  };
  const handle = system.runInterval(() => {
    if (!p.isValid) { system.clearRun(handle); jobs.delete(p.id); return; }
    if (req.ore && wanted() >= req.count) return finish(true);
    if (!cur) {
      cur = goal ?? pick(); goal = undefined; swing = 0; waited = 0;
      if (!cur && req.ore && wanted() < req.count && extended < 3 && fb.extend()) { extended++; p.sendMessage(`§7Not enough ${req.ore} yet, she carries the main tunnel on.`); cur = pick(); }
      if (!cur) return finish(!req.ore || wanted() >= req.count);
    }
    if (++waited > GIVE_UP) { cur = undefined; if (++fails >= 3) { p.sendMessage("§eShe keeps getting stuck, so she stopped."); finish(false); } return; }
    if (cur.via) { if (!hooks.walk(p, cur.via, cur.at, false)) return; cur.via = undefined; }
    if (!hooks.walk(p, cur.stand, cur.at)) return;
    const block = dim.getBlock(cur.at);
    if (!block) { cur = undefined; fails++; return; }
    if (block.isAir && !cur.leg) { cur = undefined; return; }                    // ore already gone
    if (swing === 0) {
      const [blocker] = blockersTo(src, cur.stand, cur.at);
      if (blocker) { goal = cur; cur = { at: blocker, stand: cur.stand }; waited = 0; return; }
    }
    const air = block.isAir;
    if (!air && ++swing < Math.max(4, Math.round(ticks * (isOre(block.typeId) ? 1.4 : 1)))) { if (swing % 5 === 0) dim.playSound("dig.stone", cur.at); return; }
    if (!air) {
      const id = block.typeId, drop = blockDrop(id, Math.random);
      block.setType("minecraft:air"); dug++;
      if (drop) bag.set(drop.item, (bag.get(drop.item) ?? 0) + drop.n);
      const k = oreKind(id); if (k) { oreGot[k] = (oreGot[k] ?? 0) + 1; p.sendMessage(`§b+ ${k} ore (${oreGot[k]})`); }
      dim.playSound("random.pop", p.location);
      if (k) look(cur.stand, [cur.at]);                                          // follow the vein
    }
    if (cur.leg) {                                                               // she steps into the new cell; look around it for ore
      const head = dim.getBlock({ x: cur.at.x, y: cur.at.y + 1, z: cur.at.z });  // 2 high: make sure the head room is open too
      if (head && !head.isAir && mineable(head.typeId)) { const d = blockDrop(head.typeId, Math.random), k = oreKind(head.typeId); head.setType("minecraft:air"); dug++; if (d) bag.set(d.item, (bag.get(d.item) ?? 0) + d.n); if (k) oreGot[k] = (oreGot[k] ?? 0) + 1; }
      fb.done(cur.leg);
      const here = cur.leg.kind === "branch" ? cur.leg.to : fb.pos;                // a branch does not move the main position: look from where she really is
      look(center(here), [here, { x: here.x, y: here.y + 1, z: here.z }]);
    }
    fails = 0; cur = undefined;
  }, 1);
  jobs.set(p.id, { handle, stop: () => finish(false) });
}

export function cancelMine(p: Player): boolean { const j = jobs.get(p.id); if (!j) return false; j.stop(); return true; }

/** Test command: /scriptevent ai:mine <diamond|iron|coal|gold|redstone|lapis|copper|tunnel> [count] [y=-58] [len=24] [branch=10] [spacing=3] [fast] */
export function registerMine(hooks: GatherHooks) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player)) return;
    if (ev.id === "ai:cancel") { cancelMine(p); return; }
    if (ev.id !== "ai:mine") return;
    const [what, ...rest] = ev.message.trim().split(/\s+/), opt = (k: string, d: number) => { const m = rest.find((r) => r.startsWith(k + "=")); return m ? Number(m.slice(k.length + 1)) : d; };
    const ore = ORE_KINDS.find((k) => k === what), n = rest.find((r) => /^\d+$/.test(r));
    if (!ore && what !== "tunnel") return void p.sendMessage(`§cUsage: ai:mine <${ORE_KINDS.join("|")}|tunnel> [count] [y=] [len=] [branch=] [spacing=] [fast]`);
    const y = rest.some((r) => r.startsWith("y=")) ? opt("y", 0) : undefined;
    startMine(p, { ore, count: Math.max(1, Math.min(64, Number(n) || 3)), y, len: Math.max(1, Math.min(64, opt("len", 24))), branchLen: Math.max(0, Math.min(32, opt("branch", 10))), spacing: Math.max(2, Math.min(6, opt("spacing", 3))), fast: rest.includes("fast") }, hooks, () => undefined);
  });
  world.afterEvents.playerLeave.subscribe((e) => { const j = jobs.get(e.playerId); if (j) { system.clearRun(j.handle); jobs.delete(e.playerId); } });
}
