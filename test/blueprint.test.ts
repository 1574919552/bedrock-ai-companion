import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBlueprint } from "../src/build/blueprint.ts";
import { SAMPLES } from "../src/build/samples.ts";

const known = (id: string) => id.startsWith("minecraft:");
const ok = (bp: unknown) => { const r = validateBlueprint(bp, known); assert.ok(r.ok, r.ok ? "" : r.error); return r.writes; };
const bad = (bp: unknown) => { const r = validateBlueprint(bp, known); assert.equal(r.ok, false); return r.ok ? "" : r.error; };

test("samples are valid", () => { for (const bp of Object.values(SAMPLES)) assert.ok(ok(bp).length > 0); });
test("hollow_box has no interior", () => {
  const w = ok({ name: "b", ops: [{ op: "hollow_box", from: [0, 0, 0], to: [2, 2, 2], block: "minecraft:stone" }] });
  assert.equal(w.length, 26); // 27 - center
});
test("later ops override earlier", () => {
  const w = ok({ name: "b", ops: [
    { op: "fill", from: [0, 0, 0], to: [1, 0, 0], block: "minecraft:stone" },
    { op: "set_block", at: [1, 0, 0], block: "minecraft:air" }] });
  assert.equal(w.length, 2); assert.equal(w.find(b => b.x === 1)!.block, "minecraft:air");
});
test("line is contiguous", () => { assert.equal(ok({ name: "l", ops: [{ op: "line", from: [0, 0, 0], to: [5, 0, 0], block: "minecraft:stone" }] }).length, 6); });
test("rejects denied / unknown / malformed", () => {
  assert.match(bad({ ops: [{ op: "set_block", at: [0, 0, 0], block: "minecraft:command_block" }] }), /blocked/);
  assert.match(bad({ ops: [{ op: "set_block", at: [0, 0, 0], block: "mod:thing" }] }), /unknown/);
  assert.match(bad({ ops: [{ op: "set_block", at: [0, 0, 0], block: "Stone; /op" }] }), /bad block id/);
  assert.match(bad({ ops: [{ op: "set_block", at: [0.5, 0, 0], block: "minecraft:stone" }] }), /int/);
  assert.match(bad({ ops: [{ op: "nuke" }] }), /./);
  assert.match(bad(null), /object/); assert.match(bad({ ops: [] }), /non-empty/);
});
test("enforces limits", () => {
  assert.match(bad({ ops: [{ op: "fill", from: [0, 0, 0], to: [40, 40, 40], block: "minecraft:stone" }] }), /too many blocks/);
  assert.match(bad({ ops: [{ op: "set_block", at: [999, 0, 0], block: "minecraft:stone" }] }), /out of range/);
});
