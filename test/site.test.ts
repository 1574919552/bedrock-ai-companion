import { test } from "node:test";
import assert from "node:assert/strict";
import { pickSite, siteScore, type ColFn } from "../src/build/site.ts";

const F = { minX: 0, maxX: 4, minZ: 0, maxZ: 4 };
test("flat ground keeps the pointed spot", () => {
  const col: ColFn = () => ({ y: 64, bad: 0 });
  const s = pickSite(col, F, { x: 10, z: 10 });
  assert.equal(s?.moved, 0);
});
test("pond at the pointed spot moves her to dry flat ground", () => {
  const col: ColFn = (x, z) => (x >= 6 && x <= 11 && z >= 6 && z <= 11 ? { y: 62, bad: 50 } : { y: 64, bad: 0 });
  const s = pickSite(col, F, { x: 8, z: 8 });
  assert.ok(s && s.moved > 0);
  assert.ok(siteScore(col, F, s.x, s.z) < 3);
});
test("bumpy ground moves to the flat patch", () => {
  const col: ColFn = (x, z) => (x < 0 ? { y: 64, bad: 0 } : { y: 64 + ((x * 7 + z * 3) % 4), bad: 0 });
  const s = pickSite(col, F, { x: 4, z: 4 });
  assert.ok(s && s.x <= -2);
});
test("no ground anywhere gives null", () => {
  assert.equal(pickSite(() => null, F, { x: 0, z: 0 }), null);
});
