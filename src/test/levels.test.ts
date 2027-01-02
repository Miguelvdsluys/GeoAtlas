import { describe, it, expect } from 'vitest';
import { isClassicLevel, LEVEL_MODES, levelsByStep, levelNeeds, levelScore, levelById, levelConfig, levelsFor, levelUnlocked, mergeLevels, modeStars, nextLevelResult, starsFor } from '@/lib/levels';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { socialDaily, socialLevels, unpackLevels } from '@/lib/social';
import { encodeTrail } from '@/lib/ghost';
import { levelPrior, levelQuestions, type GenContext } from '@/lib/quiz/engine';
import { MODE_META } from '@/lib/quiz/types';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import { loadPhysGeoms, loadTestAtlas } from './fixtures';
import { emptyProgress, mergeProgress } from '@/state/progress';
import { DEALT_MODES } from '@/lib/quiz/flagPlan';

const atlas = loadTestAtlas();
const physGeoms = loadPhysGeoms();

describe('quiz levels', () => {
  it('gives every quiz type a long ladder that gets harder step by step', () => {
    expect(LEVEL_MODES).not.toContain('all-countries');
    const order = ['beginner', 'medium', 'advanced', 'expert'];
    for (const m of LEVEL_MODES) {
      const defs = levelsFor(m);
      expect(defs).toHaveLength(m === 'photo-pin' ? 40 : ['landscape', 'skylines', 'culture'].includes(m) ? 20 : 30);
      expect(defs.map((d) => d.n)).toEqual(defs.map((_, i) => i + 1));
      expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
      expect(defs[0]).toMatchObject(m === 'photo-pin' ? { id: 'photo-pin:11', region: 'world', tier: 'beginner', fame: [1, 1] } : { id: `${m}:1`, region: 'world', tier: 'beginner', pool: m === 'flag-match' ? 90 : DEALT_MODES.some((x) => x === m) ? 75 : 20 });
      expect(defs.at(-1)).toMatchObject({ id: `${m}:10`, region: 'world', tier: 'expert', master: true });
      expect(defs.filter((d) => d.tier === 'beginner').length).toBeGreaterThanOrEqual(5);
      const pools: Record<string, number> = {};
      defs.forEach((d, i) => {
        if (i) expect(order.indexOf(d.tier)).toBeGreaterThanOrEqual(order.indexOf(defs[i - 1].tier));
        // the pool of a region never shrinks again
        expect(d.pool ?? Infinity, d.id).toBeGreaterThanOrEqual(pools[d.region] ?? 0);
        pools[d.region] = d.pool ?? Infinity;
        expect(MODE_META[m].variants).toContain(d.variant);
      });
    }
  });

  it('puts the levels of the same part of the world together within a difficulty', () => {
    for (const m of LEVEL_MODES) for (const tier of ['beginner', 'medium', 'advanced', 'expert']) {
      const regions = levelsFor(m).filter((d) => d.tier === tier).map((d) => d.region);
      const blocks = regions.filter((r, i) => r !== regions[i - 1]);
      expect(new Set(blocks).size, `${m} ${tier}: ${regions.join(', ')}`).toBe(blocks.length);
    }
  });

  it('keeps the ten original levels as they were, with their questions dealt in the same order', () => {
    const old = [['world', 20], ['europe', 20], ['world', 40], ['south-america'], ['asia', 25], ['africa', 25], ['world', 90], ['europe'], ['world', 150], ['world']];
    // the photo quiz came later: its photos are picked by how well-known they are, and only its last level is an old id
    expect(levelsFor('photo-pin').filter((d) => isClassicLevel(d.id)).map((d) => d.id)).toEqual(['photo-pin:10']);
    // the flag games have the same ids in the same places, but other countries (see flag-variety.test.ts)
    for (const m of DEALT_MODES) expect(levelsByStep(m).map((d) => d.id.split(':')[1])).toEqual(levelsByStep('flags').map((d) => d.id.split(':')[1]));
    for (const m of LEVEL_MODES.filter((x) => x !== 'photo-pin' && !DEALT_MODES.some((y) => y === x))) {
      const classics = levelsByStep(m).filter((d) => isClassicLevel(d.id));
      expect(classics.map((d) => d.id)).toEqual(old.map((_, i) => `${m}:${i + 1}`));
      classics.forEach((d, i) => { expect([d.region, d.pool]).toEqual([old[i][0], old[i][1]]); expect(d.variant).toBe(MODE_META[m].variants[0]); });
    }
  });

  it('leaves everything open that a player had reached before levels came in between', () => {
    const passed = nextLevelResult(undefined, 0.8);
    const levels = { 'flags:1': passed, 'flags:2': passed, 'flags:3': passed, 'flags:4': nextLevelResult(undefined, 0.3) };
    const open = levelsFor('flags').filter((d) => levelUnlocked(levels, d));
    // up to the furthest level that was passed, the one after it, and the level that was tried but not passed
    const furthest = Math.max(...['flags:1', 'flags:2', 'flags:3'].map((id) => levelById(id)!.n));
    expect(open.map((d) => d.n)).toEqual([...Array.from({ length: furthest + 1 }, (_, i) => i + 1), levelById('flags:4')!.n]);
    // showing the levels in another order than their questions are dealt in never leaves a player with fewer open levels
    for (const m of LEVEL_MODES) levelsByStep(m).forEach((_, k, steps) => {
      const done = Object.fromEntries(steps.slice(0, k + 1).map((d) => [d.id, passed]));
      expect(levelsFor(m).filter((d) => levelUnlocked(done, d)).length, `${m} ${k + 1}`).toBeGreaterThanOrEqual(Math.min(k + 2, steps.length));
    });
  });

  it('fills every level with different questions', () => {
    for (const m of LEVEL_MODES) for (const d of levelsFor(m)) {
      const cfg = levelConfig(d);
      const ctx: GenContext = { atlas, physGeoms, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(cfg.seed!), cfg, used: new Set(), index: 0 };
      ctx.prior = levelPrior(ctx, d);
      ctx.prior.forEach((k) => ctx.used.add(k));
      const qs = levelQuestions(ctx, cfg.count, seeded('o'));
      expect(qs.length, d.id).toBe(cfg.count);
      const keys = qs.map((q) => `${q.kind}|${q.title}|${q.items.join()}|${"prompt" in q ? JSON.stringify(q.prompt) : ""}`);
      expect(new Set(keys).size, d.id).toBe(cfg.count);
    }
  }, 60_000);

  it('shares every level with friends within the 250 entries the database allows', () => {
    const all = LEVEL_MODES.flatMap((m) => levelsFor(m));
    const levels = Object.fromEntries(all.map((d) => [d.id, { best: 0.9, stars: 2, plays: 1, ts: 1, bestMs: 61_000, ghost: encodeTrail([{ ok: true, at: 61_000 }]) }]));
    const doc = socialLevels({ ...emptyProgress(), levels });
    expect(Object.keys(doc.levels).length).toBeLessThanOrEqual(250);
    expect(Object.keys(doc.times!).length).toBeLessThanOrEqual(250);
    const back = unpackLevels(doc);
    for (const d of all) { expect(back.levels[d.id], d.id).toBe(90); expect(back.times![d.id], d.id).toBe(61_000); }
    expect(back.levels.pack).toBeUndefined();
    expect(unpackLevels({ levels: { pack: 'flags:11=999;<x>=5;flags:12=70' } }).levels).toEqual({ 'flags:12': 70 });
  });

  it('awards stars at 60, 80 and 95 percent and unlocks the next level after a pass', () => {
    expect([0.59, 0.6, 0.8, 0.95].map((s) => starsFor(s))).toEqual([0, 1, 2, 3]);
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
    expect(modeStars(merged, 'capitals')).toEqual({ stars: 4, max: 90, done: 2, total: 30 });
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
