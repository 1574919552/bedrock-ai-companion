import { Player, system, type Dimension, type Vector3 } from "@minecraft/server";
import { startBuild, cancelBuild, originFor, type BuildHooks } from "../build/builder";
import { validateBlueprint } from "../build/blueprint";
import { SAMPLES } from "../build/samples";
import { fitOrigin } from "../build/terrain";
import { isCreative } from "../build/inventory";
import { isSolid } from "../perception/grid";
import { toCell } from "../perception/scan";
import { entityOf } from "../companion/companion";
import { DEPTH, fill } from "./stairs";

// /scriptevent ai:selftest build  (creative mode) -> a sandbox in the sky; she builds the hut on flat ground, on a slope and next to a tree. Checks: the hut is complete, she never clips into blocks.
interface Scn { name: string; make: (dim: Dimension, bx: number, bz: number, G: number) => void }
const flat = (dim: Dimension, bx: number, bz: number, G: number) => {
  fill(dim, bx, bz, G + 1, G + 12, "minecraft:air"); fill(dim, bx, bz, G - DEPTH, G - 4, "minecraft:stone");
  fill(dim, bx, bz, G - 3, G - 1, "minecraft:dirt"); fill(dim, bx, bz, G, G, "minecraft:grass_block");
};
const SCENARIOS: Scn[] = [
  { name: "flat ground", make: flat },
  { name: "slope rising along the build", make: (dim, bx, bz, G) => {
    flat(dim, bx, bz, G);
    for (let x = bx + 2; x <= bx + 14; x++) { const h = Math.floor((x - bx - 1) / 2); if (h < 1) continue; fill(dim, bx, bz, G + 1, G + h, "minecraft:dirt", x - bx, x - bx); fill(dim, bx, bz, G + h, G + h, "minecraft:grass_block", x - bx, x - bx); }
  } },
  { name: "tree right beside the hut", make: (dim, bx, bz, G) => {
    flat(dim, bx, bz, G);
    for (let y = G + 1; y <= G + 4; y++) dim.getBlock({ x: bx + 6, y, z: bz + 1 })?.setType("minecraft:oak_log");
    for (let x = bx + 3; x <= bx + 8; x++) for (let z = bz - 1; z <= bz + 3; z++) for (const y of [G + 4, G + 5]) { const b = dim.getBlock({ x, y, z }); if (b && !b.typeId.endsWith("_log")) b.setType("minecraft:oak_leaves"); }
  } },
];

function runOne(p: Player, hooks: BuildHooks, bx: number, bz: number, G: number, s: Scn, finish: (pass: boolean, info: string) => void) {
  const dim = p.dimension;
  s.make(dim, bx, bz, G);
  const e = entityOf(p);
  if (!e) return finish(false, "no companion");
  const spot = { x: bx + 0.5, y: G + 1, z: bz + 0.5 };
  p.teleport(spot, { dimension: dim, facingLocation: { x: bx + 10, y: G + 1.6, z: bz + 0.5 } });
  e.teleport({ x: bx - 2.5, y: G + 1, z: bz + 0.5 }, { dimension: dim });
  const plan = validateBlueprint(SAMPLES.hut, () => true);
  if (!plan.ok) return finish(false, "bad sample");
  const fit = fitOrigin(dim, originFor(p));
  if ("error" in fit) return finish(false, `no ground: ${fit.error}`);
  const origin = fit.origin;
  let ticks = 0, clip = 0, firstClip = "", over = false, last = "";
  const handle = system.runInterval(() => {
    if (over || !p.isValid) { system.clearRun(handle); return; }
    ticks++;
    const b = entityOf(p);
    if (b) {
      const l = b.location; last = `${l.x.toFixed(1)},${l.y.toFixed(1)},${l.z.toFixed(1)}`;
      for (const dy of [0.1, 1.0]) {
        const blk = dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y + dy), z: Math.floor(l.z) });
        if (blk && isSolid(toCell(blk))) { clip++; if (!firstClip) firstClip = `${blk.typeId}@${blk.x},${blk.y},${blk.z} she=${last}`; break; }
      }
    }
    if (ticks > 4000) cancelBuild(p, () => wrapped.onEnd?.(p));
  }, 1);
  const wrapped: BuildHooks = { ...hooks, onEnd: (pl) => {
    hooks.onEnd?.(pl); over = true;
    let wrong = 0;
    for (const w of plan.writes) { const b = dim.getBlock({ x: origin.x + w.x, y: origin.y + w.y, z: origin.z + w.z }); if (!b || b.typeId !== w.block) wrong++; }
    const probs: string[] = [];
    if (wrong > 0) probs.push(`${wrong}/${plan.writes.length} blocks missing or wrong`);
    if (clip > 0) probs.push(`clipped into blocks ${clip} ticks (first: ${firstClip})`);
    if (ticks > 4000) probs.push("timed out");
    finish(probs.length === 0, `${probs.join("; ") || "ok"} [${(ticks / 20).toFixed(0)}s, last pos ${last}]`);
  } };
  if (!startBuild(p, SAMPLES.hut, wrapped, false, { here: true })) { over = true; finish(false, "build refused (see the message above)"); }
}

export function registerBuildSelfTest(hooks: BuildHooks) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player) || ev.id !== "ai:selftest" || ev.message.trim() !== "build") return;
    if (!entityOf(p)) return void p.sendMessage("§cSummon her first: /scriptevent ai:summon");
    if (!isCreative(p)) return void p.sendMessage("§cSwitch to creative mode first (the test builds for free)");
    const home = p.location, dim = p.dimension, G = Math.min(Math.floor(home.y) + 25, 230);
    const bx = Math.floor(home.x), bz = Math.floor(home.z);
    p.sendMessage("§e[selftest build] building a sandbox in the sky, about 2 minutes...");
    flat(dim, bx, bz, G);
    p.teleport({ x: bx + 0.5, y: G + 1, z: bz + 0.5 }, { dimension: dim });
    const results: boolean[] = [];
    const next = (i: number) => {
      if (i >= SCENARIOS.length) {
        fill(dim, bx, bz, G - DEPTH, G + 12, "minecraft:air");
        try { p.teleport(home, { dimension: dim }); entityOf(p)?.teleport(home, { dimension: dim }); } catch { /* ignore */ }
        const pass = results.filter(Boolean).length;
        p.sendMessage(`${pass === results.length ? "§a" : "§c"}[selftest build] ${pass}/${results.length} passed (v${__VERSION__})`);
        return;
      }
      system.runTimeout(() => runOne(p, hooks, bx, bz, G, SCENARIOS[i], (ok, info) => {
        results.push(ok); p.sendMessage(`${ok ? "§a[PASS]" : "§c[FAIL]"} §f${SCENARIOS[i].name}: §7${info}`);
        system.runTimeout(() => next(i + 1), 20);
      }), 20);
    };
    next(0);
  });
}
