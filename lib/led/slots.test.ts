import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rectsOverlap } from "../signatures/layout.ts";
import { layoutSlots, type SlotItem } from "./slots.ts";
import { STAGE_HEIGHT, STAGE_WIDTH, WISH_EXCLUSIONS } from "./stage.ts";
import { PILL_TIERS } from "./wishText.ts";

const items = (n: number, from = 0): SlotItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `wish-${i + from}`, tier: PILL_TIERS[(i + from) % PILL_TIERS.length] }));

describe("charging frame slots", () => {
  it("always places every wish, up to 20, clear of each other, the star and podium", () => {
    for (let n = 1; n <= 20; n += 1) {
      const { boxes } = layoutSlots(items(n));
      assert.equal(boxes.length, n);
      for (const [i, a] of boxes.entries()) {
        assert.ok(a.left >= 0 && a.top >= 0 && a.left + a.width <= STAGE_WIDTH && a.top + a.height <= STAGE_HEIGHT);
        for (const z of WISH_EXCLUSIONS) assert.equal(rectsOverlap(a, z, 0), false, `${a.id} on star/podium (n=${n})`);
        for (const b of boxes.slice(i + 1)) assert.equal(rectsOverlap(a, b, 6), false, `${a.id} × ${b.id} (n=${n})`);
      }
    }
  });

  it("gives wish 21 the place wish 1 left, and moves nobody else", () => {
    const first = layoutSlots(items(20));
    const second = layoutSlots(items(20, 1), first);
    assert.equal(second.slots.get("wish-20"), first.slots.get("wish-0"));
    for (const box of second.boxes) {
      const before = first.boxes.find((b) => b.id === box.id);
      if (before) assert.deepEqual(box, before);
    }
  });

  it("does not line pills up in rows", () => {
    const tops = layoutSlots(items(20)).boxes.map((b) => Math.round(b.top));
    assert.ok(new Set(tops).size >= 18);
  });
});
