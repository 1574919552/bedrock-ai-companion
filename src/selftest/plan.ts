import { BlockVolume, Player, system, type Dimension, type Vector3 } from "@minecraft/server";
import { startBuild, cancelBuild, type BuildHooks } from "../build/builder";
import { validateBlueprint } from "../build/blueprint";
import { SAMPLES } from "../build/samples";
import { isCreative } from "../build/inventory";
import { isSolid } from "../perception/grid";
import { toCell } from "../perception/scan";
import { entityOf } from "../companion/companion";

// /scriptevent ai:selftest plan  (creative) -> a sky sandbox, three checks:
//  P1 path finding: the owner stands behind a 4-high wall (too high to jump), she must walk round it (no teleport, no clipping)
//  P2 site picking: the pointed spot is a pond, she must pick dry flat ground nearby and finish the hut there
//  P3 resume: the build is cancelled half way, "ai:build resume" must finish the hut on the same spot
const X0 = -8, X1 = 30, Z0 = -14, Z1 = 16;
interface Ctx { p: Player; dim: Dimension; bx: number; bz: number; G: number; hooks: BuildHooks }
type Done = (ok: boolean, info: string) => void;

const vol = (c: Ctx, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, id: string) =>
  c.dim.fillBlocks(new BlockVolume({ x: c.bx + x0, y: y0, z: c.bz + z0 }, { x: c.bx + x1, y: y1, z: c.bz + z1 }), id);
function ground(c: Ctx) {
  vol(c, X0, X1, c.G - 4, c.G + 14, Z0, Z1, "minecraft:air"); vol(c, X0, X1, c.G - 4, c.G - 1, Z0, Z1, "minecraft:dirt"); vol(c, X0, X1, c.G, c.G, Z0, Z1, "minecraft:grass_block");
}
const clipAt = (c: Ctx): string | null => {
  const e = entityOf(c.p); if (!e) return null;
  const l = e.location;
  for (const dy of [0.1, 1.0]) { const b = c.dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y + dy), z: Math.floor(l.z) }); if (b && isSolid(toCell(b))) return `${b.typeId}@${b.x - c.bx},${b.y - c.G},${b.z - c.bz}`; }
  return null;
};
const wrongBlocks = (c: Ctx, o: Vector3) => {
  const plan = validateBlueprint(SAMPLES.hut, () => true);
  if (!plan.ok) return 9999;
  return plan.writes.filter((w) => c.dim.getBlock({ x: o.x + w.x, y: o.y + w.y, z: o.z + w.z })?.typeId !== w.block).length;
};

function pathTest(c: Ctx, done: Done) {
  ground(c);
  vol(c, 12, 12, c.G + 1, c.G + 4, -10, 4, "minecraft:stone");     // a 4-high wall with the way round at its south end
  const e = entityOf(c.p); if (!e) return done(false, "no companion");
  const y = c.G + 1;
  e.teleport({ x: c.bx + 4.5, y, z: c.bz + 0.5 }, { dimension: c.dim });
  c.p.teleport({ x: c.bx + 20.5, y, z: c.bz + 0.5 }, { dimension: c.dim, facingLocation: { x: c.bx + 40, y: y + 1.6, z: c.bz + 0.5 } });
  let tick = 0, tp = 0, clip = "", prev: Vector3 | undefined, maxZ = 0;
  const h = system.runInterval(() => {
    tick++;
    const b = entityOf(c.p); if (!b) return;
    const l = b.location;
    if (prev && Math.hypot(l.x - prev.x, l.y - prev.y, l.z - prev.z) > 2.5) tp++;
    prev = { x: l.x, y: l.y, z: l.z }; maxZ = Math.max(maxZ, l.z - c.bz);
    clip = clip || clipAt(c) || "";
    const near = Math.hypot(c.bx + 20.5 - l.x, c.bz + 0.5 - l.z) < 5;
    if (near || tick > 900) {
      system.clearRun(h);
      const probs: string[] = [];
      if (!near) probs.push("she did not get round the wall");
      if (tp > 0) probs.push(`teleported ${tp}x`);
      if (clip) probs.push(`clipped into ${clip}`);
      done(probs.length === 0, `${probs.join("; ") || "ok"} [${(tick / 20).toFixed(0)}s, went round at z=${maxZ.toFixed(0)}]`);
    }
  }, 1);
}

