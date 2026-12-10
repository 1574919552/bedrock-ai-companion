import { test } from "node:test";
import assert from "node:assert/strict";
import { Snapshot, isSolid, type Cell } from "../src/perception/grid.ts";
import { moveStep } from "../src/companion/move.ts";

const AIR: Cell = { id: "minecraft:air", air: true, liquid: false };
const mk = (id: string): Cell => ({ id, air: false, liquid: false });
/** Flat ground (top block y=0) plus a ramp rising one block every two columns along +x from x=2. */
function slope() {
  const s = new Snapshot(-20, -6, -20, 41, 30, 41);
  for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) {
    const h = x >= 2 ? Math.floor((x - 1) / 2) : 0;
    for (let y = -6; y < 24; y++) s.set(x, y, z, y <= h ? mk("minecraft:dirt") : AIR);
  }
  return s;
}
const ground = (x: number) => (x >= 2 ? Math.floor((x - 1) / 2) : 0) + 1;   // standing y

/** Walk from a to b tick by tick; returns ticks where her body centre (feet or head) is inside a solid block, and whether she arrived. */
function walk(s: Snapshot, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  let cur = { ...a }, clip = 0, first = "";
  for (let t = 0; t < 400; t++) {
    const n = moveStep(cur, b, true, s.src);
    if (!n) return { clip, first, arrived: true };
    cur = n;
    for (const dy of [0.1, 1.0]) if (isSolid(s.src(Math.floor(cur.x), Math.floor(cur.y + dy), Math.floor(cur.z)))) { clip++; if (!first) first = `${cur.x.toFixed(2)},${cur.y.toFixed(2)},${cur.z.toFixed(2)}`; break; }
  }
  return { clip, first, arrived: false };
}

test("walking up and down a ramp never puts her body inside a block", () => {
  const s = slope();
  const spots = [-1.5, 0.5, 2.5, 3.5, 4.5, 5.5, 7.5].map((x) => ({ x, y: ground(Math.floor(x)), z: 0.5 }));
  for (const a of spots) for (const b of spots) {
    if (a === b) continue;
    const r = walk(s, a, b);
    assert.ok(r.arrived, `arrives ${a.x} -> ${b.x}`);
    assert.equal(r.clip, 0, `no clipping ${a.x} -> ${b.x} (first at ${r.first})`);
  }
});
test("walking diagonally across the ramp edge stays out of blocks", () => {
  const s = slope();
  const r = walk(s, { x: 4, y: ground(4), z: -2 }, { x: 2.5, y: ground(2), z: 0.5 });
  assert.equal(r.clip, 0, `first at ${r.first}`);
});

import { pathClear } from "../src/perception/grid.ts";
/** The follow-selftest course: flat, 4 stairs up (x 8..16), plateau, 1-high wall at x=24, plateau, 2-high wall at x=32. */
const H = (x: number) => (x < 8 ? 0 : x < 16 ? Math.floor((x - 8) / 2) + 1 : x >= 24 && x < 25 ? 5 : x >= 32 && x < 33 ? 6 : 4);
function course() {
  const s = new Snapshot(-8, -6, -8, 60, 30, 17);
  for (let x = -8; x < 52; x++) for (let z = -8; z < 9; z++) { const h = x < 0 ? 0 : H(x); for (let y = -6; y < 24; y++) s.set(x, y, z, y <= h ? mk("minecraft:dirt") : AIR); }
  return s;
}
const stand = (x: number) => ({ x, y: (x < 0 ? 0 : H(Math.floor(x))) + 1, z: 0.5 });
test("follow course: she can walk up the stairs and over a 1-high wall without clipping, but not over a 2-high wall", () => {
  const s = course();
  assert.equal(pathClear(s.src, stand(4.5), stand(20.5)), true);
  assert.equal(pathClear(s.src, stand(21.5), stand(27.5)), true);
  assert.equal(pathClear(s.src, stand(29.5), stand(35.5)), false);
  for (const [a, b] of [[4.5, 20.5], [21.5, 27.5], [27.5, 21.5], [20.5, 4.5]]) {
    const r = walk(s, stand(a), stand(b));
    assert.ok(r.arrived && r.clip === 0, `${a} -> ${b}: arrived ${r.arrived}, clip ${r.clip} first ${r.first}`);
  }
});
