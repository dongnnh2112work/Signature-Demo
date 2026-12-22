/**
 * How a wish's words sit inside its LED pill.
 *
 * The LED has no "read more", so a wish is always shown in full. Type sizes
 * are fixed for the whole wall; a long wish gets a bigger pill (tier) instead
 * of smaller or cut-off text.
 */
import { splitWish } from "../wish.ts";
import { PILL_HEIGHT, PILL_WIDTH } from "./stage.ts";

export type LedWishText =
  /** PSD look: gold title + small white line ("SỨC KHỎE" / "DỒI DÀO"). */
  | { mode: "pair"; title: string; subtitle: string }
  /** A sentence: shown whole, in one style, wrapped over several lines. */
  | { mode: "body"; text: string };

/** Short wishes (≤ this many words and characters) keep the PSD title/sub split. */
export const PAIR_MAX_WORDS = 4;
export const PAIR_MAX_CHARS = 24;

/**
 * Fixed type sizes, as a share of the pill height at tier 1 (CSS uses the
 * same numbers in cqh). Every pill on the wall uses exactly these.
 */
export const TITLE_CQH = 22;
export const SUB_CQH = 11;
export const BODY_CQH = 14;
export const TITLE_LINE = 1.15;
export const SUB_LINE = 1.2;
export const BODY_LINE = 1.22;
/** Gap between title and subtitle, in subtitle ems. */
export const SUB_GAP_EM = 0.25;
/** Title padding-block (0.08em top and bottom) that keeps capitals' marks clear. */
const TITLE_PAD_EM = 0.16;

/**
 * Text box inside the pill, in pill pixels: matches the .led-pill-copy insets,
 * which keep the words on the red body, inside the gold rim and round ends.
 */
export const COPY_WIDTH = PILL_WIDTH * 0.66;
export const COPY_HEIGHT = PILL_HEIGHT * 0.51;

/** Pill size steps; a wish takes the smallest that fits its words. */
export const PILL_TIERS = [1, 1.2, 1.4, 1.65, 1.9, 2.2] as const;

export function ledWishText(message: string): LedWishText {
  const text = message.trim().replace(/\s+/g, " ");
  const explicit = /\n/.test(message.trim()) || /\s[–—/-]\s/.test(text);
  const words = text ? text.split(" ") : [];
  if (explicit || (words.length <= PAIR_MAX_WORDS && text.length <= PAIR_MAX_CHARS)) {
    const { title, subtitle } = splitWish(message);
    return { mode: "pair", title, subtitle };
  }
  return { mode: "body", text: message.trim().replace(/[ \t]+/g, " ") };
}

/** Rough advance width of one character, in ems, for the wall's fonts. */
function charEm(ch: string, upper: boolean) {
  if (ch === " ") return 0.3;
  if (/[.,;:!'"’”()]/.test(ch)) return 0.34;
  if (/[0-9]/.test(ch)) return 0.66;
  const c = upper ? ch.toUpperCase() : ch;
  if (/[MW]/.test(c)) return 1.15;
  if (/[ĐƠƯ]/.test(c) || /[mw]/.test(c)) return 0.95;
  if (/[Iil1j|]/.test(c)) return 0.36;
  if (c !== c.toLowerCase()) return 0.78;
  return 0.62;
}

function widthEm(word: string, upper: boolean) {
  let w = 0;
  for (const ch of word) w += charEm(ch, upper);
  return w;
}

/** Lines a text wraps to at `fontPx` in a box `boxPx` wide (greedy, by word). */
export function countLines(text: string, fontPx: number, boxPx: number, upper: boolean) {
  const maxEm = boxPx / fontPx;
  const space = charEm(" ", upper);
  let lines = 0;
  for (const para of text.split(/\n+/)) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let line = 0;
    lines += 1;
    for (const word of words) {
      const w = widthEm(word, upper);
      if (line === 0) {
        line = w;
      } else if (line + space + w <= maxEm) {
        line += space + w;
      } else {
        lines += 1;
        line = w;
      }
      // A single word wider than the box breaks across lines.
      while (line > maxEm) {
        lines += 1;
        line -= maxEm;
      }
    }
  }
  return Math.max(1, lines);
}

/** Height the words need inside a pill scaled by `tier`, in pill pixels. */
export function textHeight(content: LedWishText, tier: number) {
  const px = (cqh: number) => (cqh / 100) * PILL_HEIGHT / tier;
  if (content.mode === "body") {
    const f = px(BODY_CQH);
    return countLines(content.text, f, COPY_WIDTH, false) * f * BODY_LINE;
  }
  const t = px(TITLE_CQH);
  const s = px(SUB_CQH);
  let h = countLines(content.title || "…", t, COPY_WIDTH, true) * t * TITLE_LINE + t * TITLE_PAD_EM;
  if (content.subtitle) {
    h += s * SUB_GAP_EM + countLines(content.subtitle, s, COPY_WIDTH, true) * s * SUB_LINE;
  }
  return h;
}

/** Smallest pill tier whose text box holds the whole wish. */
export function wishTier(content: LedWishText): number {
  for (const tier of PILL_TIERS) {
    if (textHeight(content, tier) <= COPY_HEIGHT * 0.94) {
      return tier;
    }
  }
  return PILL_TIERS[PILL_TIERS.length - 1];
}

/** The next tier up (used when the rendered text still overflows). */
export function nextTier(tier: number): number {
  return PILL_TIERS.find((t) => t > tier + 1e-6) ?? tier;
}

/**
 * Compact chip for the unleashed frame when there are too many wishes for the
 * full pill art: same red and gold, but the words fill most of it, so they
 * stay readable. Sizes are in units where body text is CHIP_FONT high.
 */
export const CHIP_FONT = 20;
export const CHIP_TITLE_FONT = 25;
export const CHIP_SUB_FONT = 15;
export const CHIP_PAD_X = 22;
export const CHIP_PAD_Y = 11;
/** Width : height a chip aims for. */
const CHIP_ASPECT = 3.3;

/** Narrowest box that wraps `text` to at most `lines` lines. */
function widthForLines(text: string, font: number, lines: number, upper: boolean) {
  let width = font * 4;
  while (countLines(text, font, width, upper) > lines) width += font * 0.5;
  return width;
}

export function chipSize(content: LedWishText): { w: number; h: number } {
  let best = { w: 0, h: 0 };
  let bestOff = Infinity;
  for (let lines = 1; lines <= 4; lines += 1) {
    let textW: number;
    let textH: number;
    if (content.mode === "body") {
      textW = widthForLines(content.text, CHIP_FONT, lines, false);
      textH = lines * CHIP_FONT * BODY_LINE;
    } else {
      textW = widthForLines(content.title || "…", CHIP_TITLE_FONT, lines, true);
      textH = lines * CHIP_TITLE_FONT * TITLE_LINE + CHIP_TITLE_FONT * TITLE_PAD_EM;
      if (content.subtitle) {
        textW = Math.max(textW, widthForLines(content.subtitle, CHIP_SUB_FONT, lines, true));
        textH +=
          countLines(content.subtitle, CHIP_SUB_FONT, textW, true) * CHIP_SUB_FONT * SUB_LINE +
          CHIP_SUB_FONT * SUB_GAP_EM;
      }
    }
    const size = { w: textW * 1.12 + 2 * CHIP_PAD_X, h: textH + 2 * CHIP_PAD_Y };
    const off = Math.abs(Math.log(size.w / size.h / CHIP_ASPECT));
    if (off < bestOff) {
      best = size;
      bestOff = off;
    }
  }
  return best;
}
