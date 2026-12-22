/**
 * Places every wish at once for the "unleashed" frame, however many there are.
 *
 * Wishes start at evenly spread, unaligned points and push each other apart
 * until nothing overlaps. That fills the wall evenly without rows or columns.
 * All wishes share one scale, the largest at which they fit, so type stays the
 * same size across the wall.
 */
import { hashId, mulberry32, rectsOverlap, type Rect } from "../signatures/layout.ts";
import { STAGE_HEIGHT, STAGE_WIDTH, STAR_CENTER } from "./stage.ts";

/** A wish at its natural size (scale 1). */
export type ScatterItem = { id: string; w: number; h: number };
export type ScatterBox = { id: string } & Rect;
export type Scatter = { scale: number; boxes: ScatterBox[] };

/** The star, as three rects that follow its points, so wishes can nest around it. */
export const STAR_ZONES: Rect[] = [
  { left: 1640, top: 0, width: 312, height: STAGE_HEIGHT },
  { left: 1468, top: 140, width: 656, height: 540 },
  { left: 1396, top: 320, width: 800, height: 190 },
];

const MARGIN = 20;
const ITERATIONS = 260;
/** Leftover overlap (px) that the gap between wishes hides. */
const TOLERANCE = 1.5;

const gapFor = (scale: number) => Math.max(5, Math.min(18, 16 * scale));

/** Low-discrepancy points: even cover, no visible grid. */
function halton(index: number, base: number) {
  let f = 1;
  let r = 0;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    f /= base;
    r += f * (i % base);
  }
  return r;
}

type Point = { x: number; y: number };

function seeds(count: number): Point[] {
  const out: Point[] = [];
  for (let i = 1; out.length < count; i += 1) {
    const x = halton(i, 2) * STAGE_WIDTH;
    const y = halton(i, 3) * STAGE_HEIGHT;
    const inStar = STAR_ZONES.some(
      (z) => x > z.left && x < z.left + z.width && y > z.top && y < z.top + z.height,
    );
    if (!inStar) out.push({ x, y });
  }
  return out;
}

function relax(items: readonly ScatterItem[], start: readonly Point[], scale: number): Point[] | null {
  const gap = gapFor(scale);
  const n = items.length;
  const x = start.map((p) => p.x);
  const y = start.map((p) => p.y);
  const w = items.map((i) => i.w * scale + gap);
  const h = items.map((i) => i.h * scale + gap);
  const order = items.map((_, i) => i);
  // Each wish keeps its own distance from the edges, so they do not line up there.
  const inset = items.map((item) => mulberry32(hashId(item.id))() * item.h * scale * 0.7);

  for (let step = 0; step < ITERATIONS; step += 1) {
    let worst = 0;
    // Push a little wider than needed at first: crowded spots spread into empty
    // ones instead of jamming against an edge. Vary the push direction too.
    const extra = 0.3 * Math.max(0, 1 - step / (ITERATIONS * 0.6));
    const sideways = [0.35, 0.7, 0.2, 1][step % 4];
    // Sweep by left edge: only neighbours are compared.
    order.sort((a, b) => x[a] - w[a] / 2 - (x[b] - w[b] / 2));
    for (let p = 0; p < n; p += 1) {
      const i = order[p];
      const right = x[i] + w[i] / 2;
      for (let q = p + 1; q < n; q += 1) {
        const j = order[q];
        if (x[j] - w[j] / 2 > right + extra * w[i] + 60) break;
        const realX = (w[i] + w[j]) / 2 - Math.abs(x[i] - x[j]);
        const realY = (h[i] + h[j]) / 2 - Math.abs(y[i] - y[j]);
        const ox = realX + (extra * (w[i] + w[j])) / 6;
        const oy = realY + (extra * (h[i] + h[j])) / 2;
        if (ox <= 0 || oy <= 0) continue;
        worst = Math.max(worst, Math.min(realX, realY));
        // Pills are wide: weigh sideways moves so they do not just stack up.
        if (ox * sideways < oy) {
          const push = (ox / 2) * (x[i] < x[j] || (x[i] === x[j] && i < j) ? -1 : 1);
          x[i] += push;
          x[j] -= push;
        } else {
          const push = (oy / 2) * (y[i] < y[j] || (y[i] === y[j] && i < j) ? -1 : 1);
          y[i] += push;
          y[j] -= push;
        }
      }
    }
    for (let i = 0; i < n; i += 1) {
      for (const z of STAR_ZONES) {
        const zx = z.left + z.width / 2;
        const zy = z.top + z.height / 2;
        const ox = (w[i] + z.width) / 2 - Math.abs(x[i] - zx);
        const oy = (h[i] + z.height) / 2 - Math.abs(y[i] - zy);
        if (ox <= 0 || oy <= 0) continue;
        worst = Math.max(worst, Math.min(ox, oy));
        if (Math.abs(y[i] - zy) < z.height / 2 || ox < oy) {
          x[i] += x[i] < STAR_CENTER.cx ? -ox : ox;
        } else {
          y[i] += y[i] < zy ? -oy : oy;
        }
      }
      const minX = MARGIN + inset[i] + w[i] / 2;
      const minY = MARGIN + inset[i] * 0.4 + h[i] / 2;
      x[i] = Math.min(STAGE_WIDTH - minX, Math.max(minX, x[i]));
      y[i] = Math.min(STAGE_HEIGHT - minY, Math.max(minY, y[i]));
    }
    if (worst < TOLERANCE && extra === 0) return x.map((cx, i) => ({ x: cx, y: y[i] }));
  }
  return null;
}

