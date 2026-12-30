import { describe, expect, it } from 'vitest';
import { estimateOff, estimateScore, fmtEstimate, fromPos, nudge, parseEstimate, toPos, type EstimateSpec } from '@/lib/estimate';
import { makeT } from '@/i18n';
import { ESTIMATE_RECORDS, ESTIMATE_YEARS } from '@/data/estimates';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { estimateCounters } from '@/lib/quiz/estimateCounters';
import { MODE_META, type EstimateQ, type QuizConfig, type RegionId } from '@/lib/quiz/types';
import { estimatePoints, isEstimate, partyGame } from '@/lib/party';
import { seeded } from '@/lib/random';
import type { Difficulty } from '@/lib/xp';
import { loadTestAtlas } from './fixtures';

const people: EstimateSpec = { answer: 123_366_734, min: 10_000_000, max: 1_000_000_000, scale: 'log', margin: 0.4, format: 'people' };
const year: EstimateSpec = { answer: -753, min: -1000, max: 2000, scale: 'linear', margin: 100, format: 'year' };
const nl = makeT('nl'), en = makeT('en');

describe('estimate slider', () => {
  it('covers the whole range with round numbers and never goes back', () => {
    for (const q of [people, year, { ...people, min: 1, max: 40, answer: 2.2, step: 0.1, format: 'density' as const }]) {
      let last = -Infinity;
      for (let i = 0; i <= 1000; i++) { const v = fromPos(q, i / 1000); expect(v).toBeGreaterThanOrEqual(last); last = v; }
      expect([fromPos(q, 0), fromPos(q, 1)]).toEqual([q.min, q.max]);
    }
    expect(fromPos(people, 0.5)).toBe(100_000_000);
    expect(toPos(people, 5)).toBe(0);
  });

  it('steps up and down to other round numbers, also over a power of ten', () => {
    expect(nudge(people, 100_000_000, 1)).toBe(105_000_000);
    expect(nudge(people, 100_000_000, -1)).toBe(99_000_000);
    expect(nudge(people, 17_345_678, 1)).toBe(17_500_000);
    expect(nudge(year, -753, 1)).toBe(-752);
    expect(nudge(people, people.max, 1)).toBe(people.max);
  });

  it('gives full marks close by, half at the margin and nothing far off', () => {
    expect(estimateScore(people, 125_000_000)).toEqual({ score: 1, correct: true });
    expect(estimateScore(people, people.answer * 1.4)).toEqual({ score: 0.5, correct: true });
    expect(estimateScore(people, people.answer / 1.4)).toEqual({ score: 0.5, correct: true });
    expect(estimateScore(people, people.answer * 1.42)).toEqual({ score: 0.48, correct: false });
    expect(estimateScore(people, people.answer * 3)).toEqual({ score: 0, correct: false });
    expect(estimateScore(year, -653)).toEqual({ score: 0.5, correct: true });
    expect(estimateScore(year, 100)).toEqual({ score: 0, correct: false });
    expect(estimateScore(people, 0)).toEqual({ score: 0, correct: false });
  });

  it('reads numbers the way people type them', () => {
    const cases: [string, number | null][] = [['17.500.000', 17.5e6], ['17,500,000', 17.5e6], ['17 500 000', 17.5e6], ['17,5 miljoen', 17.5e6], ['17.5 million', 17.5e6], ['1,4 mld', 1.4e9],
      ['1.400', 1400], ['2,5', 2.5], ['300k', 300_000], ['12 mln.', 12e6], ['', null], ['veel', null]];
    for (const [s, v] of cases) expect(parseEstimate(s, 'people'), s).toBe(v);
    expect(parseEstimate('753 v.Chr.', 'year')).toBe(-753);
    expect(parseEstimate('-753', 'year')).toBe(-753);
    expect(parseEstimate('1889', 'year')).toBe(1889);
    expect(parseEstimate('330 m', 'm')).toBe(330);
  });

  it('writes numbers and differences in both languages', () => {
    expect(fmtEstimate(nl, people, 17_500_000, true)).toBe('17,5 miljoen inwoners');
    expect(fmtEstimate(en, people, 17_500_000, true)).toBe('17.5 million people');
    expect(fmtEstimate(nl, year, -753)).toBe('753 v.Chr.');
    expect(fmtEstimate(nl, year, 1889, true)).toBe('1889');
    expect(estimateOff(nl, year, -753)).toBe('precies goed');
    expect(estimateOff(nl, year, -741)).toBe('12 jaar ernaast');
    expect(estimateOff(nl, people, people.answer * 1.1)).toBe('10% te hoog');
    expect(estimateOff(nl, people, people.answer * 3)).toBe('3 keer zo hoog');
  });
});

