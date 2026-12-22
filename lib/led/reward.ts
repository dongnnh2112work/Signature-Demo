/**
 * How the wishes turn into the +100 S-REWARD frame. Pick one with
 * /wall?reward=vortex | beams | gold while comparing.
 */
export const REWARD_STYLES = {
  /** Wishes spiral into a black hole, everything goes dark, then it blows. */
  vortex: { flyMs: 3900, dissolve: false },
  /** Wishes shoot in as beams, wave after wave, until the star goes supernova. */
  beams: { flyMs: 3600, dissolve: false },
  /** Wishes crumble into gold dust that whirls and builds the +100 itself. */
  gold: { flyMs: 5200, dissolve: true },
} as const;

export type RewardStyle = keyof typeof REWARD_STYLES;

export const DEFAULT_REWARD: RewardStyle = "vortex";

export function parseRewardStyle(value: string | null | undefined): RewardStyle {
  return value && Object.hasOwn(REWARD_STYLES, value) ? (value as RewardStyle) : DEFAULT_REWARD;
}
