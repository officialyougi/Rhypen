// The glide path: how much of a goal should sit in stocks, given time left.
// Anchors are (months left -> stock share). Between anchors we interpolate,
// so money moves to safety a little at a time instead of in big jumps.

export type Profile = 'careful' | 'balanced' | 'bold';

type Anchor = [months: number, share: number];

export const GLIDE: Record<Profile, Anchor[]> = {
  careful:  [[0, 0], [1, 0],    [3, 0.10], [6, 0.30], [12, 0.50]],
  balanced: [[0, 0], [0.5, 0],  [1, 0.10], [3, 0.25], [6, 0.50], [12, 0.70]],
  bold:     [[0, 0], [0.5, 0],  [1, 0.15], [3, 0.35], [6, 0.60], [12, 0.80]],
};

// Hard ceiling regardless of profile. Big tech can fall 30-50% in a bad year.
export const MAX_STOCK_SHARE = 0.8;

export const DAY_MS = 86_400_000;
export const MONTH_MS = 30.4375 * DAY_MS;

export function monthsLeft(now: number, due: number): number {
  return Math.max(0, (due - now) / MONTH_MS);
}

/** Target share of the goal's value that should be in stocks (0..1). */
export function targetStockShare(profile: Profile, months: number): number {
  const a = GLIDE[profile];
  if (months <= a[0][0]) return a[0][1];
  const last = a[a.length - 1];
  if (months >= last[0]) return Math.min(last[1], MAX_STOCK_SHARE);
  for (let i = 1; i < a.length; i++) {
    const [m1, s1] = a[i];
    const [m0, s0] = a[i - 1];
    if (months <= m1) {
      const t = (months - m0) / (m1 - m0);
      return Math.min(s0 + t * (s1 - s0), MAX_STOCK_SHARE);
    }
  }
  return 0;
}

/** Ripeness stage used by the app's colour system. */
export type Stage = 'seed' | 'growing' | 'turning' | 'ripening' | 'ready';

export function stageFor(months: number): Stage {
  if (months <= 0) return 'ready';
  if (months < 3) return 'ripening';
  if (months < 6) return 'turning';
  if (months < 12) return 'growing';
  return 'seed';
}
