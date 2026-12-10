import { test } from "node:test";
import assert from "node:assert/strict";
import { asPlayer, parseReply, toCommand } from "../actions.mjs";
import { ruleReply } from "../rules.mjs";

test("mine diamond fast", () => assert.equal(toCommand({ action: "mine", ore: "diamond", count: 5, fast: true }), "ai:mine diamond 5 y=-58 fast"));
test("mine tunnel defaults", () => assert.equal(toCommand({ action: "mine", ore: "???" }), "ai:mine tunnel"));
test("clamps", () => assert.equal(toCommand({ action: "mine", ore: "coal", count: 9999, len: 500, branch: 1, spacing: 99 }), "ai:mine coal 64 y=45 len=64 branch=2 spacing=6"));
test("unknown action rejected", () => { assert.equal(toCommand({ action: "op", name: "x" }), null); assert.equal(toCommand({ action: "build", what: "../../x; kill @a" }), null); });
test("no command injection via item", () => assert.equal(toCommand({ action: "gather", item: "log; say hi" }), null));
test("fenced json parsed, max 3 actions", () => {
  const r = parseReply('```json\n{"say":"好","actions":[{"action":"follow"},{"action":"stay"},{"action":"cancel"},{"action":"undo"}]}\n```');
  assert.equal(r.say, "好"); assert.deepEqual(r.commands, ["ai:follow", "ai:stay", "ai:cancel"]);
});
test("plain text is just speech", () => assert.deepEqual(parseReply("你好呀"), { say: "你好呀", commands: [] }));
test("rules: fastest 5 diamonds", () => assert.deepEqual(parseReply(ruleReply("最快速度挖5颗钻石")).commands, ["ai:mine diamond 5 y=-58 fast"]));
test("rules: fishbone tunnel", () => assert.deepEqual(parseReply(ruleReply("鱼骨挖矿法，挖个矿道")).commands, ["ai:mine tunnel"]));
test("legacy execute syntax", () => assert.equal(asPlayer("STURO221B", "ai:follow"), 'execute @a[name="STURO221B"] ~ ~ ~ scriptevent ai:follow'));
test("selector name cannot break out", () => assert.equal(asPlayer('x"] run kill @a[', "ai:stay"), 'execute @a[name="x run kill a"] ~ ~ ~ scriptevent ai:stay'));
import { checkBlueprint, bpCommands } from "../actions.mjs";
const BP = { name: "钻石屋", ops: [{ op: "hollow_box", from: [0, 0, 0], to: [6, 4, 6], block: "minecraft:diamond_block" }, { op: "fill", from: [3, 1, 0], to: [3, 2, 0], block: "air" }] };
test("design: valid blueprint is normalised", () => { const j = JSON.parse(checkBlueprint(BP)); assert.equal(j.ops[1].block, "minecraft:air"); });
test("design: denied block, bad coords, too big, junk op rejected", () => {
  for (const bad of [
    { ops: [{ op: "set_block", at: [0, 0, 0], block: "minecraft:tnt" }] },
    { ops: [{ op: "set_block", at: [0, 0, 99], block: "stone" }] },
    { ops: [{ op: "fill", from: [0, 0, 0], to: [40, 40, 40], block: "stone" }] },
    { ops: [{ op: "run", cmd: "kill @a", block: "stone" }] },
    { ops: [{ op: "set_block", at: [0, 0, 0], block: "stone; kill @a" }] },
  ]) assert.equal(checkBlueprint(bad), null);
});
test("design: parseReply gives numbered chunks that rejoin to the same JSON", () => {
  const r = parseReply(JSON.stringify({ say: "好", actions: [{ action: "design", blueprint: { ...BP, ops: Array(20).fill(BP.ops[0]) } }] }));
  assert.ok(r.commands.length > 1 && r.commands.every((c) => c.startsWith("ai:bp ")));
  const joined = r.commands.map((c) => c.replace(/^ai:bp \d+\/\d+ /, "")).join("");
  assert.equal(JSON.parse(joined).ops.length, 20);
});
