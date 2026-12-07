import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOrder, tally, missing, floorColumns, describe } from "../src/build/materials.ts";

const w = (x: number, y: number, z: number, block: string) => ({ x, y, z, block });

test("buildOrder sorts bottom-up", () => {
  const o = buildOrder([w(0, 2, 0, "a:b"), w(1, 0, 0, "a:b"), w(0, 0, 0, "a:b")]);
  assert.deepEqual(o.map((i) => [i.x, i.y]), [[0, 0], [1, 0], [0, 2]]);
});
test("tally ignores air", () => {
  const t = tally([w(0, 0, 0, "minecraft:stone"), w(1, 0, 0, "minecraft:stone"), w(2, 0, 0, "minecraft:air")]);
  assert.equal(t.get("minecraft:stone"), 2);
  assert.equal(t.has("minecraft:air"), false);
});
test("missing reports shortages only", () => {
  const m = missing(new Map([["a:x", 5], ["a:y", 2]]), new Map([["a:x", 3], ["a:y", 9]]));
  assert.deepEqual([...m], [["a:x", 2]]);
  assert.equal(describe(m), "a:x x2");
});
test("floorColumns dedupes y==0 cells", () => {
  const c = floorColumns([w(0, 0, 0, "a:b"), w(0, 0, 0, "a:c"), w(1, 1, 0, "a:b"), w(2, 0, 2, "minecraft:air")]);
  assert.deepEqual(c, [[0, 0]]);
});

import { isSoftBlock } from "../src/build/materials.ts";
test("isSoftBlock: plants soft, ground hard", () => {
  for (const id of ["minecraft:short_grass", "minecraft:oak_leaves", "minecraft:poppy", "minecraft:snow_layer"]) assert.equal(isSoftBlock(id), true, id);
  for (const id of ["minecraft:grass_block", "minecraft:dirt", "minecraft:stone", "minecraft:sand", "minecraft:oak_log"]) assert.equal(isSoftBlock(id), false, id);
});

import { boundsOf, standCell, routeAround, buildOrderBySide, sideOf } from "../src/build/materials.ts";
test("standCell: right outside the nearest side, within reach for 7x7 and 5x5", () => {
  for (const n of [5, 7]) {
    const b = boundsOf([w(0, 0, 0, "a:b"), w(n - 1, 5, n - 1, "a:b")]);
    for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
      const c = standCell(b, { x, z });
      assert.ok(c.x < 0 || c.x > n - 1 || c.z < 0 || c.z > n - 1, `${n}: ${x},${z} stand cell must be outside`);
      assert.ok(Math.hypot(c.x - x, c.z - z) <= 5, `${n}: ${x},${z} out of reach (${c.x},${c.z})`);
    }
  }
});
test("buildOrderBySide groups by side then bottom-up", () => {
  const b = boundsOf([w(0, 0, 0, "a:b"), w(6, 5, 6, "a:b")]);
  const o = buildOrderBySide([w(6, 0, 3, "a:b"), w(0, 3, 3, "a:b"), w(0, 0, 3, "a:b")], b);
  assert.deepEqual(o.map((i) => [i.x, i.y]), [[0, 0], [0, 3], [6, 0]]);
  assert.equal(sideOf(b, { x: 0, z: 3 }), 0);
});
test("routeAround goes around corners the short way", () => {
  const b = boundsOf([w(0, 0, 0, "a:b"), w(6, 5, 6, "a:b")]);
  assert.deepEqual(routeAround(b, { x: 3, z: -2 }, { x: 3, z: -2 }), []);
  assert.deepEqual(routeAround(b, { x: 3, z: -2 }, { x: 8, z: 3 }), [{ x: 8, z: -2 }]);          // adjacent: one corner
  assert.equal(routeAround(b, { x: 3, z: -2 }, { x: 3, z: 8 }).length, 2);                         // opposite: two corners
  assert.deepEqual(routeAround(b, { x: -2, z: 3 }, { x: 3, z: -2 }), [{ x: -2, z: -2 }]);
});
