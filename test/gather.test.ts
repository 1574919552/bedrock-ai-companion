import { test } from "node:test";
import assert from "node:assert/strict";
import { planGather, isLog, isStone, hasWork } from "../src/gather/plan.ts";

test("planks: 1 log = 4 planks, leftovers are kept", () => {
  const p = planGather(new Map([["minecraft:oak_planks", 10]]));
  assert.equal(p.logs, 3);
  assert.equal(p.give.get("minecraft:oak_planks"), 12);
});
test("slabs share the planks budget (1 plank = 2 slabs)", () => {
  const p = planGather(new Map([["minecraft:oak_planks", 2], ["minecraft:oak_slab", 4]]));
  assert.equal(p.logs, 1);              // 2 + 2 planks = 4
  assert.equal(p.give.get("minecraft:oak_slab"), 4);
  assert.equal(p.give.get("minecraft:oak_planks"), 2);
});
test("cobblestone and unsupported items", () => {
  const p = planGather(new Map([["minecraft:cobblestone", 30], ["minecraft:glass", 2]]));
  assert.equal(p.stone, 30);
  assert.equal(p.logs, 0);
  assert.equal(p.unsupported.get("minecraft:glass"), 2);
  assert.equal(hasWork(p), true);
  assert.equal(hasWork(planGather(new Map([["minecraft:glass", 1]]))), false);
});
test("block matchers", () => {
  assert.ok(isLog("minecraft:birch_log"));
  assert.ok(!isLog("minecraft:stripped_oak_log"));
  assert.ok(isStone("minecraft:stone") && !isStone("minecraft:dirt"));
});
test("dirt and sand are gathered directly", () => {
  const p = planGather(new Map([["minecraft:dirt", 7], ["minecraft:sand", 3]]));
  assert.equal(p.dirt, 7); assert.equal(p.sand, 3);
  assert.equal(p.give.get("minecraft:dirt"), 7);
  assert.equal(hasWork(p), true);
});
test("she only digs natural terrain out of the way", async () => {
  const { diggable } = await import("../src/gather/plan.ts");
  assert.ok(diggable("minecraft:dirt") && diggable("minecraft:stone") && diggable("minecraft:oak_leaves"));
  assert.ok(!diggable("minecraft:oak_planks") && !diggable("minecraft:cobblestone") && !diggable("minecraft:glass") && !diggable("minecraft:oak_log"));
  assert.ok(!isStone("minecraft:cobblestone"));
});
test("protect boxes: join nearby points, keep far ones apart", async () => {
  const { addPoint, containsPoint, isManMade } = await import("../src/gather/boxes.ts");
  const list: Array<{ x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }> = [];
  for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) addPoint(list, x, 0, z);   // a 7x7 floor
  assert.equal(list.length, 1);
  assert.ok(containsPoint(list, 3, 0, 3) && !containsPoint(list, 20, 0, 3));
  addPoint(list, 40, 0, 40);
  assert.equal(list.length, 2);
  assert.equal(addPoint(list, 3, 0, 3), false);
  assert.ok(isManMade("minecraft:oak_planks") && isManMade("minecraft:glass_pane") && !isManMade("minecraft:dirt"));
});