function siteTest(c: Ctx, done: Done) {
  ground(c);
  c.p.teleport({ x: c.bx + 0.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim, facingLocation: { x: c.bx + 10, y: c.G + 1.6, z: c.bz + 0.5 } });
  entityOf(c.p)?.teleport({ x: c.bx - 2.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim });
  vol(c, 3, 9, c.G - 1, c.G, -2, 5, "minecraft:water");     // a pond exactly where the hut would go
  let origin: Vector3 | undefined, ticks = 0, clip = "", over = false;
  const h = system.runInterval(() => { ticks++; clip = clip || clipAt(c) || ""; if (ticks > 4000 && !over) cancelBuild(c.p); }, 1);
  const w: BuildHooks = { ...c.hooks, onStart: (pl, o) => { origin = o; c.hooks.onStart?.(pl, o); }, onEnd: (pl) => {
    c.hooks.onEnd?.(pl); over = true; system.clearRun(h);
    const wrong = origin ? wrongBlocks(c, origin) : 9999, probs: string[] = [];
    if (!origin) probs.push("never started");
    else if (Math.abs(origin.x - (c.bx + 3)) + Math.abs(origin.z - c.bz) < 3) probs.push("did not move away from the pond");
    if (wrong > 0) probs.push(`${wrong} blocks missing or wrong`);
    if (clip) probs.push(`clipped into ${clip}`);
    done(probs.length === 0, `${probs.join("; ") || "ok"} [origin ${origin ? `${origin.x - c.bx},${origin.z - c.bz}` : "-"}, ${(ticks / 20).toFixed(0)}s]`);
  } };
  if (!startBuild(c.p, SAMPLES.hut, w)) { over = true; system.clearRun(h); done(false, "build refused (see the message above)"); }
}

function resumeTest(c: Ctx, done: Done) {
  ground(c);
  c.p.teleport({ x: c.bx + 0.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim, facingLocation: { x: c.bx + 10, y: c.G + 1.6, z: c.bz + 0.5 } });
  entityOf(c.p)?.teleport({ x: c.bx - 2.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim });
  let origin: Vector3 | undefined, ticks = 0, clip = "", stage = 0, partial = -1;
  const w: BuildHooks = { ...c.hooks, onStart: (pl, o) => { origin = o; c.hooks.onStart?.(pl, o); } };
  const total = (() => { const pl = validateBlueprint(SAMPLES.hut, () => true); return pl.ok ? pl.writes.length : 0; })();
  const h = system.runInterval(() => {
    ticks++; clip = clip || clipAt(c) || "";
    if (!origin) return;
    const wrong = wrongBlocks(c, origin);
    if (stage === 0 && total - wrong >= 8) { stage = 1; partial = total - wrong; cancelBuild(c.p, () => c.hooks.onEnd?.(c.p)); system.runTimeout(() => { c.p.runCommand("scriptevent ai:build resume"); stage = 2; }, 40); }
    if ((stage === 2 && wrong === 0) || ticks > 5000) {
      system.clearRun(h);
      const probs: string[] = [];
      if (partial <= 0) probs.push("nothing was built before the cancel");
      if (partial >= total) probs.push("hut was already finished before the cancel");
      if (wrong > 0) probs.push(`${wrong} blocks missing after resume`);
      if (clip) probs.push(`clipped into ${clip}`);
      done(probs.length === 0, `${probs.join("; ") || "ok"} [${partial}/${total} before cancel, ${(ticks / 20).toFixed(0)}s]`);
    }
  }, 1);
  if (!startBuild(c.p, SAMPLES.hut, w, false, { here: true })) { system.clearRun(h); done(false, "build refused (see the message above)"); }
}

export function registerPlanSelfTest(hooks: BuildHooks) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player) || ev.id !== "ai:selftest" || ev.message.trim() !== "plan") return;
    if (!entityOf(p)) return void p.sendMessage("§cSummon her first: /scriptevent ai:summon");
    if (!isCreative(p)) return void p.sendMessage("§cSwitch to creative mode first (the test builds for free)");
    const home = p.location, dim = p.dimension;
    const c: Ctx = { p, dim, bx: Math.floor(home.x), bz: Math.floor(home.z), G: Math.min(Math.floor(home.y) + 25, 230), hooks };
    p.sendMessage("§e[selftest plan] sandbox in the sky: path round a wall, site picking at a pond, cancel + resume (about 2 minutes)...");
    try { ground(c); } catch (e) { return void p.sendMessage(`§c[FAIL] could not build the sandbox (chunks not loaded?): ${String(e)}`); }
    const tests: Array<[string, (c: Ctx, d: Done) => void]> = [["P1 path round a 4-high wall", pathTest], ["P2 site picking at a pond", siteTest], ["P3 cancel and resume", resumeTest]];
    const results: boolean[] = [];
    const next = (i: number) => {
      if (i >= tests.length) {
        try { vol(c, X0, X1, c.G - 4, c.G + 14, Z0, Z1, "minecraft:air"); p.teleport(home, { dimension: dim }); entityOf(p)?.teleport(home, { dimension: dim }); } catch { /* ignore */ }
        const pass = results.filter(Boolean).length;
        return void p.sendMessage(`${pass === results.length ? "§a" : "§c"}[selftest plan] ${pass}/${results.length} passed (v${__VERSION__})`);
      }
      system.runTimeout(() => tests[i][1](c, (ok, info) => { results.push(ok); p.sendMessage(`${ok ? "§a[PASS]" : "§c[FAIL]"} §f${tests[i][0]}: §7${info}`); system.runTimeout(() => next(i + 1), 40); }), 20);
    };
    next(0);
  });
}
