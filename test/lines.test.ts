import { test } from "node:test";
import assert from "node:assert/strict";
import { LINES, pickLine, type LineKind } from "../src/companion/lines.ts";

test("every kind has lines and pickLine stays in range", () => {
  for (const k of Object.keys(LINES) as LineKind[]) {
    assert.ok(LINES[k].length > 0, k);
    assert.equal(pickLine(k, () => 0), LINES[k][0]);
    assert.equal(pickLine(k, () => 0.999999), LINES[k][LINES[k].length - 1]);
  }
});
