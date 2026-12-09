import { ItemStack, EntityComponentTypes, Player, system, world, type Vector3 } from "@minecraft/server";
import { diggable, dropFor, isStone, planGather, type GatherPlan } from "./plan";
import { MAX_DEPTH, nextStep, type StairStep } from "./stairs";
import { isProtected } from "./protect";
import { blockersTo, feetCell, isSolid, nearLiquid, nearManMade, pathClear, standCandidates } from "../perception/grid";
import { MATCH, findTargets, sweepOrder, type Target } from "../perception/targets";
import { AIR_CELL, Scan, liveSrc, stillThere } from "../perception/scan";
import { entityOf } from "../companion/companion";

const MINE_TICKS: Record<string, number> = { log: 14, stone: 20, dirt: 8, sand: 8, dig: 12 };
const SOUND: Record<string, string> = { log: "dig.wood", stone: "dig.stone", dirt: "dig.gravel", sand: "dig.sand", dig: "dig.gravel" };
const GIVE_UP = 240;      // ticks per block before she skips it (stuck / unreachable)

export interface GatherHooks {
  /** Walk to `stand` and face `target`; true once she is there. */
  walk: (p: Player, stand: Vector3, target: Vector3, ground?: boolean) => boolean;
  start?: (p: Player) => void;
  end?: (p: Player) => void;
}

/** Debug hook (selftest): receives short events about what she is doing. */
let trace: ((s: string) => void) | undefined;
export const setTrace = (f?: (s: string) => void) => { trace = f; };
const v3 = (v: Vector3) => `${Math.floor(v.x)},${Math.floor(v.y)},${Math.floor(v.z)}`;

const jobs = new Map<string, { handle: number; stop: () => void }>();
export const isGathering = (p: Player) => jobs.has(p.id);

export function give(p: Player, id: string, n: number) {
  const c = p.getComponent(EntityComponentTypes.Inventory)?.container;
  while (n > 0) {
    const take = Math.min(64, n); n -= take;
    const left = c?.addItem(new ItemStack(id, take));
    if (left || !c) p.dimension.spawnItem(left ?? new ItemStack(id, take), p.location); // inventory full: drop at the owner's feet
  }
}