describe('Schat het maar questions', () => {
  const atlas = loadTestAtlas();
  const run = (variant: string, difficulty: Difficulty, n: number, tx = nl, region: RegionId = 'world') => {
    const cfg: QuizConfig = { mode: 'estimate', variant, region, difficulty, gameMode: 'normal', count: n, timeLimit: 0, input: 'auto' };
    const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx, rng: seeded(`${variant}${difficulty}${region}`), cfg, used: new Set(), index: 0 };
    return Array.from({ length: n }, () => nextQuestion(ctx)).filter((q): q is EstimateQ => q?.kind === 'estimate');
  };

  it('keeps the answer inside the slider, and always reachable for full marks', () => {
    for (const variant of MODE_META.estimate.variants) for (const d of ['beginner', 'medium', 'advanced', 'expert'] as const) for (const tx of [nl, en]) {
      const qs = run(variant, d, 25, tx);
      expect(qs.length, `${variant}/${d}`).toBe(25);
      for (const q of qs) {
        expect(q.min, q.title).toBeLessThan(q.answer);
        expect(q.max, q.title).toBeGreaterThan(q.answer);
        const best = Math.max(...Array.from({ length: 1001 }, (_, i) => estimateScore(q, fromPos(q, i / 1000)).score));
        expect(best, `${q.title} ${q.answer}`).toBeGreaterThanOrEqual(0.9);
        // blindly leaving it in the middle or at an end is no strategy
        expect(estimateScore(q, q.min).correct && estimateScore(q, q.max).correct).toBe(false);
        expect(`${q.title}${q.explain}`).not.toMatch(/undefined|NaN|\{|q\.est/);
        expect(JSON.parse(JSON.stringify(q))).toEqual(q);
      }
    }
  });

  it('does not reward always leaving the slider in the middle', () => {
    const qs = MODE_META.estimate.variants.flatMap((v) => run(v, 'beginner', 25));
    const lucky = qs.filter((q) => estimateScore(q, fromPos(q, 0.5)).correct).length / qs.length;
    expect(lucky).toBeLessThan(0.45);
  });

  it('has facts with a unique id about a known country', () => {
    const all = [...ESTIMATE_RECORDS, ...ESTIMATE_YEARS];
    expect(all.length).toBeGreaterThanOrEqual(85);
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length);
    for (const f of all) { expect(atlas.byId.get(f.c)?.sovereign, f.id).toBe(true); if (f.format === 'number') expect(f.nlUnit && f.enUnit, f.id).toBeTruthy(); }
  });

  it('gives a party enough different estimates, one per turn in the mixed game', () => {
    const full = partyGame(atlas, nl, 'estimate', 6, 3, 'x').flat(2);
    expect(full).toHaveLength(90);
    expect(full.every(isEstimate)).toBe(true);
    expect(new Set(full.map((q) => (isEstimate(q) ? q.title : ''))).size).toBe(90);
    for (const turn of partyGame(atlas, nl, 'mixed', 3, 2, 'y').flat()) expect(turn.map(isEstimate)).toEqual([false, false, false, false, true]);
    expect(partyGame(atlas, nl, 'flags', 2, 1, 'z').flat(2).some(isEstimate)).toBe(false);
    expect([estimatePoints(1, true, 0), estimatePoints(0.5, true, 30_000), estimatePoints(0.3, false, 0)]).toEqual([150, 50, 30]);
  });

  it('counts badges only for good estimates, and whole rounds only with new questions', () => {
    const cfg: QuizConfig = { mode: 'estimate', variant: 'mixed', region: 'world', difficulty: 'expert', gameMode: 'normal', count: 10, timeLimit: 0, input: 'auto' };
    const list = run('mixed', 'expert', 10).map((q) => ({ q, r: { score: 1, correct: true, given: '', expected: '', ms: 1, hints: 0, points: q.answer } }));
    expect(estimateCounters(cfg, list)).toEqual({ 'est:close': 10, 'est:exact': 10, 'est:flawless': 1, 'est:expert': 1 });
    expect(estimateCounters({ ...cfg, level: 'estimate:1', seed: 'level:estimate:1' }, list)).toEqual({ 'est:close': 10, 'est:exact': 10 });
    expect(estimateCounters({ ...cfg, gameMode: 'practice' }, list)).toEqual({});
    const half = list.map((x) => ({ ...x, r: { ...x.r, score: 0.5, points: x.q.answer * 1.25 } }));
    expect(estimateCounters(cfg, half)).toEqual({ 'est:close': 0, 'est:exact': 0, 'est:flawless': 1, 'est:expert': 0 });
  });
});
