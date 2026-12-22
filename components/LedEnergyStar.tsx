import type { CSSProperties } from "react";
import { LedStarGlint } from "@/components/LedAmbient";
import { event } from "@/lib/event";
import type { RewardStyle } from "@/lib/led/reward";
import { STAR_RECT } from "@/lib/led/stage";

/**
 * The S star as an energy gauge: a faint outline that fills with the full
 * colour art from the bottom up, with a glowing wave at the surface.
 */
export function LedEnergyStar({
  on,
  level,
  mode,
}: {
  on: boolean;
  /** 0 = outline only, 1 = the full star. */
  level: number;
  mode: "idle" | "charge" | RewardStyle;
}) {
  const down = `${((1 - level) * 100).toFixed(2)}%`;
  const up = `${((level - 1) * 100).toFixed(2)}%`;
  const mask = {
    WebkitMaskImage: `url(${event.ledStarSrc})`,
    maskImage: `url(${event.ledStarSrc})`,
  } as CSSProperties;
  return (
    <div
      data-km-logo
      data-energy={level.toFixed(2)}
      className={`led-star absolute ${on ? "is-on" : "is-off"}`}
      style={{ left: STAR_RECT.left, top: STAR_RECT.top, width: STAR_RECT.width, height: STAR_RECT.height }}
    >
      <div
        className={`led-energy absolute inset-0${
          mode === "idle" ? "" : ` led-star-${mode}`
        }`}
      >
        {/* eslint-disable @next/next/no-img-element */}
        <img
          src={event.ledStarOutlineSrc}
          alt=""
          className="led-star-outline absolute inset-0 h-full w-full"
          draggable={false}
        />
        {/* The window slides up while the art inside slides down: a clean wipe
            made of two transforms, so it stays on the GPU. */}
        <div className="led-fill absolute inset-0 overflow-hidden" style={{ transform: `translateY(${down})` }}>
          <img
            src={event.ledStarSrc}
            alt=""
            className="led-fill h-full w-full"
            style={{ transform: `translateY(${up})` }}
            draggable={false}
          />
        </div>
        {/* eslint-enable @next/next/no-img-element */}
        <div
          className="led-surface absolute inset-0 overflow-hidden"
          style={{ ...mask, opacity: level > 0 && level < 1 ? 1 : 0 }}
          aria-hidden
        >
          <div className="led-fill absolute inset-0" style={{ transform: `translateY(${down})` }}>
            <div className="led-wave" />
          </div>
        </div>
        <LedStarGlint src={event.ledStarSrc} delay={-2} hidden={mode !== "idle" || level < 1} />
      </div>
    </div>
  );
}
