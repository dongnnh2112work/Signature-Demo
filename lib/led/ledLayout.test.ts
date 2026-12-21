import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rectsOverlap } from "../signatures/layout.ts";
import { LED_GAP, centersOf, ledBaseScale, layoutLed, type LedItem } from "./ledLayout.ts";
import { PILL_TIERS } from "./wishText.ts";
import { STAGE_HEIGHT, STAGE_WIDTH, WISH_EXCLUSIONS } from "./stage.ts";

const items = (n: number, tierOf = (i: number) => PILL_TIERS[i % 3]): LedItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `wish-${i}`, tier: tierOf(i) }));

describe("LED layout", () => {
  it("places mixed-size pills without overlaps, clear of star and podium", () => {
    const boxes = layoutLed(items(18), new Map(), ledBaseScale(18));
    assert.ok(boxes.length >= 14, `placed ${boxes.length} of 18`);
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.left >= 0 && a.top >= 0 && a.left + a.width <= STAGE_WIDTH && a.top + a.height <= STAGE_HEIGHT);
      for (const z of WISH_EXCLUSIONS) assert.equal(rectsOverlap(a, z, 0), false, `${a.id} on star/podium`);
      for (const b of boxes.slice(i + 1)) assert.equal(rectsOverlap(a, b, LED_GAP - 1), false, `${a.id} × ${b.id}`);
    }
  });

  it("uses one base scale, times the pill tier", () => {
    const s = ledBaseScale(18);
    for (const box of layoutLed(items(12), new Map(), s)) {
      assert.ok(PILL_TIERS.some((t) => Math.abs(box.scale - s * t) < 1e-9));
    }
  });

  it("keeps pills in place when others come and go", () => {
    const s = ledBaseScale(18);
    const first = layoutLed(items(16), new Map(), s);
    const prev = centersOf(first);
    const next = items(18).slice(2); // two oldest leave, two new arrive
    const second = layoutLed(next, prev, s);
    const now = centersOf(second);
    for (const id of next.map((i) => i.id)) {
      const before = prev.get(id);
      const after = now.get(id);
      if (before && after) assert.deepEqual(after, before, `${id} moved`);
    }
  });

  it("always finds room for the newest wish", () => {
    const s = ledBaseScale(18);
    const list = items(30, () => PILL_TIERS[2]);
    const boxes = layoutLed(list, new Map(), s);
    assert.ok(boxes.some((b) => b.id === list[list.length - 1].id));
  });
});
