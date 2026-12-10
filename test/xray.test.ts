import { test } from "node:test";
import assert from "node:assert/strict";
import { Snapshot, type Cell } from "../src/perception/grid.ts";
import { detourLegs, senseOres } from "../src/mine/xray.ts";
import { Fishbone } from "../src/mine/fishbone.ts";
import { mineable } from "../src/mine/ore.ts";

const AIR: Cell = { id: "minecraft:air", air: true, liquid: false };
const mk = (id: string, liquid = false): Cell => ({ id, air: false, liquid });
const none = () => false;
function stone() {
  const s = new Snapshot(-30, -20, -30, 61, 40, 61);
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) for (let y = -20; y < 20; y++) s.set(x, y, z, mk("minecraft:stone"));
  return s;
}

test("senses only the wanted ore, nearest first", () => {
  const s = stone();
  s.set(5, 0, 2, mk("minecraft:iron_ore")); s.set(2, 0, 1, mk("minecraft:copper_ore")); s.set(-3, 0, 6, mk("minecraft:deepslate_iron_ore"));
  const r = senseOres(s.src, { x: 0, y: 0, z: 0 }, "iron", none);
  assert.deepEqual(r, [{ x: 5, y: 0, z: 2 }, { x: -3, y: 0, z: 6 }]);
});
test("ore next to lava is ignored", () => {
  const s = stone(); s.set(4, 0, 0, mk("minecraft:iron_ore")); s.set(5, 0, 0, mk("minecraft:lava", true));
  assert.deepEqual(senseOres(s.src, { x: 0, y: 0, z: 0 }, "iron", none), []);
});
test("detour ends next to the ore", () => {
  const legs = detourLegs({ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 3 }, 7);
  const end = legs[legs.length - 1].to;
  assert.equal(Math.abs(5 - end.x) + Math.abs(3 - end.z), 1);
  assert.ok(legs.every((l) => l.kind === "branch" && l.branch === 7 && l.to.y === 0));
});
test("ore below the floor: go right over it; too deep: no detour", () => {
  const legs = detourLegs({ x: 0, y: 0, z: 0 }, { x: 2, y: -1, z: 0 }, 1);
  assert.deepEqual(legs[legs.length - 1].to, { x: 2, y: 0, z: 0 });
  assert.deepEqual(detourLegs({ x: 0, y: 0, z: 0 }, { x: 2, y: -3, z: 0 }, 1), []);
});
test("fishbone extends only after the pattern ended; dive goes down again", () => {
  const s = stone();
  const fb = new Fishbone({ x: 0, y: 0, z: 0 }, { y: 0, len: 3, branchLen: 0, spacing: 3, can: mineable });
  assert.equal(fb.extend(), false);
  for (let i = 0; i < 20; i++) { const l = fb.next(s.src, none); if (!l) break; s.set(l.to.x, l.to.y, l.to.z, AIR); s.set(l.to.x, l.to.y + 1, l.to.z, AIR); fb.done(l); }
  assert.equal(fb.extend(), true);
  assert.ok(fb.next(s.src, none));
  fb.dive(-3);
  const l = fb.next(s.src, none);
  assert.equal(l?.kind, "down");
});
