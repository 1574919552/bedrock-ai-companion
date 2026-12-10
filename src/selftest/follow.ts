import { BlockVolume, Player, system, type Dimension } from "@minecraft/server";
import { isCreative } from "../build/inventory";
import { isSolid } from "../perception/grid";
import { toCell } from "../perception/scan";
import { entityOf } from "../companion/companion";

// /scriptevent ai:selftest follow (creative) -> a sandbox in the sky; the script "runs" you along a course (flat, 4 stairs up, a 1-high wall, a 3-high wall, a 4-high wall) and watches her follow.
const X0 = -6, X1 = 56, Z = 6, LEN = 48;
/** Height of the ground above the base level G at world offset x. */
const H = (x: number) => (x < 8 ? 0 : x < 16 ? Math.floor((x - 8) / 2) + 1 : x >= 24 && x < 25 ? 5 : x >= 32 && x < 33 ? 7 : x >= 40 && x < 41 ? 8 : 4);

function build(dim: Dimension, bx: number, bz: number, G: number) {
  const vol = (x0: number, x1: number, y0: number, y1: number, id: string) => dim.fillBlocks(new BlockVolume({ x: bx + x0, y: y0, z: bz - Z }, { x: bx + x1, y: y1, z: bz + Z }), id);
  vol(X0, X1, G - 3, G + 9, "minecraft:air");
  for (let x = X0; x <= X1; x++) {
    const h = x < 0 ? 0 : H(x);
    vol(x, x, G - 3, G + h - 1, "minecraft:dirt"); vol(x, x, G + h, G + h, "minecraft:grass_block");
  }
}

export function registerFollowSelfTest() {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player) || ev.id !== "ai:selftest" || ev.message.trim() !== "follow") return;
    if (!entityOf(p)) return void p.sendMessage("§cSummon her first: /scriptevent ai:summon");
    if (!isCreative(p)) return void p.sendMessage("§cSwitch to creative mode first");
    const home = p.location, dim = p.dimension, G = Math.min(Math.floor(home.y) + 25, 230);
    const bx = Math.floor(home.x), bz = Math.floor(home.z);
    p.sendMessage("§e[selftest follow] building a sandbox in the sky, then you run a course (about 1 minute)...");
    try { build(dim, bx, bz, G); } catch (e) { return void p.sendMessage(`§c[FAIL] could not build the course (chunks not loaded?): ${String(e)}`); }
    const surf = (x: number) => G + (x < 0 ? 0 : H(Math.floor(x))) + 1;
    p.teleport({ x: bx + 0.5, y: surf(0.5), z: bz + 0.5 }, { dimension: dim, facingLocation: { x: bx + 20, y: surf(0.5) + 1.6, z: bz + 0.5 } });
    entityOf(p)?.teleport({ x: bx - 2.5, y: surf(0), z: bz + 0.5 }, { dimension: dim });
    let x = 0.5, tick = 0, clip = 0, firstClip = "", maxLag = 0, tp = 0, prev: { x: number; y: number; z: number } | undefined, endWait = 0;
    const tps: string[] = [];
    const handle = system.runInterval(() => {
      if (!p.isValid) { system.clearRun(handle); return; }
      tick++;
      if (tick > 40 && x < LEN) { x += 0.2; p.teleport({ x: bx + x, y: surf(x), z: bz + 0.5 }, { dimension: dim, facingLocation: { x: bx + x + 10, y: surf(x) + 1.6, z: bz + 0.5 } }); }
      const e = entityOf(p);
      if (!e) return;
      const l = e.location;
      maxLag = Math.max(maxLag, Math.abs(bx + x - l.x));
      if (prev && Math.hypot(l.x - prev.x, l.y - prev.y, l.z - prev.z) > 2.5) { tp++; tps.push(`x=${(l.x - bx).toFixed(0)}`); }
      prev = { x: l.x, y: l.y, z: l.z };
      for (const dy of [0.1, 1.0]) {
        const b = dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y + dy), z: Math.floor(l.z) });
        if (b && isSolid(toCell(b))) { clip++; if (!firstClip) firstClip = `${b.typeId}@${b.x - bx},${b.y - G},${b.z - bz} she=${(l.x - bx).toFixed(1)},${(l.y - G).toFixed(1)}`; break; }
      }
      const near = Math.hypot(bx + x - l.x, bz + 0.5 - l.z) < 5;
      if (x >= LEN) endWait++;
      if ((x >= LEN && (near || endWait > 400)) || tick > 2400) {
        system.clearRun(handle);
        dim.fillBlocks(new BlockVolume({ x: bx + X0, y: G - 3, z: bz - Z }, { x: bx + X1, y: G + 9, z: bz + Z }), "minecraft:air");
        try { p.teleport(home, { dimension: dim }); entityOf(p)?.teleport(home, { dimension: dim }); } catch { /* ignore */ }
        const probs: string[] = [];
        if (!near) probs.push("she did not catch up at the end");
        if (clip > 0) probs.push(`clipped into blocks ${clip} ticks (first: ${firstClip})`);
        p.sendMessage(`${probs.length === 0 ? "§a[PASS]" : "§c[FAIL]"} §ffollow: §7${probs.join("; ") || "ok"} [teleports ${tp}${tps.length ? " at " + tps.join(" ") : ""}, max lag ${maxLag.toFixed(1)}, v${__VERSION__}]`);
      }
    }, 1);
  });
}
