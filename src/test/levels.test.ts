import { describe, it, expect } from 'vitest';
import { LEVEL_COUNT, LEVEL_MODES, levelNeeds, levelScore, levelById, levelConfig, levelsFor, levelUnlocked, mergeLevels, modeStars, nextLevelResult, starsFor } from '@/lib/levels';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { socialDaily, socialLevels } from '@/lib/social';
import { emptyProgress, mergeProgress } from '@/state/progress';

describe('quiz levels', () => {
  it('gives every quiz type ten levels that get harder', () => {
    expect(LEVEL_MODES).not.toContain('all-countries');
    expect(LEVEL_MODES).not.toContain('hot-cold');
    for (const m of LEVEL_MODES) {
      const defs = levelsFor(m);
      expect(defs).toHaveLength(LEVEL_COUNT);
      expect(defs[0]).toMatchObject({ region: 'world', tier: 'beginner', pool: 20, n: 1 });
      expect(defs.at(-1)).toMatchObject({ region: 'world', tier: 'expert', master: true });
      const order = ['beginner', 'medium', 'advanced', 'expert'];
      defs.forEach((d, i) => i && expect(order.indexOf(d.tier)).toBeGreaterThanOrEqual(order.indexOf(defs[i - 1].tier)));
    }
  });

  it('awards stars at 60, 80 and 95 percent and unlocks the next level after a pass', () => {
    expect([0.59, 0.6, 0.8, 0.95].map(starsFor)).toEqual([0, 1, 2, 3]);
    const [l1, l2] = levelsFor('flags');
    expect(levelUnlocked({}, l1)).toBe(true);
    expect(levelUnlocked({}, l2)).toBe(false);
    expect(levelUnlocked({ 'flags:1': nextLevelResult(undefined, 0.5) }, l2)).toBe(false);
    expect(levelUnlocked({ 'flags:1': nextLevelResult(undefined, 0.7) }, l2)).toBe(true);
  });

  it('keeps the best score and stars of all attempts, also when merging devices', () => {
    let r = nextLevelResult(undefined, 0.9, 1);
    r = nextLevelResult(r, 0.4, 2);
    expect(r).toEqual({ best: 0.9, stars: 2, plays: 2, ts: 2 });
    const merged = mergeLevels({ 'capitals:1': r }, { 'capitals:1': { best: 0.97, stars: 3, plays: 1, ts: 5 }, 'capitals:2': { best: 0.6, stars: 1, plays: 1, ts: 6 } });
    expect(merged['capitals:1']).toEqual({ best: 0.97, stars: 3, plays: 2, ts: 5 });
    expect(modeStars(merged, 'capitals')).toEqual({ stars: 4, max: 30, done: 2 });
    const a = { ...emptyProgress(), levels: { 'capitals:1': r } };
    const b = { ...emptyProgress() } as ReturnType<typeof emptyProgress>;
    delete (b as Partial<typeof b>).levels; // progress saved by an older app version
    expect(mergeProgress(a, b).levels).toEqual({ 'capitals:1': r });
  });

  it('starts a level through the quiz URL and shares only best percentages with friends', () => {
    const def = levelById('capitals:10')!;
    const cfg = levelConfig(def);
    expect(cfg).toMatchObject({ mode: 'capitals', region: 'world', difficulty: 'expert', input: 'type', level: 'capitals:10' });
    const back = configFromParams(new URLSearchParams(quizUrl(cfg).split('?')[1]));
    expect(back?.level).toBe('capitals:10');
    expect(levelById('nope:1')).toBeNull();
    const p = { ...emptyProgress(), levels: { 'flags:1': { best: 0.834, stars: 2, plays: 3, ts: 1 } } };
    expect(socialLevels(p)).toEqual({ levels: { 'flags:1': 83 } });
  });

  it('shares the daily-challenge scores of the last 120 days', () => {
    const r = (score: number) => ({ score, correct: 1, total: 1, xp: 1 });
    const p = { ...emptyProgress(), daily: { '2026-12-07': r(0.9), '2026-12-01': r(0.456), '2026-01-01': r(1) } } as never;
    expect(socialDaily(p, '2026-12-07')).toEqual({ days: { '2026-12-07': 90, '2026-12-01': 46 } });
  });
});

describe('country suggestions', () => {
  it('puts an exact name first, so Enter picks the country you typed', async () => {
    const { suggest } = await import('@/lib/fuzzy');
    const items = [
      { n: 'Congo (DRC)', alt: ['Congo-Kinshasa'] }, { n: 'Equatoriaal-Guinea', alt: [] }, { n: 'Guinee-Bissau', alt: [] },
      { n: 'Guinee', alt: [] }, { n: 'Congo', alt: ['Congo-Brazzaville'] },
    ];
    const spell = (i: { n: string; alt: string[] }) => [i.n, ...i.alt];
    expect(suggest('Congo', items, spell)[0].n).toBe('Congo');
    expect(suggest('Guinee', items, spell)[0].n).toBe('Guinee');
    expect(suggest('Gui', items, spell).map((i) => i.n)).toEqual(['Guinee', 'Guinee-Bissau', 'Equatoriaal-Guinea']);
  });

  it('has no time limit: a level is passed with enough correct answers and the time is only a statistic', () => {
    for (const m of LEVEL_MODES) for (const d of levelsFor(m)) expect(levelConfig(d).gameMode).toBe('normal');
    const d = levelsFor('flags')[0];
    expect(levelNeeds(d)).toEqual([6, 8, 10]);
    expect(starsFor(levelScore(5, 10))).toBe(0);
    expect(starsFor(levelScore(6, 10))).toBe(1);
    let r = nextLevelResult(undefined, 0.7, 1, 90000);
    r = nextLevelResult(r, 0.4, 2, 30000); // failed attempts do not count for the fastest time
    expect(r.ms).toBe(90000);
    r = nextLevelResult(r, 0.9, 3, 60000);
    expect(r).toMatchObject({ best: 0.9, stars: 2, ms: 60000 });
    expect(mergeLevels({ 'flags:1': r }, { 'flags:1': { ...r, ms: 50000 } })['flags:1'].ms).toBe(50000);
  });
});
