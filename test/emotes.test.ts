import { test } from "node:test";
import assert from "node:assert/strict";
import { FACES } from "../src/companion/emotes.ts";

test("every face uses a valid mouth variant (0..6)", () => {
  for (const [k, f] of Object.entries(FACES)) assert.ok(Number.isInteger(f.mouth) && f.mouth >= 0 && f.mouth <= 6, k);
});
