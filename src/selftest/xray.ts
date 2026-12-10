import { BlockVolume, Player, system, type Dimension } from "@minecraft/server";
import { startMine } from "../mine/mine";
import type { GatherHooks } from "../gather/gather";
import { validateBlueprint } from "../build/blueprint";
import { isCreative } from "../build/inventory";
import { isSolid } from "../perception/grid";
import { toCell } from "../perception/scan";
import { entityOf } from "../companion/companion";

// /scriptevent ai:selftest xray  (creative) -> a block of stone in the sky with hidden iron ore (ring around the area, some beside the tunnel level, some 4 below it) and decoy copper.
// She must mine 2 iron with the ore sense (side tunnels, going down to the ore) and must not stop without it. Checks: iron found, no clipping.
const R = 30, DEEP = 24;
interface Ctx { p: Player; dim: Dimension; bx: number; bz: number; G: number }
const layer = (c: Ctx, y: number, id: string) => c.dim.fillBlocks(new BlockVolume({ x: c.bx - R, y, z: c.bz - R }, { x: c.bx + R + 12, y, z: c.bz + R }), id);
function sandbox(c: Ctx, level: number, dy: number) {
  for (let y = c.G - DEEP; y <= c.G + 6; y++) layer(c, y, y < c.G ? "minecraft:stone" : y === c.G ? "minecraft:grass_block" : "minecraft:air");
  const put = (x: number, y: number, z: number, id: string) => c.dim.getBlock({ x: c.bx + x, y, z: c.bz + z })?.setType(id);
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const along of [12, 20]) for (const side of [-4, 4]) {
    const x = ax !== 0 ? ax * along : side, z = az !== 0 ? az * along : side;
    put(x, level + dy, z, "minecraft:iron_ore");
    put(x + (ax !== 0 ? 0 : 1), level, z + (az !== 0 ? 0 : 1), "minecraft:copper_ore");   // decoy beside it
  }
}
function run(c: Ctx, hooks: GatherHooks, name: string, dy: number, done: (ok: boolean, info: string) => void) {
  const level = c.G - 8;
  sandbox(c, level, dy);
  const e = entityOf(c.p); if (!e) return done(false, "no companion");
  c.p.teleport({ x: c.bx + 0.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim });
  e.teleport({ x: c.bx + 0.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim });
  let ticks = 0, clip = "", over = false;
  const h = system.runInterval(() => {
    ticks++;
    const b = entityOf(c.p); if (!b || over) return;
    const l = b.location;
    for (const d of [0.1, 1.0]) { const k = c.dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y + d), z: Math.floor(l.z) }); if (k && isSolid(toCell(k))) { clip = clip || `${k.typeId}@${k.x - c.bx},${k.y - c.G},${k.z - c.bz}`; break; } }
    if (ticks > 9000) { over = true; system.clearRun(h); done(false, "timed out (she is still digging; ai:cancel stops her)"); }
  }, 1);
  const before = c.p.getComponent("inventory");
  void before;
  startMine(c.p, { ore: "iron", count: 2, y: level, len: 24, branchLen: 0, spacing: 3, fast: true }, hooks, (ok) => {
    if (over) return; over = true; system.clearRun(h);
    const probs: string[] = [];
    if (!ok) probs.push("stopped without finding 2 iron");
    if (clip) probs.push(`clipped into ${clip}`);
    done(probs.length === 0, `${probs.join("; ") || "ok"} [${name}, ${(ticks / 20).toFixed(0)}s]`);
  });
}

