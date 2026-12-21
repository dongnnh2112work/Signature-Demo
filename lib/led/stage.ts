/**
 * LED stage geometry, in pixels of the designer's PSD (Frame 1–3, 3584×896).
 * The wall renders one fixed-size stage at these coordinates and scales it to
 * fit the screen, so every rect here lines up with the exported art in /public/led.
 */
import type { LayoutOptions, Rect } from "../signatures/layout.ts";

export const STAGE_WIDTH = 3584;
export const STAGE_HEIGHT = 896;

/** star-s.webp: the "S" star shown with the wish wall (Frame 2). */
export const STAR_RECT: Rect = { left: 1417, top: 51, width: 757, height: 732 };
/** star-qr.webp: the blue star that holds the guest QR code (Frame 1). */
export const STAR_QR_RECT: Rect = { left: 1410, top: 74, width: 763, height: 710 };
/** White rounded square inside the QR star. */
export const QR_RECT: Rect = { left: 1681, top: 335, width: 221, height: 221 };
/** light-kv.webp: the gold light streaks laid over the ribbons. */
export const LIGHT_RECT: Rect = { left: 0, top: 213, width: 3584, height: 652 };

/** Where wishes fly to at Key Moment: the centre of the S star. */
export const STAR_CENTER = {
  cx: STAR_RECT.left + STAR_RECT.width / 2,
  cy: STAR_RECT.top + STAR_RECT.height / 2,
};

/** Wish pill (pill-left/right.webp) at its design size. */
export const PILL_WIDTH = 490;
export const PILL_HEIGHT = 181;

/** Areas wishes must not cover: the star (whole column) and the podium. */
export const WISH_EXCLUSIONS: Rect[] = [
  { left: 1400, top: 0, width: 790, height: STAGE_HEIGHT },
  { left: 1107, top: 740, width: 1420, height: 156 },
];

export const LED_LAYOUT: Partial<LayoutOptions> = {
  cardWidth: PILL_WIDTH,
  cardHeight: PILL_HEIGHT,
  header: 24,
  margin: 24,
  rotateFactor: 0,
  minScale: 0.4,
};

/** Scale and offset that fit the stage inside a viewport, letterboxed and centred. */
export function fitStage(viewW: number, viewH: number) {
  if (viewW <= 0 || viewH <= 0) {
    return { scale: 0, x: 0, y: 0 };
  }
  const scale = Math.min(viewW / STAGE_WIDTH, viewH / STAGE_HEIGHT);
  return {
    scale,
    x: (viewW - STAGE_WIDTH * scale) / 2,
    y: (viewH - STAGE_HEIGHT * scale) / 2,
  };
}

/** Which pill art a wish gets: flower on the left or the right, fixed per id. */
export function pillSide(id: string): "left" | "right" {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return h % 2 === 0 ? "left" : "right";
}

/**
 * Title size as a share of the pill height. Short wishes match the PSD
 * ("SỨC KHỎE" ≈ 26%); longer titles shrink so they stay on one line.
 */
export function pillTitleSize(title: string) {
  // One line on the red body: ~74cqw ≈ 200cqh wide, Montserrat ExtraBold caps
  // run ~0.75em per letter, so size ≈ 267 / letters (cqh), capped 12–26.
  const len = Math.max(1, title.trim().length);
  return Math.min(26, Math.max(12, Math.floor(267 / len)));
}

/** A new guest wish pops out of the star, glows, then settles into its slot. */
export const SPOTLIGHT_MS = 3600;
/** At most this many wishes spotlight at once; extra arrivals just fade in. */
export const SPOTLIGHT_MAX = 3;
/** Star swap + burst when the admin switches QR ↔ wishes. */
export const STAGE_BURST_MS = 1100;
/** Wishes burst out of the star after the swap, nearest first. */
export const REVEAL_BASE_MS = 420;
export const REVEAL_SPREAD_MS = 700;
export const REVEAL_MS = REVEAL_BASE_MS + REVEAL_SPREAD_MS + 900;

/** Reveal delay for a pill whose centre is `distance` px from the star. */
export function revealDelay(distance: number) {
  const max = Math.hypot(STAGE_WIDTH / 2, STAGE_HEIGHT / 2);
  return Math.round(REVEAL_BASE_MS + Math.min(1, distance / max) * REVEAL_SPREAD_MS);
}
