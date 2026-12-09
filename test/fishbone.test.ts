import { test } from "node:test";
import assert from "node:assert/strict";
import { Snapshot, type Cell } from "../src/perception/grid.ts";
import { Fishbone, legOk, visibleOres } from "../src/mine/fishbone.ts";
import { blockDrop, mineable, oreKind } from "../src/mine/ore.ts";

const AIR: Cell = { id: "minecraft:air", air: true, liquid: false };
const mk = (id: string, liquid = false): Cell => ({ id, air: false, liquid });
const none = () => false;
function world() {
  const s = new Snapshot(-40, -20, -40, 81, 40, 81);
  for (let x = -40; x <= 40; x++) for (let z = -40; z <= 40; z++) for (let y = -20; y < 20; y++) s.set(x, y, z, y > 0 ? AIR : mk(y >= -2 ? "minecraft:dirt" : "minecraft:stone"));
  return s;
}
/** Run the planner to the end, applying each leg to the world like the digger does. */
function run(s: Snapshot, o: { y: number; len: number; branchLen: number; spacing: number }) {
  const fb = new Fishbone({ x: 0, y: 1, z: 0 }, { ...o, can: mineable });
  const legs: string[] = [];
  for (let i = 0; i < 500; i++) {
    const leg = fb.next(s.src, none);
    if (!leg) break;
    s.set(leg.to.x, leg.to.y, leg.to.z, AIR); s.set(leg.to.x, leg.to.y + 1, leg.to.z, AIR);
    fb.done(leg); legs.push(leg.kind);
  }
  return { fb, legs };
}

test("stairs down to the ore level, then main tunnel with branches every 3 columns", () => {
  const { fb, legs } = run(world(), { y: -8, len: 9, branchLen: 4, spacing: 3 });
  assert.equal(legs.filter((k) => k === "down").length, 9);
  assert.equal(legs.filter((k) => k === "main").length, 9);
  assert.equal(legs.filter((k) => k === "branch").length, 3 * 2 * 4);
  assert.equal(fb.pos.y, -8);
});
test("a branch that hits water is dropped, the main tunnel carries on", () => {
  const s = world();
  s.set(12, -8, 2, mk("minecraft:water", true));   // beside the first branch column
  const { legs } = run(s, { y: -8, len: 6, branchLen: 4, spacing: 3 });
  assert.equal(legs.filter((k) => k === "main").length, 6);
  assert.ok(legs.filter((k) => k === "branch").length < 2 * 2 * 4);
});
test("main tunnel stops at lava ahead", () => {
  const s = world();
  const { legs } = run(s, { y: -4, len: 3, branchLen: 0, spacing: 3 });
  assert.equal(legs.filter((k) => k === "main").length, 3);
  const w = world(); for (let y = -20; y < 0; y++) w.set(8, y, 0, mk("minecraft:lava", true));
  assert.ok(run(w, { y: -4, len: 12, branchLen: 0, spacing: 3 }).legs.filter((k) => k === "main").length < 12);
});
test("ores: ids, drops, visibility", () => {
  assert.equal(oreKind("minecraft:deepslate_diamond_ore"), "diamond");
  assert.deepEqual(blockDrop("minecraft:diamond_ore", () => 0), { item: "minecraft:diamond", n: 1 });
  assert.equal(blockDrop("minecraft:deepslate", () => 0)?.item, "minecraft:cobbled_deepslate");
  const s = world();
  s.set(0, -6, 0, AIR); s.set(0, -7, 0, AIR);
  s.set(1, -6, 0, mk("minecraft:diamond_ore")); s.set(0, -9, 0, mk("minecraft:diamond_ore"));
  const ores = visibleOres(s.src, { x: 0, y: -7, z: 0 }, [{ x: 0, y: -7, z: 0 }, { x: 0, y: -6, z: 0 }], none);
  assert.equal(ores.length, 1);
  assert.equal(legOk(s.src, { x: 0, y: -7, z: 0 }, none, mineable), true);
});
