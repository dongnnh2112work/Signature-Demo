/**
 * Background motion for the LED stage (idle QR and wish wall), in PSD pixels.
 * Seeded, so server and client render the same particles.
 */
import { mulberry32 } from "../signatures/layout.ts";
import { STAGE_HEIGHT, STAGE_WIDTH, STAR_CENTER } from "./stage.ts";

export type Sparkle = {
  x: number;
  y: number;
  size: number;
  /** Upward travel, drift sideways, in stage pixels. */
  rise: number;
  dx: number;
  duration: number;
  delay: number;
};

export type Twinkle = { x: number; y: number; size: number; duration: number; delay: number };

export type Beam = { angle: number; width: number; duration: number; delay: number; opacity: number };

/** Gold dust rising from the ribbons and the podium. */
export function sparkles(count = 44, seed = 2027): Sparkle[] {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => {
    // Most dust comes from the ribbons on both wings, some from the podium.
    const podium = rng() < 0.3;
    const x = podium
      ? STAR_CENTER.cx - 640 + rng() * 1280
      : rng() < 0.5
        ? 120 + rng() * 1250
        : STAGE_WIDTH - 120 - rng() * 1250;
    const y = podium ? 760 + rng() * 90 : 520 + rng() * 320;
    return {
      x,
      y,
      size: 5 + rng() * 9,
      rise: 220 + rng() * 380,
      dx: (rng() - 0.5) * 120,
      duration: 6.5 + rng() * 6,
      delay: -rng() * 12,
    };
  });
}

/** Small stars that blink in the open sky around the star. */
export function twinkles(count = 26, seed = 1203): Twinkle[] {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => {
    const side = rng() < 0.5 ? -1 : 1;
    return {
      x: STAR_CENTER.cx + side * (430 + rng() * 1250),
      y: 40 + rng() * (STAGE_HEIGHT * 0.55),
      size: 10 + rng() * 16,
      duration: 2.4 + rng() * 2.6,
      delay: -rng() * 5,
    };
  });
}

/** Soft spotlight beams that sway from the top centre. */
export const BEAMS: Beam[] = [
  { angle: -24, width: 300, duration: 13, delay: -2, opacity: 0.55 },
  { angle: -8, width: 220, duration: 11, delay: -7, opacity: 0.45 },
  { angle: 9, width: 240, duration: 12, delay: -4, opacity: 0.45 },
  { angle: 25, width: 300, duration: 14, delay: -9, opacity: 0.55 },
];
