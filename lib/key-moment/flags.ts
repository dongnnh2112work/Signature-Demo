/**
 * Boolean switches the admin desk flips for the LED wall. Each one is a row
 * in `event_state` (id = flag, active = on/off), so no schema change is needed.
 *
 * - wish_wall:  false = star shows the guest QR code; true = wishes charge the star.
 * - wish_burst: true = the star flares and every wish is out on the wall.
 * - wish_backup: true = prepared wishes top the star up to full.
 * - key_moment: wishes gather into the star, flash, then the reward frame.
 *
 * lib/led/show.ts turns these into the four steps the admin sees.
 */
export const EVENT_FLAGS = ["key_moment", "wish_wall", "wish_burst", "wish_backup"] as const;

export type EventFlag = (typeof EVENT_FLAGS)[number];

export const DEFAULT_EVENT_FLAG: EventFlag = "key_moment";

export function parseEventFlag(value: unknown): EventFlag | null {
  if (value == null || value === "") {
    return DEFAULT_EVENT_FLAG;
  }
  return (EVENT_FLAGS as readonly unknown[]).includes(value) ? (value as EventFlag) : null;
}