function toBoxes(items: readonly ScatterItem[], points: readonly Point[], scale: number): ScatterBox[] {
  return items.map((item, i) => ({
    id: item.id,
    left: points[i].x - (item.w * scale) / 2,
    top: points[i].y - (item.h * scale) / 2,
    width: item.w * scale,
    height: item.h * scale,
  }));
}

/** Fits newcomers into free gaps so nothing already up has to move. */
function fillGaps(items: readonly ScatterItem[], prev: Scatter): Scatter | null {
  const known = new Map(prev.boxes.map((b) => [b.id, b]));
  const boxes = items.flatMap((i) => known.get(i.id) ?? []);
  const gap = gapFor(prev.scale);
  for (const item of items) {
    if (known.has(item.id)) continue;
    const width = item.w * prev.scale;
    const height = item.h * prev.scale;
    let found: ScatterBox | null = null;
    for (let i = 1; i <= 1500 && !found; i += 1) {
      const box = {
        id: item.id,
        left: MARGIN + halton(i, 2) * (STAGE_WIDTH - 2 * MARGIN - width),
        top: MARGIN + halton(i, 3) * (STAGE_HEIGHT - 2 * MARGIN - height),
        width,
        height,
      };
      if (
        !STAR_ZONES.some((z) => rectsOverlap(box, z, 0)) &&
        !boxes.some((b) => rectsOverlap(box, b, gap - TOLERANCE))
      ) {
        found = box;
      }
    }
    if (!found) return null;
    boxes.push(found);
  }
  return { scale: prev.scale, boxes };
}

export function layoutScatter(
  items: readonly ScatterItem[],
  maxScale: number,
  prev?: Scatter | null,
): Scatter {
  if (items.length === 0) return { scale: maxScale, boxes: [] };

  if (prev && prev.boxes.length > 0) {
    const kept = fillGaps(items, prev);
    if (kept) return kept;
  }

  const zoneArea = 312 * STAGE_HEIGHT + 344 * 540 + 144 * 190;
  const free = STAGE_WIDTH * STAGE_HEIGHT - zoneArea;
  const need = items.reduce((sum, i) => sum + i.w * i.h, 0);
  const first = Math.min(maxScale, Math.sqrt((free * 0.4) / need));

  // Start from where wishes already are, so a re-layout only nudges them.
  const known = new Map(prev?.boxes.map((b) => [b.id, b]));
  const points = seeds(items.length);
  let best: { scale: number; points: Point[] } | null = null;
  // One start can jam early on an unlucky spot: try a few, keep the roomiest.
  const tries = known.size > 0 ? 1 : items.length > 200 ? 2 : 5;
  for (let t = 0; t < tries; t += 1) {
    const rng = mulberry32(items.length * 7919 + t);
    const spread = points
      .map((p) => ({ p, k: rng() }))
      .sort((a, b) => a.k - b.k)
      .map(({ p }) => p);
    const start = items.map((item, i) => {
      const at = known.get(item.id);
      return at ? { x: at.left + at.width / 2, y: at.top + at.height / 2 } : spread[i];
    });
    const found = swell(items, start, first, maxScale);
    if (!best || found.scale > best.scale) best = found;
  }
  const { scale, points: at } = best as { scale: number; points: Point[] };
  return { scale, boxes: toBoxes(items, at, scale) };
}

/** Settles wishes at a loose scale, then lets them grow until the wall is full. */
function swell(items: readonly ScatterItem[], start: readonly Point[], first: number, maxScale: number) {
  let scale = first;
  let points = relax(items, start, scale);
  while (!points) {
    scale *= 0.92;
    points = relax(items, start, scale);
  }
  for (const grow of [1.07, 1.03, 1.015]) {
    while (scale < maxScale) {
      const bigger = Math.min(maxScale, scale * grow);
      const next = relax(items, points, bigger);
      if (!next) break;
      points = next;
      scale = bigger;
    }
  }
  return { scale, points };
}
