/**
 * The LED show as four steps the admin walks through. Each step is a
 * combination of on/off rows in `event_state`, so no schema change is needed.
 */
import type { EventFlag } from "../key-moment/flags.ts";

export const LED_STEPS = ["qr", "energy", "full", "reward"] as const;
export type LedStep = (typeof LED_STEPS)[number];

export type LedFlags = Record<EventFlag, boolean>;

export function stepFromFlags(flags: LedFlags): LedStep {
  if (flags.key_moment) return "reward";
  if (!flags.wish_wall) return "qr";
  return flags.wish_burst ? "full" : "energy";
}

/** Flag writes, in order, that take the LED to `to`. Key Moment always goes last. */
export function flagChanges(flags: LedFlags, to: LedStep): [EventFlag, boolean][] {
  const want: LedFlags =
    to === "reward"
      ? { ...flags, wish_wall: true, key_moment: true }
      : {
          wish_wall: to !== "qr",
          wish_burst: to === "full",
          // Back to the QR is a fresh start: guests fill the star again.
          wish_backup: to !== "qr" && flags.wish_backup,
          key_moment: false,
        };
  return (["wish_wall", "wish_burst", "wish_backup", "key_moment"] as const)
    .filter((flag) => flags[flag] !== want[flag])
    .map((flag) => [flag, want[flag]]);
}

export function nextStep(step: LedStep): LedStep | null {
  return LED_STEPS[LED_STEPS.indexOf(step) + 1] ?? null;
}
