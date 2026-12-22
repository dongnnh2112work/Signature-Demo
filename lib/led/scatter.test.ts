import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rectsOverlap } from "../signatures/layout.ts";
import { STAR_ZONES, layoutScatter, type Scatter, type ScatterItem } from "./scatter.ts";
import { STAGE_HEIGHT, STAGE_WIDTH } from "./stage.ts";

const items = (n: number): ScatterItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `w${i}`, w: 160 + ((i * 53) % 190), h: 46 + ((i * 29) % 45) }));

function check({ boxes }: Scatter, n: number) {
  assert.equal(boxes.length, n);
  for (const [i, a] of boxes.entries()) {
    assert.ok(a.left >= 0 && a.top >= 0 && a.left + a.width <= STAGE_WIDTH && a.top + a.height <= STAGE_HEIGHT);
    for (const z of STAR_ZONES) assert.equal(rectsOverlap(a, z, -2), false, `${a.id} covers the star`);
    for (const b of boxes.slice(i + 1)) assert.equal(rectsOverlap(a, b, 0), false, `${a.id} × ${b.id}`);
  }
}

describe("unleashed frame layout", () => {
  it("shows every wish without overlap, whatever the count", () => {
    for (const n of [1, 7, 21, 60, 150, 400]) check(layoutScatter(items(n), 1.6), n);
  });

  it("is not a grid: tops and lefts do not repeat", () => {
    const { boxes } = layoutScatter(items(80), 1.6);
    const same = (key: "left" | "top") => {
      const count = new Map<number, number>();
      for (const b of boxes) count.set(Math.round(b[key]), (count.get(Math.round(b[key])) ?? 0) + 1);
      return Math.max(...count.values());
    };
    assert.ok(same("left") <= 10, `left ${same("left")}`);
    assert.ok(same("top") <= 16, `top ${same("top")}`);
  });

  it("keeps wishes in place when one is removed, and still fits newcomers", () => {
    const first = layoutScatter(items(60), 1.6);
    const fewer = layoutScatter(items(60).slice(1), 1.6, first);
    assert.deepEqual(fewer.boxes, first.boxes.slice(1));
    check(layoutScatter(items(64), 1.6, first), 64);
  });
});
