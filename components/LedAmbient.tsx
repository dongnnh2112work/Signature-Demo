/**
 * Slow background motion for the LED stage, so the idle QR screen and the
 * wish wall never look frozen: swaying spotlight beams, light running along
 * the gold streaks, rising gold dust and blinking stars.
 *
 * Everything animates only transform and opacity (GPU-composited, 60 fps on
 * the 3584×896 stage) and sits under the stars, the QR code and the pills.
 */
import type { CSSProperties } from "react";
import { BEAMS, sparkles, twinkles } from "@/lib/led/ambient";
import { LIGHT_RECT, STAGE_WIDTH } from "@/lib/led/stage";

const SPARKLES = sparkles();
const TWINKLES = twinkles();

/** Beams: behind everything, right over the background art. */
export function LedBeams() {
  return (
    <div className="led-ambient pointer-events-none absolute inset-0" aria-hidden>
      {BEAMS.map((beam, i) => (
        <div
          key={i}
          className="led-beam"
          style={
            {
              left: STAGE_WIDTH / 2 - beam.width / 2,
              width: beam.width,
              ["--beam-a"]: `${beam.angle}deg`,
              ["--beam-o"]: beam.opacity,
              animationDuration: `${beam.duration}s`,
              animationDelay: `${beam.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Light running along the gold streaks of light-kv, from both wings toward the star. */
export function LedStreakSweep({ src }: { src: string }) {
  return (
    <div
      className="led-sweep pointer-events-none absolute"
      aria-hidden
      style={{
        left: LIGHT_RECT.left,
        top: LIGHT_RECT.top,
        width: LIGHT_RECT.width,
        height: LIGHT_RECT.height,
        WebkitMaskImage: `url(${src})`,
        maskImage: `url(${src})`,
      }}
    >
      <div className="led-sweep-band led-sweep-left" />
      <div className="led-sweep-band led-sweep-right" />
    </div>
  );
}

/** Rising gold dust and blinking stars, above the art but under the pills. */
export function LedDust() {
  return (
    <div className="led-ambient pointer-events-none absolute inset-0" aria-hidden>
      {TWINKLES.map((t, i) => (
        <span
          key={`t${i}`}
          className="led-twinkle"
          style={{
            left: t.x - t.size / 2,
            top: t.y - t.size / 2,
            width: t.size,
            height: t.size,
            animationDuration: `${t.duration}s`,
            animationDelay: `${t.delay}s`,
          }}
        />
      ))}
      {SPARKLES.map((s, i) => (
        <span
          key={`s${i}`}
          className="led-sparkle"
          style={
            {
              left: s.x - s.size / 2,
              top: s.y - s.size / 2,
              width: s.size,
              height: s.size,
              ["--rise"]: `${-s.rise}px`,
              ["--dx"]: `${s.dx}px`,
              animationDuration: `${s.duration}s`,
              animationDelay: `${s.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** A glint that crosses a star now and then, clipped to the star's own shape. */
export function LedStarGlint({
  src,
  delay = 0,
  hidden = false,
}: {
  src: string;
  delay?: number;
  hidden?: boolean;
}) {
  return (
    <div
      className="led-glint pointer-events-none absolute inset-0"
      aria-hidden
      style={{
        WebkitMaskImage: `url(${src})`,
        maskImage: `url(${src})`,
        opacity: hidden ? 0.001 : 1,
      }}
    >
      <div className="led-glint-band" style={{ animationDelay: `${delay}s` }} />
    </div>
  );
}