/** Collect `plan.logs` wood and `plan.stone` stone near her, then put the results (planks counted as crafted) in the owner's inventory. */
export function startGather(p: Player, plan: GatherPlan, hooks: GatherHooks, done: (ok: boolean) => void): void {
  if (jobs.has(p.id)) return void p.sendMessage("§cShe is already gathering (ai:cancel to stop)");
  const dim = p.dimension, e = entityOf(p);
  const origin = e?.location ?? p.location;
  const KINDS = ["log", "stone", "dirt", "sand"] as const;
  const need: Record<string, number> = { log: plan.logs, stone: plan.stone, dirt: plan.dirt, sand: plan.sand };
  const pool: Target[] = [];
  const wanted = KINDS.filter((k) => need[k] > 0);
  const cnt = (k: string) => Math.min(need[k], pool.filter((t) => t.kind === k).length);
  const want = plan.logs + plan.stone + plan.dirt + plan.sand;
  const cx = Math.floor(origin.x);
  const scan = new Scan(dim, origin);                      // copies the surroundings into memory over a few ticks (no lag spike); every later look-up is free
  let scanned = false;
  const src = scan.snap.src;
  hooks.start?.(p);
  const afterScan = () => {
    scanned = true;
    const have = KINDS.reduce((n, k) => n + cnt(k), 0);
    if (have < want) p.sendMessage(`§eOnly found ${have} of ${want} reachable blocks within 16 blocks (trees ${cnt("log")}/${plan.logs}, stone ${cnt("stone")}/${plan.stone}, dirt ${cnt("dirt")}/${plan.dirt}, sand ${cnt("sand")}/${plan.sand}).`);
  };
  const got = { log: 0, stone: 0, dirt: 0, sand: 0 };
  let cur: Target | undefined, goal: Target | undefined, swing = 0, waited = 0, fails = 0;   // fails: blocks in a row she gave up on
  let at: Vector3 = origin;                               // where she stands now (for choosing the next block)
  let stair: { pos: Vector3; dir?: number } | undefined, step: StairStep | undefined, stairsAnnounced = false;   // digging down: staircase state
  const floorY = Math.floor(origin.y) - 1;                  // at most one block below where she started (the hole she just dug); she must be able to step back out, see pathClear below
  /** Next block in digging order, still needed, not somebody's build, with a stand she can walk to AND walk back out of (checked on the current snapshot, so holes she dug count). */
  const pickNext = (): Target | undefined => {
    const order = pool.map((t, i) => ({ t, i }));            // pool is already in digging order (trees, then tidy patches)
    const drop = new Set<number>();
    let found: Target | undefined;
    for (const { t, i } of order) {
      if (got[t.kind as typeof KINDS[number]] >= need[t.kind]) { drop.add(i); continue; }
      const cell = src(t.at.x, t.at.y, t.at.z);
      if (!cell || !MATCH[t.kind](cell.id) || isProtected(t.at.x, t.at.y, t.at.z) || nearManMade(src, t.at) || nearLiquid(src, t.at)) { drop.add(i); continue; } // gone, protected or next to a build: never again
      const stand = standCandidates(src, t.at)
        .filter((s) => s.y >= floorY && !nearLiquid(src, s) && pathClear(src, at, s) && pathClear(src, s, at) // walk in and back out
          && blockersTo(src, s, t.at).every((c) => diggable(src(c.x, c.y, c.z)?.id ?? "") && !isProtected(c.x, c.y, c.z) && !nearLiquid(src, c))) // only natural terrain in the way
        .sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
      if (!stand) continue;                                    // unreachable from here, maybe reachable from the next spot: keep it
      drop.add(i); found = { ...t, stand }; break;
    }
    for (let i = pool.length - 1; i >= 0; i--) if (drop.has(i)) pool.splice(i, 1);
    return found;
  };
  /** Not enough exposed stone: dig a staircase down (2 blocks per step, always able to walk back up). Stone on the way counts, other blocks go to the owner. */
  const pickStair = (): Target | undefined => {
    if (got.stone >= need.stone) return undefined;
    const live = liveSrc(dim);                                  // the snapshot is only a few blocks deep; stairs go further
    stair ??= { pos: feetCell(live, at) };
    step = nextStep(live, stair.pos, stair.dir, isProtected, Math.floor(origin.y) - MAX_DEPTH) ?? undefined;
    if (!step) return undefined;
    if (!stairsAnnounced) { stairsAnnounced = true; p.sendMessage("§eNot enough stone on the surface, so she digs a staircase down."); }
    const stand = { x: stair.pos.x + 0.5, y: stair.pos.y, z: stair.pos.z + 0.5 };
    const b = entityOf(p)?.location;                          // she still stands on the previous step: walk level over the edge first, then drop (no cutting through the corner)
    const via = b && b.y - stand.y > 0.5 && Math.hypot(b.x - stand.x, b.z - stand.z) < 1.8 ? { x: stand.x, y: b.y, z: stand.z } : undefined;
    const upCell = live(step.up.x, step.up.y, step.up.z);
    if (upCell && isSolid(upCell)) return { at: step.up, stand, kind: "dig", via };   // head room above the next step first
    const id = live(step.to.x, step.to.y, step.to.z)?.id ?? "";
    return { at: step.to, stand, kind: isStone(id) ? "stone" : "dig", via };
  };
  const finish = (ok: boolean) => {
    system.clearRun(handle); jobs.delete(p.id);
    const planks = got.log * 4;                       // "crafted" on the spot: 1 log -> 4 planks (any wood becomes oak planks)
    const full = got.log >= plan.logs && got.stone >= plan.stone && got.dirt >= plan.dirt && got.sand >= plan.sand;
    if (full) { for (const [id, n] of plan.give) give(p, id, n); if (got.stone > plan.stone) give(p, "minecraft:cobblestone", got.stone - plan.stone); } // stone cleared on the way is hers too
    else { if (planks) give(p, "minecraft:oak_planks", planks); if (got.stone) give(p, "minecraft:cobblestone", got.stone); if (got.dirt) give(p, "minecraft:dirt", got.dirt); if (got.sand) give(p, "minecraft:sand", got.sand); }
    p.sendMessage(`§aGathered ${got.log} logs (${planks} planks) and ${got.stone} stone, ${got.dirt} dirt, ${got.sand} sand${full ? "" : " (not everything)"}.`);
    const body = entityOf(p);
    if (body?.isValid && !pathClear(src, at, origin)) { try { body.teleport(origin, { dimension: dim }); } catch { /* ignore */ } } // cannot walk back to where she started: put her there
    hooks.end?.(p);
    done(ok && full);
  };
  const handle = system.runInterval(() => {
    if (!p.isValid) { system.clearRun(handle); jobs.delete(p.id); return; }
    if (!scanned) {
      if (scan.step()) {
        for (const k of wanted) { // logs: nearest tree first; surface blocks: a tidy patch dug row by row
          const found = findTargets(src, origin, k, isProtected);
          pool.push(...(k === "log" ? found : sweepOrder(found, need[k] + Math.ceil(need[k] * 0.3) + 2)));
        }
        afterScan(); if (pool.length === 0 && need.stone === 0) { system.clearRun(handle); jobs.delete(p.id); p.sendMessage("§cNothing to gather nearby. Put the materials in your inventory."); hooks.end?.(p); done(false); } }
      return;
    }
    if (!cur) {
      cur = goal ?? pickNext() ?? pickStair();
      if (cur) trace?.(`target ${cur.kind}@${v3(cur.at)} stand ${cur.stand.x.toFixed(1)},${cur.stand.y.toFixed(1)}${cur.via ? " via " + cur.via.y.toFixed(1) : ""}`);
      goal = undefined;
      swing = 0; waited = 0;
      if (!cur) return finish(true);
    }
    if (!stillThere(dim, cur)) { cur = undefined; return; }
    if (++waited > GIVE_UP) {
      cur = undefined; goal = undefined;
      if (++fails >= 3) { p.sendMessage("§eShe keeps getting stuck here, so she stopped."); finish(false); }
      return;
    }
    if (cur.via) { if (!hooks.walk(p, cur.via, cur.at, false)) return; trace?.(`via reached for ${cur.kind}@${v3(cur.at)}`); cur.via = undefined; }
    if (!hooks.walk(p, cur.stand, cur.at)) {
      if (waited === 50) { const b = entityOf(p)?.location; p.sendMessage(`§7[diag] stuck walking: ${cur.kind} at ${cur.at.x},${cur.at.y},${cur.at.z} stand ${cur.stand.x.toFixed(1)},${cur.stand.y.toFixed(1)},${cur.stand.z.toFixed(1)} she ${b ? `${b.x.toFixed(2)},${b.y.toFixed(2)},${b.z.toFixed(2)}` : "?"} standCell ${JSON.stringify(liveSrc(dim)(Math.floor(cur.stand.x), Math.floor(cur.stand.y), Math.floor(cur.stand.z))?.id)}/${JSON.stringify(liveSrc(dim)(Math.floor(cur.stand.x), Math.floor(cur.stand.y) - 1, Math.floor(cur.stand.z))?.id)}`); }
      return;
    }
    if (cur.kind !== "dig" && swing === 0) { // like a player: dig out whatever is in front of the block first
      const [blocker] = blockersTo(liveSrc(dim), cur.stand, cur.at);
      if (blocker) { goal = cur; cur = { at: blocker, stand: cur.stand, kind: "dig" }; waited = 0; return; }
    }
    if (++swing < MINE_TICKS[cur.kind]) {
      if (swing % 5 === 0) dim.playSound(SOUND[cur.kind], cur.at);
      return;
    }
    const b = dim.getBlock(cur.at);
    trace?.(`dig ${cur.kind}@${v3(cur.at)} (${b?.typeId ?? "?"}) from stand ${cur.stand.x.toFixed(1)},${cur.stand.y.toFixed(1)}`);
    if (b) {
      scan.snap.set(cur.at.x, cur.at.y, cur.at.z, AIR_CELL); // she sees the hole she just made
      dim.spawnParticle("minecraft:villager_happy", { x: cur.at.x + 0.5, y: cur.at.y + 0.8, z: cur.at.z + 0.5 });
      if (cur.kind === "dig") { const stone = isStone(b.typeId), d = dropFor(b.typeId); b.setType("minecraft:air"); if (stone) got.stone++; else if (d && (d !== "minecraft:wheat_seeds" || Math.random() < 0.125)) give(p, d, 1); }
      else { b.setType("minecraft:air"); got[cur.kind]++; }
      dim.playSound("random.pop", p.location);
    }
    if (step && stair && cur.at === step.to) { stair = { pos: step.to, dir: step.dir }; step = undefined; } // she can step down now
    fails = 0; at = cur.stand; cur = undefined;
  }, 1);
  jobs.set(p.id, { handle, stop: () => finish(false) });
}

export function cancelGather(p: Player): boolean {
  const j = jobs.get(p.id);
  if (!j) return false;
  j.stop();
  return true;
}

/** Test commands: /scriptevent ai:gather log|stone|dirt|sand [n] */
export function registerGather(hooks: GatherHooks) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player)) return;
    if (ev.id === "ai:cancel") { cancelGather(p); return; }
    if (ev.id !== "ai:gather") return;
    const [what, num] = ev.message.trim().split(/\s+/), n = Math.max(1, Math.min(64, Number(num) || 4));
    const ids: Record<string, string> = { log: "minecraft:oak_planks", stone: "minecraft:cobblestone", dirt: "minecraft:dirt", sand: "minecraft:sand" };
    const id = ids[what] ?? ids.log;
    const plan = planGather(new Map([[id, id === ids.log ? n * 4 : n]]));
    startGather(p, plan, hooks, () => undefined);
  });
  world.afterEvents.playerLeave.subscribe((e) => { const j = jobs.get(e.playerId); if (j) { system.clearRun(j.handle); jobs.delete(e.playerId); } });
}
