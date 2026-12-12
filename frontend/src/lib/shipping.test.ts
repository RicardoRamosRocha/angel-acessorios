import assert from "node:assert/strict";
import test from "node:test";
import { amountUntilFreeShipping, qualifiesForFreeShipping } from "./shipping.ts";

test("keeps normal shipping below the threshold", () => {
  assert.equal(qualifiesForFreeShipping(149.99), false);
  assert.equal(amountUntilFreeShipping(149.99), 0.01);
});

test("grants free shipping at and above the threshold", () => {
  assert.equal(qualifiesForFreeShipping(150), true);
  assert.equal(qualifiesForFreeShipping(150.01), true);
  assert.equal(amountUntilFreeShipping(150.01), 0);
});
