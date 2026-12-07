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
