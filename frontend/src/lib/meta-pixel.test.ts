import assert from "node:assert/strict";
import test from "node:test";
import { buildCartParams, buildProductParams, getCartTrackingKey, setMarketingConsent, trackMetaEvent } from "./meta-pixel.ts";

test("builds commercial product parameters without personal data", () => {
  assert.deepEqual(buildProductParams({ id: 7, name: "Colar", price: 129.9 }), {
    content_ids: ["7"], content_name: "Colar", content_type: "product",
    contents: [{ id: "7", quantity: 1, item_price: 129.9 }], value: 129.9, currency: "BRL", num_items: 1,
  });
});

test("builds cart parameters and a stable deduplication key", () => {
  const items = [{ productId: 7, name: "Colar", quantity: 2, unitPrice: 129.9, subtotal: 259.8 }];
  assert.equal(buildCartParams(items, 259.8).num_items, 2);
  assert.equal(getCartTrackingKey(items, 259.8), getCartTrackingKey(items, 259.8));
  assert.notEqual(getCartTrackingKey(items, 259.8), getCartTrackingKey([{ ...items[0], quantity: 1 }], 129.9));
});

test("queues an event before the Meta script is ready when consent is granted", () => {
  const calls: unknown[][] = [];
  const storage = new Map([["angel-marketing-consent-v1", "granted"]]);
  const fakeWindow = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
    },
  } as unknown as Window;
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });

  assert.equal(trackMetaEvent("ViewContent", { content_ids: ["7"] }), true);
  assert.equal(typeof fakeWindow.fbq, "function");
  fakeWindow.fbq?.("test-capture");
  calls.push(...(fakeWindow.fbq?.queue ?? []));
  assert.ok(calls.some(([name]) => name === "track"));
});

test("does not create or send a Pixel event without granted consent", () => {
  const fakeWindow = {
    localStorage: { getItem: () => "denied" },
  } as unknown as Window;
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });

  assert.equal(trackMetaEvent("AddToCart", { content_ids: ["7"] }), false);
  assert.equal(fakeWindow.fbq, undefined);
});

test("delegates new events to the SDK after callMethod becomes available", () => {
  const calls: unknown[][] = [];
  const storage = new Map([["angel-marketing-consent-v1", "granted"]]);
  const fakeWindow = {
    localStorage: { getItem: (key: string) => storage.get(key) ?? null },
  } as unknown as Window;
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });

  assert.equal(trackMetaEvent("PageView"), true);
  const fbq = fakeWindow.fbq;
  assert.ok(fbq);
  fbq.callMethod = (...args) => calls.push(args);
  const queueLengthBefore = fbq.queue?.length ?? 0;

  assert.equal(trackMetaEvent("AddToCart", { content_ids: ["7"] }), true);
  assert.deepEqual(calls, [["track", "AddToCart", { content_ids: ["7"] }]]);
  assert.equal(fbq.queue?.length, queueLengthBefore);
});

test("revoking consent clears pending tracking events", () => {
  const storage = new Map([["angel-marketing-consent-v1", "granted"]]);
  const fakeWindow = {
    localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) },
    dispatchEvent: () => true,
  } as unknown as Window;
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });

  assert.equal(trackMetaEvent("InitiateCheckout"), true);
  assert.equal(fakeWindow.fbq?.queue?.some(([name]) => name === "track"), true);
  setMarketingConsent("denied");
  assert.equal(storage.get("angel-marketing-consent-v1"), "denied");
  assert.equal(fakeWindow.fbq?.queue?.some(([name]) => name === "track"), false);
});
