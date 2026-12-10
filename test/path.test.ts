import { test } from "node:test";
import assert from "node:assert/strict";
import { Snapshot, type Cell } from "../src/perception/grid.ts";
import { findPath, smoothPath } from "../src/perception/path.ts";

const AIR: Cell = { id: "minecraft:air", air: true, liquid: false };
const mk = (id: string, liquid = false): Cell => ({ id, air: false, liquid });
/** Flat ground (top y=0). `walls`: [x0,x1,z0,z1,height] boxes of stone on top. `water`: [x0,x1,z0,z1] pond (surface level with the ground). */
function world(walls: number[][] = [], water: number[][] = []) {
  const s = new Snapshot(-30, -6, -30, 61, 30, 61);
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) {
    let h = 0, wet = false;
    for (const [x0, x1, z0, z1, hh] of walls) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) h = hh;
    for (const [x0, x1, z0, z1] of water) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) wet = true;
    for (let y = -6; y < 24; y++) s.set(x, y, z, wet && y === 0 ? mk("minecraft:water", true) : y <= h && !(wet && y <= 0) ? mk("minecraft:stone") : wet && y < 0 ? mk("minecraft:dirt") : AIR);
  }
  return s;
}
const cell = (x: number, z: number) => ({ x, y: 1, z });

test("A*: straight line on open ground, and around a wall too high to jump", () => {
  const s = world([[5, 5, -10, 10, 5]]);                       // a 5-high wall, 21 wide
  const direct = findPath(s.src, cell(0, 0), cell(4, 0), { maxUp: 3 });
  assert.ok(direct && direct.length <= 5);
  const around = findPath(s.src, cell(0, 0), cell(10, 0), { maxUp: 3 });
  assert.ok(around, "found a way round");
  assert.ok(around.some((c) => Math.abs(c.z) >= 10), "goes round the end of the wall");
  assert.ok(around.every((c) => c.x !== 5 || Math.abs(c.z) > 10));
});
test("A*: jumps over a 3-high wall when allowed, goes round when it may not", () => {
  const s = world([[5, 5, -10, 10, 3]]);
  const jump = findPath(s.src, cell(0, 0), cell(10, 0), { maxUp: 3 });
  assert.ok(jump && jump.length <= 12, `short path (${jump?.length})`);
  const step = findPath(s.src, cell(0, 0), cell(10, 0), { maxUp: 1 });
  assert.ok(step && step.length > 20);
});
test("A*: water is avoided; no way gives null", () => {
  const s = world([], [[3, 8, -4, 4]]);
  const p = findPath(s.src, cell(0, 0), cell(12, 0));
  assert.ok(p);
  for (const c of p) assert.ok(!(c.x >= 3 && c.x <= 8 && c.z >= -4 && c.z <= 4), "never in the pond");
  const boxed = world([[-30, 30, 3, 3, 9], [-30, 30, -3, -3, 9], [-3, -3, -3, 3, 9], [3, 3, -3, 3, 9]]);
  assert.equal(findPath(boxed.src, cell(0, 0), cell(20, 0), { maxUp: 3 }), null);
});
test("smoothPath keeps only the corners", () => {
  const s = world([[5, 5, -10, 10, 5]]);
  const p = findPath(s.src, cell(0, 0), cell(10, 0), { maxUp: 3 }) as ReturnType<typeof findPath> & object;
  const sm = smoothPath(s.src, cell(0, 0), p, 3);
  assert.ok(sm.length < p.length / 2 && sm.length >= 2, `${sm.length} of ${p.length}`);
});
