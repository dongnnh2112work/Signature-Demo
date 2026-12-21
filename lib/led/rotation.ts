/**
 * The LED shows a handful of big pills (like the PSD) instead of every wish at
 * once. The newest few always stay up; the remaining slots rotate through the
 * older wishes, a few at a time.
 */

/** Pills on screen at once. ~18 keeps them near the PSD's size (scale ≈ 0.85). */
export const LED_MAX_VISIBLE = 18;
/** Newest wishes that never rotate out, so a guest always finds theirs. */
export const LED_PINNED_NEWEST = 8;
/** How often older wishes rotate, and how many swap each time. */
export const LED_ROTATE_MS = 6000;
export const LED_ROTATE_STEP = 3;

/**
 * Ids to show for rotation `tick`. `ids` is oldest → newest (the wall's order);
 * the result keeps that order.
 */
export function pickVisible(
  ids: readonly string[],
  tick: number,
  max = LED_MAX_VISIBLE,
  pinned = LED_PINNED_NEWEST,
  step = LED_ROTATE_STEP,
): string[] {
  if (ids.length <= max) {
    return [...ids];
  }
  const keepNewest = Math.min(pinned, max);
  const pool = ids.slice(0, ids.length - keepNewest);
  const slots = max - keepNewest;
  const chosen = new Set<number>();
  const start = (((tick * step) % pool.length) + pool.length) % pool.length;
  for (let i = 0; i < Math.min(slots, pool.length); i += 1) {
    chosen.add((start + i) % pool.length);
  }
  const out: string[] = [];
  pool.forEach((id, index) => {
    if (chosen.has(index)) {
      out.push(id);
    }
  });
  return out.concat(ids.slice(ids.length - keepNewest));
}
