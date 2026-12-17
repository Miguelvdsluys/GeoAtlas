import { describe, it, expect } from 'vitest';
import { leagueState, mondayOf, weekResult } from '@/lib/league';
import type { DayActivity } from '@/state/progress';

const day = (xp: number): DayActivity => ({ xp, answers: 0, correct: 0, ms: 0, quizzes: 0, minutes: 0 });

describe('weekly league', () => {
  it('finds the Monday of a week', () => {
    expect(mondayOf('2026-12-16')).toBe('2026-12-14');
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
  });
  it('promotes on the target, demotes below a third, never past the ends', () => {
    expect(weekResult(300, 0)).toBe('up');
    expect(weekResult(0, 0)).toBe('stay');
    expect(weekResult(100, 1)).toBe('down');
    expect(weekResult(833, 4)).toBe('down');
    expect(weekResult(834, 4)).toBe('stay');
    expect(weekResult(9999, 4)).toBe('stay');
  });
  it('replays the weeks from the activity', () => {
    const activity = {
      '2026-11-30': day(400), // week 1: up to silver
      '2026-12-07': day(650), // week 2: up to gold
      '2026-12-15': day(120), // current week
    };
    const s = leagueState(activity, '2026-12-16');
    expect(s.division).toBe(2);
    expect(s.best).toBe(2);
    expect(s.weekXp).toBe(120);
    expect(s.target).toBe(1000);
    expect(s.daysLeft).toBe(5);
    expect(s.history.map((h) => h.result)).toEqual(['up', 'up']);
    expect(leagueState({ '2026-11-30': day(400) }, '2026-12-16').division).toBe(0); // an empty week sends you back
  });
});
