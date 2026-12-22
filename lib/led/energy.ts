/**
 * "Charging" frame: at most LED_MAX_VISIBLE wishes are up. Each wish past that
 * sends the oldest one flying into the S star, which starts as a faint outline
 * and fills with colour from the bottom up.
 */

/** Wishes on screen at once in the charging frame. */
export const LED_MAX_VISIBLE = 20;

/** The star is full once this many wishes have been sent: the guest count. */
export const LED_TARGET_WISHES = 150;

/** How many wishes must fly into the star to fill it (the rest are on screen). */
export const ENERGY_FULL_WISHES = LED_TARGET_WISHES - LED_MAX_VISIBLE;

/** Wishes that have gone into the star out of `total` received. */
export function absorbedCount(total: number, max = LED_MAX_VISIBLE) {
  return Math.max(0, total - max);
}

/** Star fill, 0 (outline only) to 1 (full colour). */
export function energyLevel(absorbed: number, full = ENERGY_FULL_WISHES) {
  if (full <= 0) return 1;
  return Math.min(1, Math.max(0, absorbed / full));
}

/** Waiting wishes come up in steps this far apart, so each can be seen. */
export const RELEASE_MS = 900;
const RELEASE_STEP_MAX = 3;

/** How many waiting wishes to bring up in one step: more when many wait. */
export function releaseStep(backlog: number) {
  if (backlog <= 0) return 0;
  return Math.min(RELEASE_STEP_MAX, Math.ceil(backlog / 8));
}

/** Oldest wish → star, and how long its successor waits to pop up there. */
export const ABSORB_MS = 1150;
export const POP_AFTER_ABSORB_MS = 600;
export const POP_STAGGER_MS = 90;

/** Once full, the star holds this long, then unleashes the wishes by itself. */
export const FULL_HOLD_MS = 700;

/** "Unleash": star charges, flares, then every wish bursts out. */
export const CHARGE_MS = 1300;
export const BURST_OUT_MS = 1200;
export const BURST_SPREAD_MS = 900;
