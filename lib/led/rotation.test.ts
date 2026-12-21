import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LED_MAX_VISIBLE, LED_PINNED_NEWEST, pickVisible } from "./rotation.ts";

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
});
