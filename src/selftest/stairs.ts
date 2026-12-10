import { BlockVolume, Player, system, world, type Dimension, type Vector3 } from "@minecraft/server";
import { startGather, cancelGather, setTrace, type GatherHooks } from "../gather/gather";
import { planGather } from "../gather/plan";
import { isSolid } from "../perception/grid";
import { toCell } from "../perception/scan";
import { entityOf } from "../companion/companion";

// /scriptevent ai:selftest stairs  -> builds a sandbox high in the sky, runs staircase digging in 3 situations, checks the result, tidies up.
export const X0 = -14, X1 = 14, Z0 = -10, Z1 = 10, DEPTH = 12;
interface Result { name: string; pass: boolean; info: string }
interface Scn { name: string; start: (b: Vector3, G: number) => Vector3; stoneAt?: (b: Vector3, G: number) => Vector3; need: number; minDepth: number; maxTicks: number }

export const fill = (dim: Dimension, bx: number, bz: number, y0: number, y1: number, id: string, x0 = X0, x1 = X1) =>
  dim.fillBlocks(new BlockVolume({ x: bx + x0, y: y0, z: bz + Z0 }, { x: bx + x1, y: y1, z: bz + Z1 }), id);

/** Flat ground (grass over dirt over stone) at height G, plus a 3-high dirt plateau on the west side (x <= bx-4). */
function terrain(dim: Dimension, bx: number, bz: number, G: number, stone?: Vector3) {
  fill(dim, bx, bz, G + 1, G + 8, "minecraft:air");
  fill(dim, bx, bz, G - DEPTH, G - 4, "minecraft:stone");
  fill(dim, bx, bz, G - 3, G - 1, "minecraft:dirt");
  fill(dim, bx, bz, G, G, "minecraft:grass_block");
  fill(dim, bx, bz, G + 1, G + 2, "minecraft:dirt", X0, -4);
  fill(dim, bx, bz, G + 3, G + 3, "minecraft:grass_block", X0, -4);
  if (stone) dim.getBlock(stone)?.setType("minecraft:stone");
}

const SCENARIOS: Scn[] = [
  { name: "flat ground, no stone in sight", start: (b, G) => ({ x: b.x + 4.5, y: G + 1, z: b.z + 0.5 }), need: 4, minDepth: 4, maxTicks: 2400 },
  { name: "next to a 3-high wall", start: (b, G) => ({ x: b.x - 2.5, y: G + 1, z: b.z - 3 + 0.5 }), need: 4, minDepth: 4, maxTicks: 2400 },
  { name: "one exposed stone on flat ground", start: (b, G) => ({ x: b.x + 4.5, y: G + 1, z: b.z + 0.5 }), stoneAt: (b, G) => ({ x: b.x + 8, y: G, z: b.z }), need: 1, minDepth: 0, maxTicks: 900 },
  { name: "stone in the face of a 3-high wall", start: (b, G) => ({ x: b.x - 1.5, y: G + 1, z: b.z + 0.5 }), stoneAt: (b, G) => ({ x: b.x - 4, y: G + 1, z: b.z }), need: 1, minDepth: 0, maxTicks: 900 },
];

