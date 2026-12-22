import type { CSSProperties } from "react";
import { RasterSvg } from "@/components/RasterSvg";
import { event } from "@/lib/event";
import { STAR_CENTER, pillSide } from "@/lib/led/stage";
import { CHIP_FONT, ledWishText } from "@/lib/led/wishText";
import type { Rect } from "@/lib/signatures/layout";
import type { SignatureRow } from "@/lib/supabase/types";

function WishWords({ row }: { row: SignatureRow }) {
  if (!row.message) {
    return row.svg ? (
      <RasterSvg svg={row.svg} className="h-full w-full object-contain" />
    ) : (
      <p className="led-pill-title">…</p>
    );
  }
  const text = ledWishText(row.message);
  if (text.mode === "body") {
    return <p className="led-pill-body">{text.text}</p>;
  }
  return (
    <>
      <p className="led-pill-title">{text.title || "…"}</p>
      {text.subtitle ? <p className="led-pill-sub">{text.subtitle}</p> : null}
    </>
  );
}

/**
 * One wish as the red pill from the PSD. Type sizes are the same on every
 * pill; a long wish gets a bigger pill (`tier`) and is always shown in full.
 */
export function LedPill({ row, tier }: { row: SignatureRow; tier: number }) {
  const side = pillSide(row.id);
  return (
    <div className={`led-pill led-pill-${side}`} style={{ ["--pill-k"]: tier } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={side === "left" ? event.ledPillLeftSrc : event.ledPillRightSrc}
        alt=""
        className="led-pill-art"
        draggable={false}
      />
      <div className="led-pill-copy">
        <WishWords row={row} />
      </div>
    </div>
  );
}

/** Compact wish for a crowded wall: the words fill most of the red shape. */
export function LedChip({ row, scale }: { row: SignatureRow; scale: number }) {
  return (
    <div className={`led-chip led-chip-${pillSide(row.id)}`} style={{ fontSize: CHIP_FONT * scale }}>
      <WishWords row={row} />
    </div>
  );
}

export type WishMotion = {
  name: "pop" | "spot" | "out" | "gather" | "absorb" | "vortex" | "shoot" | "crumble";
  delay: number;
  duration?: number;
};

/**
 * A wish at its place on the stage. Motions toward or out of the star turn
 * about the star's centre, which makes the wish spiral instead of slide.
 */
export function WishAt({
  box,
  motion,
  float = true,
  z = 2,
  id,
  children,
}: {
  box: Rect;
  motion?: WishMotion | null;
  float?: boolean;
  z?: number;
  id?: string;
  children: React.ReactNode;
}) {
  const starwards = motion && motion.name !== "pop" && motion.name !== "spot" && motion.name !== "crumble";
  return (
    <article
      data-wish-id={id}
      className="led-wish pointer-events-none"
      style={{
        width: box.width,
        height: box.height,
        transform: `translate3d(${box.left}px, ${box.top}px, 0)`,
        zIndex: z,
      }}
    >
      <div
        className={`h-full w-full${motion ? ` led-m-${motion.name}` : ""}`}
        style={
          motion
            ? {
                animationDelay: `${motion.delay}ms`,
                animationDuration: motion.duration ? `${motion.duration}ms` : undefined,
                transformOrigin: starwards
                  ? `${STAR_CENTER.cx - box.left}px ${STAR_CENTER.cy - box.top}px`
                  : undefined,
              }
            : undefined
        }
      >
        <div
          className={`h-full w-full${float ? " led-float" : ""}`}
          style={float ? { animationDelay: `${-((box.left * 7 + box.top * 13) % 7000)}ms` } : undefined}
        >
          {children}
        </div>
      </div>
    </article>
  );
}
