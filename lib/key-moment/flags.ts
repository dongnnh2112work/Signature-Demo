/**
 * Boolean switches the admin desk flips for the LED wall. Each one is a row
 * in `event_state` (id = flag, active = on/off), so no schema change is needed.
 *
 * - key_moment: wishes fly into the star, flash, then the reward frame.
 * - wish_wall:  false = star shows the guest QR code; true = wishes on the wall.
 */
export const EVENT_FLAGS = ["key_moment", "wish_wall"] as const;

export type EventFlag = (typeof EVENT_FLAGS)[number];

export const DEFAULT_EVENT_FLAG: EventFlag = "key_moment";

export function parseEventFlag(value: unknown): EventFlag | null {
  if (value == null || value === "") {
    return DEFAULT_EVENT_FLAG;
  }
  return (EVENT_FLAGS as readonly unknown[]).includes(value) ? (value as EventFlag) : null;
}
