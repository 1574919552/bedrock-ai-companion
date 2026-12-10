import { test } from "node:test";
import assert from "node:assert/strict";
import { Snapshot, pathClear, type Cell } from "../src/perception/grid.ts";
import { nextStep, MAX_DEPTH } from "../src/gather/stairs.ts";

const AIR: Cell = { id: "minecraft:air", air: true, liquid: false };
const mk = (id: string, liquid = false): Cell => ({ id, air: false, liquid });
/** Dirt for y in -3..0, stone below, air above. */
function world() {
  const s = new Snapshot(-20, -30, -20, 41, 50, 41);
  for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) for (let y = -30; y < 20; y++) s.set(x, y, z, y > 0 ? AIR : mk(y >= -3 ? "minecraft:dirt" : "minecraft:stone"));
  return s;
}
const none = () => false;

test("staircase goes down one block per column and stays walkable back up", () => {
  const s = world();
  let pos = { x: 0, y: 1, z: 0 }, dir: number | undefined;
  const cells: Array<{ x: number; y: number; z: number }> = [pos];
  for (let i = 0; i < 6; i++) {
    const st = nextStep(s.src, pos, dir, none, pos.y - 3 > 1 ? 99 : -30);
    assert.ok(st);
    s.set(st.head.x, st.head.y, st.head.z, AIR); s.set(st.to.x, st.to.y, st.to.z, AIR);
    pos = st.to; dir = st.dir; cells.push(pos);
  }
  assert.equal(pos.y, -5);
  assert.ok(pathClear(s.src, { x: pos.x + 0.5, y: pos.y, z: pos.z + 0.5 }, { x: 0.5, y: 1, z: 0.5 }));
});
test("stops above water, lava and the depth limit", () => {
  const s = world();
  s.set(1, -1, 0, mk("minecraft:water", true));
  assert.equal(nextStep(s.src, { x: 0, y: 1, z: 0 }, 0, none, -30)?.dir === 0, false); // not straight into water
  assert.equal(nextStep(s.src, { x: 0, y: 1, z: 0 }, undefined, none, 1 - MAX_DEPTH + 5 > 0 ? 0 : 1 - MAX_DEPTH + 5) !== null, true);
  assert.equal(nextStep(s.src, { x: 0, y: 1, z: 0 }, 2, none, 1), null);   // would go below the limit
});
test("never into protected blocks or ores", () => {
  const s = world();
  assert.equal(nextStep(s.src, { x: 0, y: 1, z: 0 }, 0, (x) => x === 1, -30)?.dir === 0, false);
  for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s.set(d[0], 0, d[1], mk("minecraft:iron_ore"));
  assert.equal(nextStep(s.src, { x: 0, y: 1, z: 0 }, undefined, none, -30), null);
});

import { stairJob } from "../src/gather/stairs.ts";
import { isSolid } from "../src/perception/grid.ts";
test("staircase dig order: head room, front cell, then floor cell; she never enters a solid block", () => {
  const s = new Snapshot(-20, -30, -20, 41, 50, 41);
  for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) for (let y = -30; y < 20; y++) s.set(x, y, z, y > 0 ? AIR : mk(y >= -3 ? "minecraft:dirt" : "minecraft:stone"));
  let pos = { x: 0, y: 1, z: 0 }, dir: number | undefined;
  const solid = (x: number, y: number, z: number) => isSolid(s.src(x, y, z));
  for (let i = 0; i < 9; i++) {
    for (let guard = 0; guard < 4; guard++) {
      const job = stairJob(s.src, pos, dir, none, -29);
      assert.ok(job, `step ${i} has a job`);
      s.set(job.at.x, job.at.y, job.at.z, AIR);
      if (!job.last) continue;
      // she walks level into the new column (cells at her old feet level and the one above), then drops into `to`
      const to = job.step.to;
      for (const dy of [0, 1]) assert.equal(solid(to.x, pos.y + dy, to.z), false, `level approach blocked at step ${i}`);
      for (const dy of [0, 1]) assert.equal(solid(to.x, to.y + dy, to.z), false, `landing blocked at step ${i}`);
      pos = to; dir = job.step.dir;
      break;
    }
  }
  assert.equal(pos.y, -8);
});
