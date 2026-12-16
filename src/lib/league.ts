import type { DayActivity } from '@/state/progress';
import { addDays, dayKey } from './random';

/**
 * Weekly competition with divisions. Every week (Monday to Sunday) has an XP target for your division:
 * reach it and you go up a division the next week; earn less than a third of it and you go down.
 * Everything follows from the XP per day, so it is the same on every device and needs no extra storage.
 */
export const DIVISIONS = [
  { id: 'bronze', target: 300 },
  { id: 'silver', target: 600 },
  { id: 'gold', target: 1000 },
  { id: 'platinum', target: 1500 },
  { id: 'diamond', target: 2500 },
] as const;
export type DivisionId = (typeof DIVISIONS)[number]['id'];
export type WeekResult = 'up' | 'down' | 'stay';

export interface LeagueWeek { week: string; xp: number; division: number; result: WeekResult }
export interface LeagueState {
  division: number; // index into DIVISIONS for the current week
  best: number;
  week: string; // Monday of the current week
  weekXp: number;
  target: number;
  daysLeft: number; // including today
  history: LeagueWeek[]; // finished weeks, newest first (max 12)
}

export function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00`).getDay();
  return addDays(day, -((d + 6) % 7));
}

export function weekXp(activity: Record<string, DayActivity>, monday: string, until?: string): number {
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    if (until && d > until) break;
    sum += activity[d]?.xp ?? 0;
  }
  return sum;
}

export function weekResult(xp: number, division: number): WeekResult {
  const target = DIVISIONS[division].target;
  if (xp >= target && division < DIVISIONS.length - 1) return 'up';
  if (xp < target / 3 && division > 0) return 'down';
  return 'stay';
}

export function leagueState(activity: Record<string, DayActivity>, today = dayKey()): LeagueState {
  const current = mondayOf(today);
  const days = Object.keys(activity).filter((d) => (activity[d]?.xp ?? 0) > 0).sort();
  let division = 0, best = 0;
  const history: LeagueWeek[] = [];
  if (days.length) {
    // at most two years back; weeks before your first XP don't count
    let w = mondayOf(days[0] > addDays(current, -728) ? days[0] : addDays(current, -728));
    for (; w < current; w = addDays(w, 7)) {
      const xp = weekXp(activity, w);
      const result = weekResult(xp, division);
      history.push({ week: w, xp, division, result });
      division += result === 'up' ? 1 : result === 'down' ? -1 : 0;
      best = Math.max(best, division);
    }
  }
  const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  return {
    division, best, week: current, weekXp: weekXp(activity, current, today), target: DIVISIONS[division].target,
    daysLeft: 7 - dow, history: history.reverse().slice(0, 12),
  };
}
