import { test } from "node:test";
import assert from "node:assert/strict";
import { Snapshot, standFor, walkY, pathClear, blockersTo, exposed, nearManMade, type Cell } from "../src/perception/grid.ts";
import { findTargets } from "../src/perception/targets.ts";

const AIR: Cell = { id: "minecraft:air", air: true, liquid: false };
const GRASS: Cell = { id: "minecraft:tallgrass", air: false, liquid: false };
const mk = (id: string): Cell => ({ id, air: false, liquid: false });
/** Flat world: solid `ground` for y<=0, air above; edit with set(). */
function world(ground = "minecraft:dirt") {
  const s = new Snapshot(-20, -5, -20, 41, 20, 41);
  for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) for (let y = -5; y < 15; y++) s.set(x, y, z, y <= 0 ? mk(ground) : AIR);
  return s;
}

test("standFor: on top of a neighbour to mine a flat-ground block", () => {
  const s = world();
  const st = standFor(s.src, { x: 0, y: 0, z: 0 });
  assert.ok(st && st.y === 1);
});
test("tall grass does not stop her standing", () => {
  const s = world();
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) s.set(x, 1, z, GRASS);
  assert.ok(standFor(s.src, { x: 0, y: 0, z: 0 }));
  assert.equal(exposed(s.src, 0, 0, 0), true);
});
test("walkY steps up one block and refuses a wall", () => {
  const s = world();
  s.set(2, 1, 0, mk("minecraft:dirt"));
  assert.equal(walkY(s.src, 2, 0, 1), 2);
  s.set(5, 1, 0, mk("minecraft:dirt")); s.set(5, 2, 0, mk("minecraft:dirt")); // 2 high: wall
  assert.equal(walkY(s.src, 5, 0, 1), null);
});
test("pathClear: flat ground yes, through a hill no", () => {
  const s = world();
  assert.ok(pathClear(s.src, { x: 0.5, y: 1, z: 0.5 }, { x: 8.5, y: 1, z: 0.5 }));
  for (let y = 1; y <= 4; y++) for (let z = -2; z <= 2; z++) s.set(4, y, z, mk("minecraft:dirt"));
  assert.equal(pathClear(s.src, { x: 0.5, y: 1, z: 0.5 }, { x: 8.5, y: 1, z: 0.5 }), false);
});
test("blockersTo lists what is between her eyes and the block", () => {
  const s = world();
  s.set(3, 1, 0, mk("minecraft:dirt")); s.set(3, 2, 0, mk("minecraft:dirt"));
  const b = blockersTo(s.src, { x: 0.5, y: 1, z: 0.5 }, { x: 5, y: 1, z: 0 });
  assert.ok(b.length >= 1 && b.every((c) => c.x < 5));
});
test("nearManMade finds planks within 2 blocks", () => {
  const s = world();
  assert.equal(nearManMade(s.src, { x: 0, y: 1, z: 0 }), false);
  s.set(2, 1, 0, mk("minecraft:oak_planks"));
  assert.equal(nearManMade(s.src, { x: 0, y: 1, z: 0 }), true);
});
test("findTargets: exposed stone on a flat stone floor, closest first; trees need leaves", () => {
  const s = world("minecraft:stone");
  const t = findTargets(s.src, { x: 0.5, y: 1, z: 0.5 }, "stone", () => false);
  assert.ok(t.length > 100);
  assert.ok(Math.hypot(t[0].at.x, t[0].at.z) <= 1.5);
  assert.deepEqual(findTargets(s.src, { x: 0.5, y: 1, z: 0.5 }, "stone", () => true), []);
  for (let y = 1; y <= 4; y++) s.set(6, y, 6, mk("minecraft:oak_log"));
  assert.equal(findTargets(s.src, { x: 0.5, y: 1, z: 0.5 }, "log", () => false).length, 0);   // a log column without leaves is a building
  s.set(6, 5, 6, mk("minecraft:oak_leaves"));
  assert.ok(findTargets(s.src, { x: 0.5, y: 1, z: 0.5 }, "log", () => false).length >= 1);
});
test("she must be able to walk back out: a 2-deep pit is not a valid stand", () => {
  const s = world();
  s.set(3, 0, 0, AIR); s.set(3, -1, 0, AIR);               // pit 2 deep
  const from = { x: 0.5, y: 1, z: 0.5 };
  assert.equal(pathClear(s.src, from, { x: 3.5, y: -1, z: 0.5 }), true);    // dropping in is possible ...
  assert.equal(pathClear(s.src, { x: 3.5, y: -1, z: 0.5 }, from), false);   // ... but she could not climb out (2 high): gather checks both directions
  s.set(3, -1, 0, mk("minecraft:dirt"));                   // 1 deep
  assert.equal(pathClear(s.src, from, { x: 3.5, y: 0, z: 0.5 }), true);
  assert.equal(pathClear(s.src, { x: 3.5, y: 0, z: 0.5 }, from), true);     // and back out
});
test("sweepOrder digs a compact patch row by row, alternating direction", async () => {
  const { sweepOrder } = await import("../src/perception/targets.ts");
  const c = [];
  for (let x = 0; x < 10; x++) for (let z = 0; z < 10; z++) c.push({ at: { x, y: 0, z }, stand: { x, y: 1, z }, kind: "dirt" as const });
  c.sort((p, q) => Math.hypot(p.at.x, p.at.z) - Math.hypot(q.at.x, q.at.z));
  const o = sweepOrder(c, 16);
  assert.equal(o.length, 16);
  assert.ok(o.every((t) => t.at.x < 4 && t.at.z < 4));                    // a 4x4 patch, not a diagonal ditch
  assert.deepEqual(o.slice(0, 4).map((t) => t.at.x), [0, 1, 2, 3]);       // row 0 forward
  assert.deepEqual(o.slice(4, 8).map((t) => t.at.x), [3, 2, 1, 0]);       // row 1 back
});
test("nearLiquid sees water or lava within one block", async () => {
  const { nearLiquid } = await import("../src/perception/grid.ts");
  const s = world();
  assert.equal(nearLiquid(s.src, { x: 0.5, y: 1, z: 0.5 }), false);
  s.set(1, 1, 0, { id: "minecraft:lava", air: false, liquid: true });
  assert.equal(nearLiquid(s.src, { x: 0.5, y: 1, z: 0.5 }), true);
  assert.equal(nearLiquid(s.src, { x: 5.5, y: 1, z: 0.5 }), false);
});
