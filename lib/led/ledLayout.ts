/**
 * Places LED wish pills of different sizes (a long wish gets a bigger pill)
 * on the 3584×896 stage.
 *
 * - Every pill shares one base scale, so type is the same size everywhere.
 * - A pill already on screen keeps its spot while it still fits, so adding,
 *   rotating or removing wishes never reshuffles the wall.
 * - New pills go newest-first, so the latest wish always gets a place; a pill
 *   with no room left is skipped (it comes back on a later rotation).
 */
import { hashId, mulberry32, rectsOverlap, type Box, type Rect } from "../signatures/layout.ts";
import { PILL_HEIGHT, PILL_WIDTH, STAGE_HEIGHT, STAGE_WIDTH, WISH_EXCLUSIONS } from "./stage.ts";

export type LedItem = { id: string; tier: number };
export type Center = { cx: number; cy: number };

export const LED_MARGIN = 24;
export const LED_GAP = 16;

/** Base pill scale by how many wishes are up: big like the PSD when few. */
export function ledBaseScale(count: number) {
  if (count <= 6) return 0.95;
  if (count <= 10) return 0.85;
  if (count <= 14) return 0.78;
  return 0.72;
}

type Options = { width: number; height: number; exclusions: Rect[]; margin: number; gap: number };

const DEFAULTS: Options = {
  width: STAGE_WIDTH,
  height: STAGE_HEIGHT,
  exclusions: WISH_EXCLUSIONS,
  margin: LED_MARGIN,
  gap: LED_GAP,
};

function candidates(id: string, w: number, h: number, o: Options): Center[] {
  const minX = o.margin + w / 2;
  const maxX = o.width - o.margin - w / 2;
  const minY = o.margin + h / 2;
  const maxY = o.height - o.margin - h / 2;
  if (maxX < minX || maxY < minY) return [];
  const rng = mulberry32(hashId(id) ^ 0x51ed27);
  const out: Center[] = [];
  for (let i = 0; i < 48; i += 1) {
    out.push({ cx: minX + rng() * (maxX - minX), cy: minY + rng() * (maxY - minY) });
  }
  // Fallback: a fine grid, so a free gap is found when random tries miss.
  for (let cy = minY; cy <= maxY + 0.5; cy += 24) {
    for (let cx = minX; cx <= maxX + 0.5; cx += 24) {
      out.push({ cx, cy });
    }
  }
  return out;
}

export function layoutLed(
  items: readonly LedItem[],
  prev: ReadonlyMap<string, Center>,
  baseScale: number,
  options: Partial<Options> = {},
): Box[] {
  const o = { ...DEFAULTS, ...options };
  const placed: Box[] = [];
  const rects: Rect[] = [];

  const fits = (r: Rect) =>
    r.left >= o.margin - 0.5 &&
    r.top >= o.margin - 0.5 &&
    r.left + r.width <= o.width - o.margin + 0.5 &&
    r.top + r.height <= o.height - o.margin + 0.5 &&
    !o.exclusions.some((z) => rectsOverlap(r, z, 0)) &&
    !rects.some((other) => rectsOverlap(r, other, o.gap));

  const place = (item: LedItem, at: Center) => {
    const scale = baseScale * item.tier;
    const width = PILL_WIDTH * scale;
    const height = PILL_HEIGHT * scale;
    const rect = { left: at.cx - width / 2, top: at.cy - height / 2, width, height };
    if (!fits(rect)) return false;
    rects.push(rect);
    placed.push({ id: item.id, ...rect, rotate: 0, page: 0, scale });
    return true;
  };

  const kept = items.filter((item) => prev.has(item.id));
  const fresh = items.filter((item) => !prev.has(item.id));
  const homeless: LedItem[] = [];
  for (const item of kept) {
    if (!place(item, prev.get(item.id) as Center)) homeless.push(item);
  }
  // Newest first: items come oldest → newest.
  for (const item of [...fresh].reverse().concat(homeless)) {
    const scale = baseScale * item.tier;
    for (const at of candidates(item.id, PILL_WIDTH * scale, PILL_HEIGHT * scale, o)) {
      if (place(item, at)) break;
    }
  }

  // Keep the caller's order (oldest → newest) for stable rendering.
  const order = new Map(items.map((item, index) => [item.id, index]));
  return placed.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

export function centersOf(boxes: readonly Box[]): Map<string, Center> {
  return new Map(boxes.map((b) => [b.id, { cx: b.left + b.width / 2, cy: b.top + b.height / 2 }]));
}
