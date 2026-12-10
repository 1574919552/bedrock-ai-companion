import { test } from "node:test";
import assert from "node:assert/strict";
import { companionSpot, hoverSpot, stepToward, updateHeading, yawOf } from "../src/companion/flight.ts";

test("spot is two blocks to the owner's right, same height", () => {
  const s = companionSpot({ x: 0, y: 80, z: 0 }, { x: 0, y: 0, z: -1 });   // facing north: right is east (+x)
  assert.ok(Math.abs(s.x - 2) < 1e-9 && s.y === 80 && s.z > 0);            // a little behind (south)
  const e = companionSpot({ x: 0, y: 80, z: 0 }, { x: 1, y: 0.3, z: 0 });  // facing east: right is south (+z)
  assert.ok(e.z > 1.9 && e.x < 0);
});
test("stepToward eases, caps its speed and arrives", () => {
  const far = stepToward({ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 });
  assert.ok(far.x > 0 && far.x <= 0.8 + 1e-9);
  const near = stepToward({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  assert.ok(near.x > 0 && near.x < 1);
  assert.deepEqual(stepToward({ x: 0, y: 0, z: 0 }, { x: 0.01, y: 0, z: 0 }), { x: 0.01, y: 0, z: 0 });
});
test("yaw follows Minecraft's convention", () => {
  assert.ok(Math.abs(yawOf({ x: 0, y: 0, z: 1 })) < 1e-9);          // +z = 0
  assert.ok(Math.abs(yawOf({ x: -1, y: 0, z: 0 }) - 90) < 1e-9);    // -x = 90 (west)
});
test("heading ignores head turning while hovering and follows real movement", () => {
  const h0 = updateHeading(undefined, { x: 0, z: 0 }, { x: 0, z: -1 });
  assert.deepEqual(h0, { x: 0, z: -1 });
  const hover = updateHeading(h0, { x: 0.01, z: 0 }, { x: 1, z: 0 });       // owner turned to look east but did not move
  assert.deepEqual(hover, h0);
  let h = h0;
  for (let i = 0; i < 30; i++) h = updateHeading(h, { x: 0.6, z: 0 }, { x: 0, z: -1 }); // flies east
  assert.ok(h.x > 0.95);
});
test("hover spot is straight ahead of the view, and facing back at the owner gives the opposite yaw", () => {
  const h = hoverSpot({ x: 0, y: 80, z: 0 }, { x: 0, y: -0.3, z: -1 });
  assert.ok(Math.abs(h.x) < 1e-9 && Math.abs(h.z + 3) < 1e-9 && h.y === 80);
  const yaw = yawOf({ x: 0 - h.x, y: 0, z: 0 - h.z });            // she looks from the spot to the owner (+z)
  assert.ok(Math.abs(yaw) < 1e-9);
});
