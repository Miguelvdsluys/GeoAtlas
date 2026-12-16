import { describe, it, expect } from 'vitest';
import { loadTestAtlas } from './fixtures';
import { flagEmoji, widgetData, DAYS_AHEAD } from '@/lib/widget';
import { countryOfDay } from '@/lib/stats';

const atlas = loadTestAtlas();

describe('home screen widget data', () => {
  it('makes flag emoji from country codes', () => {
    expect(flagEmoji('NL')).toBe('🇳🇱');
    expect(flagEmoji('x')).toBe('🌍');
  });
  it('sends a week of countries of the day and when the streak runs out', () => {
    const d = widgetData(atlas, { streak: { current: 5, best: 5, lastDay: '2026-12-16', freezes: 1 }, daily: { '2026-12-16': { score: 1, correct: 10, total: 10, xp: 0, ts: 0 } } }, 'nl', '2026-12-16');
    expect(d.days).toHaveLength(DAYS_AHEAD);
    expect(d.days[0]).toMatchObject({ day: '2026-12-16', name: countryOfDay(atlas, '2026-12-16').name.nl });
    expect(d.streak).toBe(5);
    expect(d.streakUntil).toBe('2026-12-18');
    expect(d.dailyDone).toBe('2026-12-16');
  });
});
