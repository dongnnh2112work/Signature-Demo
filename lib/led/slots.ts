/**
 * Places for the charging frame (at most 20 wishes). Slots are staggered
 * columns, and each wish sits off-centre in its slot by its own amount, so the
 * wall looks scattered but every wish is guaranteed room. A wish never moves
 * while it is up; a new one takes the slot the oldest just left.
 */
import { hashId, mulberry32, type Box, type Rect } from "../signatures/layout.ts";
import { LED_MAX_VISIBLE } from "./energy.ts";
import { PILL_HEIGHT, PILL_WIDTH, STAGE_WIDTH } from "./stage.ts";

export type SlotItem = { id: string; tier: number };

const MARGIN = 24;
const GAP = 12;
/** Wishes stay left of this on the left wing (mirrored on the right). */
const WING_RIGHT = 1398;
const BOTTOM = 872;
/** The podium starts here, under the columns next to the star. */
const PODIUM_TOP = 738;

/** Up to this many wishes use bigger pills in fewer slots. */
export const FEW_WISHES = 10;
export const FEW_SCALE = 0.9;
export const MANY_SCALE = 0.64;

type Column = { rows: number; bottom: number };

function wing(columns: Column[]): Rect[] {
  const width = (WING_RIGHT - MARGIN) / columns.length;
  return columns.flatMap((column, c) => {
    const height = (column.bottom - MARGIN) / column.rows;
    return Array.from({ length: column.rows }, (_, r) => ({
      left: MARGIN + c * width,
      top: MARGIN + r * height,
      width,
      height,
    }));
  });
}

/** Both wings, in the order slots fill: alternating sides, spread out. */
function bothWings(columns: Column[], step: number): Rect[] {
  const left = wing(columns);
  return left.flatMap((_, i) => {
    const a = left[(i * step + step) % left.length];
    const b = left[(i * step + 2 * step) % left.length];
    return [a, { ...b, left: STAGE_WIDTH - b.left - b.width }];
  });
}

const FEW = bothWings(
  [
    { rows: 3, bottom: BOTTOM },
    { rows: 2, bottom: PODIUM_TOP },
  ],
  2,
);
const MANY = bothWings(
  [
    { rows: 3, bottom: BOTTOM },
    { rows: 4, bottom: BOTTOM },
    { rows: 3, bottom: PODIUM_TOP },
  ],
  3,
);

export type SlotLayout = { slots: ReadonlyMap<string, number>; boxes: Box[]; scale: number };

export const EMPTY_SLOTS: SlotLayout = { slots: new Map(), boxes: [], scale: FEW_SCALE };

export function layoutSlots(items: readonly SlotItem[], prev: SlotLayout = EMPTY_SLOTS): SlotLayout {
  const shown = items.slice(-LED_MAX_VISIBLE);
  const few = shown.length <= FEW_WISHES;
  const rects = few ? FEW : MANY;
  const scale = few ? FEW_SCALE : MANY_SCALE;

  const slots = new Map<string, number>();
  const taken = new Set<number>();
  if (prev.scale === scale) {
    for (const { id } of shown) {
      const slot = prev.slots.get(id);
      if (slot !== undefined) {
        slots.set(id, slot);
        taken.add(slot);
      }
    }
  }
  let next = 0;
  for (const { id } of shown) {
    if (slots.has(id)) continue;
    while (taken.has(next)) next += 1;
    slots.set(id, next);
    taken.add(next);
  }

  const boxes = shown.map(({ id, tier }): Box => {
    const slot = rects[slots.get(id) as number];
    const s = Math.min(
      scale * tier,
      (slot.width - GAP) / PILL_WIDTH,
      (slot.height - GAP) / PILL_HEIGHT,
    );
    const width = PILL_WIDTH * s;
    const height = PILL_HEIGHT * s;
    const rng = mulberry32(hashId(id) ^ 0x2f6e2b1);
    return {
      id,
      left: slot.left + GAP / 2 + rng() * (slot.width - GAP - width),
      top: slot.top + GAP / 2 + rng() * (slot.height - GAP - height),
      width,
      height,
      rotate: 0,
      page: 0,
      scale: s,
    };
  });
  return { slots, boxes, scale };
}