// D1: a model-designed blueprint arrives in pieces over ai:bp (the same path the bridge uses) and gets built: the diamond cottage must stand.
const DESIGN = { name: "diamond cottage", ops: [
  { op: "fill", from: [0, 0, 0], to: [8, 0, 6], block: "minecraft:quartz_block" },
  { op: "hollow_box", from: [0, 1, 0], to: [8, 4, 6], block: "minecraft:diamond_block" },
  { op: "fill", from: [4, 1, 0], to: [4, 2, 0], block: "minecraft:air" },
  { op: "set_block", at: [0, 3, 3], block: "minecraft:glass" }, { op: "set_block", at: [8, 3, 3], block: "minecraft:glass" },
  { op: "fill", from: [-1, 5, -1], to: [9, 5, 7], block: "minecraft:stone_brick_slab" },
] };
function designTest(c: Ctx, done: (ok: boolean, info: string) => void) {
  for (let y = c.G + 1; y <= c.G + 10; y++) layer(c, y, "minecraft:air");
  c.p.teleport({ x: c.bx + 0.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim, facingLocation: { x: c.bx + 10, y: c.G + 1.6, z: c.bz + 0.5 } });
  entityOf(c.p)?.teleport({ x: c.bx - 2.5, y: c.G + 1, z: c.bz + 0.5 }, { dimension: c.dim });
  const plan = validateBlueprint(DESIGN, () => true);
  if (!plan.ok) return done(false, `design rejected: ${plan.error}`);
  const want = plan.writes.filter((w) => w.block === "minecraft:diamond_block").length;
  const json = JSON.stringify(DESIGN), n = Math.ceil(json.length / 150);
  for (let i = 0; i < n; i++) c.p.runCommand(`scriptevent ai:bp ${i + 1}/${n} ${json.slice(i * 150, (i + 1) * 150)}`);
  let ticks = 0;
  const h = system.runInterval(() => {
    ticks++;
    let have = 0;
    for (let x = c.bx; x <= c.bx + 14; x++) for (let z = c.bz - 4; z <= c.bz + 10; z++) for (let y = c.G + 1; y <= c.G + 6; y++) if (c.dim.getBlock({ x, y, z })?.typeId === "minecraft:diamond_block") have++;
    if (have >= want || ticks > 3000) { system.clearRun(h); done(have >= want, `${have}/${want} diamond blocks stand, ${n} pieces [${(ticks / 20).toFixed(0)}s]`); }
  }, 10);
}

export function registerXraySelfTest(hooks: GatherHooks) {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player) || ev.id !== "ai:selftest" || ev.message.trim() !== "xray") return;
    if (!entityOf(p)) return void p.sendMessage("§cSummon her first: /scriptevent ai:summon");
    if (!isCreative(p)) return void p.sendMessage("§cSwitch to creative mode first");
    const home = p.location, dim = p.dimension;
    const c: Ctx = { p, dim, bx: Math.floor(home.x), bz: Math.floor(home.z), G: Math.min(Math.floor(home.y) + 25, 220) };
    p.sendMessage("§e[selftest xray] stone block in the sky with hidden iron: she must find 2 iron beside the tunnel and 2 below it (then a model-designed diamond cottage arrives in pieces and must stand (about 4 minutes)...");
    const tests: Array<[string, number]> = [["X1 ore beside the tunnel level", 0], ["X2 ore 4 blocks below the tunnel", -4]];
    const results: boolean[] = [];
    const all: Array<[string, (d: (ok: boolean, info: string) => void) => void]> = [...tests.map(([name, dy]): [string, (d: (ok: boolean, info: string) => void) => void] => [name, (d) => run(c, hooks, name, dy, d)]), ["D1 model-designed diamond cottage via ai:bp", (d) => designTest(c, d)]];
    const next = (i: number) => {
      if (i >= all.length) {
        try { for (let y = c.G - DEEP; y <= c.G + 6; y++) layer(c, y, "minecraft:air"); p.teleport(home, { dimension: dim }); entityOf(p)?.teleport(home, { dimension: dim }); } catch { /* ignore */ }
        const pass = results.filter(Boolean).length;
        return void p.sendMessage(`${pass === results.length ? "§a" : "§c"}[selftest xray] ${pass}/${results.length} passed (v${__VERSION__})`);
      }
      system.runTimeout(() => all[i][1]((ok, info) => { results.push(ok); p.sendMessage(`${ok ? "§a[PASS]" : "§c[FAIL]"} §f${all[i][0]}: §7${info}`); system.runTimeout(() => next(i + 1), 40); }), 20);
    };
    next(0);
  });
}
