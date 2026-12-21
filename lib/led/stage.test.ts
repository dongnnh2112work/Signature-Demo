import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boxAabb,
  layoutSignatures,
  rectsOverlap,
  resetLayoutCache,
} from "../signatures/layout.ts";
import {
  LED_LAYOUT,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  WISH_EXCLUSIONS,
  fitStage,
  pillSide,
  pillTitleSize,
  revealDelay,
  REVEAL_BASE_MS,
  REVEAL_SPREAD_MS,
} from "./stage.ts";

describe("LED stage", () => {
  it("fits the 4:1 stage inside any screen, centred", () => {
    const wide = fitStage(3584, 896);
    assert.deepEqual(wide, { scale: 1, x: 0, y: 0 });
    const hd = fitStage(1920, 1080);
    assert.equal(hd.scale, 1920 / STAGE_WIDTH);
    assert.equal(hd.x, 0);
    assert.ok(Math.abs(hd.y - (1080 - STAGE_HEIGHT * hd.scale) / 2) < 1e-9);
    assert.equal(fitStage(0, 100).scale, 0);
  });

  it("places level pills clear of the star and podium", () => {
    for (const n of [6, 30, 80]) {
      resetLayoutCache();
      const ids = Array.from({ length: n }, (_, i) => `led-${n}-${i}`);
      const layout = layoutSignatures(ids, STAGE_WIDTH, STAGE_HEIGHT, WISH_EXCLUSIONS, LED_LAYOUT);
      assert.ok(layout.boxes.length > 0, `placed none for n=${n}`);
      for (const box of layout.boxes) {
        assert.equal(box.rotate, 0);
        const aabb = boxAabb(box);
        for (const zone of WISH_EXCLUSIONS) {
          assert.equal(rectsOverlap(aabb, zone, 0), false, `${box.id} covers the star/podium`);
        }
        assert.ok(aabb.left >= 0 && aabb.left + aabb.width <= STAGE_WIDTH);
        assert.ok(aabb.top >= 0 && aabb.top + aabb.height <= STAGE_HEIGHT);
      }
    }
  });

  it("keeps a wish on the same side and shrinks long titles", () => {
    assert.equal(pillSide("abc"), pillSide("abc"));
    assert.equal(pillTitleSize("Sức Khỏe"), 26);
    assert.ok(pillTitleSize("Chúc cả nhà một năm mới thật nhiều niềm vui") < 26);
    assert.ok(pillTitleSize("x".repeat(200)) >= 12);
  });

  it("reveals pills nearest the star first", () => {
    assert.equal(revealDelay(0), REVEAL_BASE_MS);
    assert.ok(revealDelay(400) < revealDelay(1400));
    assert.equal(revealDelay(1e6), REVEAL_BASE_MS + REVEAL_SPREAD_MS);
  });
});
