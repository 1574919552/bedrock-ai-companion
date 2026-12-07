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

import { boundsOf, standSpot } from "../src/build/materials.ts";
test("boundsOf and standSpot stand outside the footprint", () => {
  const b = boundsOf([w(0, 0, 0, "a:b"), w(6, 5, 6, "a:b")]);
  assert.deepEqual(b, { minX: 0, maxX: 6, minZ: 0, maxZ: 6, maxY: 5 });
  assert.deepEqual(standSpot(b, { x: -10, z: 3 }), { x: -2, z: 3 });
  assert.deepEqual(standSpot(b, { x: 3, z: 20 }), { x: 3, z: 8 });
});