function runOne(p: Player, hooks: GatherHooks, base: Vector3, G: number, s: Scn, finish: (r: Result) => void) {
  const dim = p.dimension, stone = s.stoneAt?.(base, G);
  terrain(dim, base.x, base.z, G, stone);
  const e = entityOf(p), start = s.start(base, G);
  if (!e) return finish({ name: s.name, pass: false, info: "no companion (ai:summon first)" });
  e.teleport(start, { dimension: dim });
  const events: string[] = [], trail: string[] = [], first5: string[] = [];
  setTrace((m) => { events.push(`t${ticks} ${m}`); if (events.length > 8) events.shift(); });
  let ticks = 0, clip = 0, firstClip = "", clipTrail = "", minY = start.y, last = "", over = false, okFlag = false, started = false;
  const handle = system.runInterval(() => {
    if (!p.isValid || over) { system.clearRun(handle); return; }
    const b = entityOf(p);
    if (!started) return;
    ticks++;
    if (b) {
      const l = b.location; minY = Math.min(minY, l.y); last = `${l.x.toFixed(1)},${l.y.toFixed(1)},${l.z.toFixed(1)}`; trail.push(`t${ticks} ${last}`); if (ticks <= 5) first5.push(`t${ticks} ${last}`); if (trail.length > 8) trail.shift();
      for (const dy of [0.1, 1.0]) {
        const blk = dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y + dy), z: Math.floor(l.z) });
        if (blk && isSolid(toCell(blk))) { clip++; if (!firstClip) { firstClip = `${blk.typeId}@${blk.x},${blk.y},${blk.z} she=${last}`; clipTrail = `trail: ${trail.join(" | ")}\nevents: ${events.join(" | ")}`; } break; }
      }
    }
    if (ticks >= s.maxTicks) { cancelGather(p); }
  }, 1);
  system.runTimeout(() => {
    started = true;
    startGather(p, planGather(new Map([["minecraft:cobblestone", s.need]])), hooks, (ok) => {
      okFlag = ok; over = true; setTrace(undefined);
      const depth = Math.round(start.y - minY), secs = (ticks / 20).toFixed(0);
      const probs: string[] = [];
      if (!okFlag) probs.push(ticks >= s.maxTicks ? "timed out" : "gather reported failure");
      if (clip > 0) probs.push(`clipped into blocks ${clip} ticks (first: ${firstClip})`);
      if (depth < s.minDepth) probs.push(`only went ${depth} down, wanted ${s.minDepth}`);
      finish({ name: s.name, pass: probs.length === 0, info: `${probs.join("; ") || "ok"} [depth ${depth}, ${secs}s, last pos ${last}]\n§8start (expected y ${start.y}): ${first5.join(" | ")}${clipTrail ? "\n" + clipTrail : ""}` });
    });
  }, 10);
}

export function registerSelfTest(hooks: GatherHooks) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player) || ev.id !== "ai:selftest") return;
    if (ev.message.trim() === "build" || ev.message.trim() === "follow" || ev.message.trim() === "plan" || ev.message.trim() === "xray") return;                      // handled by selftest/build.ts
    if (ev.message.trim() !== "stairs") return void p.sendMessage("§cUsage: ai:selftest stairs|build|follow|plan|xray");
    if (!entityOf(p)) return void p.sendMessage("§cSummon her first: /scriptevent ai:summon");
    const home = p.location, dim = p.dimension, G = Math.min(Math.floor(home.y) + 25, 240);
    const base = { x: Math.floor(home.x), y: G, z: Math.floor(home.z) };
    p.sendMessage("§e[selftest] building a sandbox in the sky, this takes about a minute...");
    terrain(dim, base.x, base.z, G);                                   // build first, then step onto it (otherwise she falls into the freshly placed blocks)
    p.teleport({ x: base.x + 0.5, y: G + 1, z: base.z + 8.5 }, { dimension: dim });
    const results: Result[] = [];
    const next = (i: number) => {
      if (i >= SCENARIOS.length) {
        fill(dim, base.x, base.z, G - DEPTH, G + 8, "minecraft:air");
        try { p.teleport(home, { dimension: dim }); } catch { /* ignore */ }
        const e = entityOf(p); try { e?.teleport(home, { dimension: dim }); } catch { /* ignore */ }
        const pass = results.filter((r) => r.pass).length;
        p.sendMessage(`${pass === results.length ? "§a" : "§c"}[selftest stairs] ${pass}/${results.length} passed (v${__VERSION__})`);
        return;
      }
      system.runTimeout(() => runOne(p, hooks, base, G, SCENARIOS[i], (r) => {
        results.push(r); p.sendMessage(`${r.pass ? "§a[PASS]" : "§c[FAIL]"} §f${r.name}: §7${r.info}`);
        system.runTimeout(() => next(i + 1), 20);
      }), 20);
    };
    next(0);
  });
  void world;
}
