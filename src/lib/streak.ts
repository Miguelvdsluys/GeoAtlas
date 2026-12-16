import { addDays, daysBetween } from './random';

/**
 * Day streak with streak freezes. Every 7 streak days earn one freeze (at most MAX_FREEZES in stock).
 * A freeze is used up automatically for each missed day, so the streak survives a short break.
 */
export interface Streak { current: number; best: number; lastDay: string | null; freezes?: number; frozen?: string[] }

export const MAX_FREEZES = 2;
export const FREEZE_EVERY = 7;

/** Days missed since the last active day (0 when today or yesterday was active). */
export function missedDays(st: Streak, today: string): number {
  if (!st.lastDay) return 0;
  return Math.max(0, daysBetween(st.lastDay, today) - 1);
}

/** Registers activity on `today`, using freezes for missed days when there are enough. */
export function touchStreak(st: Streak, today: string): Streak {
  if (st.lastDay === today) return st;
  if (st.lastDay && st.lastDay > today) return st; // clock went back: leave the streak alone
  const missed = missedDays(st, today);
  let freezes = st.freezes ?? 0;
  let frozen = st.frozen ?? [];
  let current: number;
  if (!st.lastDay) current = 1;
  else if (missed === 0) current = st.current + 1;
  else if (missed <= freezes) {
    current = st.current + 1;
    freezes -= missed;
    frozen = [...frozen, ...Array.from({ length: missed }, (_, i) => addDays(st.lastDay!, i + 1))].slice(-30);
  } else current = 1;
  if (current > 1 && current % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
  return { current, best: Math.max(st.best, current), lastDay: today, freezes, frozen };
}

/** Current streak as displayed: kept while the missed days can still be covered by freezes. */
export function liveStreak(st: Streak, today: string): number {
  if (!st.lastDay) return 0;
  return missedDays(st, today) <= (st.freezes ?? 0) ? st.current : 0;
}

/** Days until the next freeze is earned (null when the stock is full). */
export function daysToFreeze(st: Streak, today: string): number | null {
  if ((st.freezes ?? 0) >= MAX_FREEZES) return null;
  const cur = liveStreak(st, today);
  return FREEZE_EVERY - (cur % FREEZE_EVERY);
}
