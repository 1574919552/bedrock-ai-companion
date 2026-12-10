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
test("execute as uses a selector", () => assert.equal(asPlayer("STURO221B", "ai:follow"), 'execute as @a[name="STURO221B"] run scriptevent ai:follow'));
test("selector name cannot break out", () => assert.equal(asPlayer('x"] run kill @a[', "ai:stay"), 'execute as @a[name="x run kill a"] run scriptevent ai:stay'));
