import { describe, it, expect } from 'vitest';
import { touchStreak, liveStreak, daysToFreeze, type Streak } from '@/lib/streak';

const empty: Streak = { current: 0, best: 0, lastDay: null };
function play(days: string[], st: Streak = empty) { return days.reduce((s, d) => touchStreak(s, d), st); }
const week = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];

describe('streak freezes', () => {
  it('earns a freeze every seven days', () => {
    const s = play(week);
    expect(s.current).toBe(7);
    expect(s.freezes).toBe(1);
  });
  it('uses a freeze for one missed day and keeps the streak', () => {
    const s = touchStreak(play(week), '2026-12-09');
    expect(s.current).toBe(8);
    expect(s.freezes).toBe(0);
    expect(s.frozen).toEqual(['2026-12-08']);
  });
  it('resets when more days are missed than there are freezes', () => {
    const s = touchStreak(play(week), '2026-12-10');
    expect(s.current).toBe(1);
    expect(s.freezes).toBe(1);
  });
  it('shows the streak as alive while freezes cover the gap', () => {
    const s = play(week);
    expect(liveStreak(s, '2026-12-09')).toBe(7);
    expect(liveStreak(s, '2026-12-10')).toBe(0);
    expect(liveStreak(play(['2026-12-01']), '2026-12-03')).toBe(0);
  });
  it('caps the stock at two', () => {
    const days = Array.from({ length: 21 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    expect(play(days).freezes).toBe(2);
    expect(daysToFreeze(play(days), '2026-11-21')).toBeNull();
    expect(daysToFreeze(play(week.slice(0, 3)), '2026-12-03')).toBe(4);
  });
});
