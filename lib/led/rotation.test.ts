import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LED_MAX_VISIBLE, LED_PINNED_NEWEST, assignSlots, pickVisible } from "./rotation.ts";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`);

describe("LED wish rotation", () => {
  it("shows everything while it fits", () => {
    assert.deepEqual(pickVisible(ids(5), 0), ids(5));
    assert.deepEqual(pickVisible(ids(LED_MAX_VISIBLE), 7), ids(LED_MAX_VISIBLE));
  });

  it("caps the wall and always keeps the newest wishes", () => {
    const all = ids(60);
    for (const tick of [0, 1, 2, 9, 37]) {
      const shown = pickVisible(all, tick);
      assert.equal(shown.length, LED_MAX_VISIBLE);
      assert.deepEqual(shown.slice(-LED_PINNED_NEWEST), all.slice(-LED_PINNED_NEWEST));
      assert.equal(new Set(shown).size, shown.length);
      // keeps the wall's oldest → newest order
      assert.deepEqual(shown, [...shown].sort((a, b) => all.indexOf(a) - all.indexOf(b)));
    }
  });

  it("rotates a few older wishes per tick and eventually shows all of them", () => {
    const all = ids(40);
    const a = new Set(pickVisible(all, 0));
    const b = new Set(pickVisible(all, 1));
    const swapped = [...a].filter((id) => !b.has(id)).length;
    assert.ok(swapped > 0 && swapped <= 3, `swapped ${swapped}`);
    const seen = new Set<string>();
    for (let t = 0; t < 40; t += 1) pickVisible(all, t).forEach((id) => seen.add(id));
    assert.equal(seen.size, all.length);
  });

  it("keeps wishes in their slot and gives newcomers the freed ones", () => {
    const all = ids(40);
    const a = assignSlots(new Map(), pickVisible(all, 0), LED_MAX_VISIBLE);
    assert.equal(new Set(a.values()).size, LED_MAX_VISIBLE);
    const visible = pickVisible(all, 1);
    const b = assignSlots(a, visible, LED_MAX_VISIBLE);
    assert.equal(b.size, visible.length);
    assert.equal(new Set(b.values()).size, b.size);
    for (const id of visible) {
      if (a.has(id)) assert.equal(b.get(id), a.get(id));
    }
    // same input again changes nothing (safe under React's double render)
    assert.deepEqual(assignSlots(b, visible, LED_MAX_VISIBLE), b);
  });
});
