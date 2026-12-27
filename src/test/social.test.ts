import { describe, expect, it } from 'vitest';
import { emptyProgress } from '@/state/progress';
import {
  friendCode,
  nameKey,
  parseFriendCode,
  rankFriends,
  rankingValue,
  socialStats,
  weekKey,
} from '@/lib/social';
const day = (xp: number) => ({
  xp,
  answers: 10,
  correct: 7,
  ms: 1000,
  quizzes: 1,
  minutes: 1,
});
describe('social statistics and ranks', () => {
  it('uses Monday weeks, including year boundaries, and excludes future activity', () => {
    expect(weekKey('2027-01-03')).toBe('2026-12-28');
    const p = emptyProgress();
    p.xp = 999;
    p.activity = {
      '2026-11-29': day(400),
      '2026-11-30': day(30),
      '2026-12-02': day(70),
      '2026-12-03': day(90),
    };
    const s = socialStats(p, '2026-12-02');
    expect(s.weekXp).toBe(100);
    expect(s.division).toBe(1);
    expect(s.xp).toBe(999);
    expect(s.quizzes).toBe(0);
    expect(s).not.toHaveProperty('items');
    expect(s).not.toHaveProperty('email');
  });
  it('excludes unplayed daily scores and keeps a genuine zero-percent result', () => {
    const p = emptyProgress();
    const s = socialStats(p, '2026-12-02');
    expect(s.dailyScore).toBe(-1);
    p.daily['2026-12-02'] = { score: 0, correct: 0, total: 10, xp: 0, ts: 1 };
    const zero = socialStats(p, '2026-12-02');
    expect(
      rankFriends(
        [
          { uid: 'a', stats: s },
          { uid: 'b', stats: zero },
        ],
        'dailyScore',
        '2026-12-02',
      ).map((x) => x.uid),
    ).toEqual(['b']);
  });
  it('stale weeks, days and streaks do not carry into a new period', () => {
    const p = emptyProgress();
    p.activity['2026-11-30'] = day(55);
    p.streak = { current: 8, best: 8, lastDay: '2026-11-30' };
    const s = socialStats(p, '2026-12-02');
    expect(s.streak).toBe(0);
    expect(rankingValue(s, 'weekXp', '2026-12-07')).toBe(0);
    expect(
      rankingValue({ ...s, dailyScore: 90 }, 'dailyScore', '2026-12-03'),
    ).toBe(-1);
  });
  it('shares tied ranks and breaks display order deterministically', () => {
    const s = socialStats(emptyProgress(), '2026-12-02');
    const result = rankFriends(
      [
        { uid: 'b', stats: { ...s, xp: 100 } },
        { uid: 'a', stats: { ...s, xp: 100 } },
        { uid: 'c', stats: { ...s, xp: 50 } },
      ],
      'xp',
      '2026-12-02',
    );
    expect(result.map((r) => [r.uid, r.rank])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 3],
    ]);
  });
  it('friend codes preserve identity and case while rejecting paths and malformed codes', () => {
    expect(parseFriendCode(` ${friendCode('AbC_123')} `)).toBe('AbC_123');
    expect(() => parseFriendCode('GA-alice/bob')).toThrow('invalid-code');
    expect(() => parseFriendCode('')).toThrow('invalid-code');
  });
});
describe('searching by name', () => {
  it('ignores capitals, accents and extra spaces', () => {
    expect(nameKey('  Zoë   de Vries ')).toBe('zoe de vries');
    expect(nameKey('MIGUEL')).toBe(nameKey('miguel'));
  });
});
