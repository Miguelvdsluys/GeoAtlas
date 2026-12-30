import { describe, expect, it } from 'vitest';
import { estimateOff, estimateScore, fmtEstimate, fromPos, nudge, parseEstimate, toPos, type EstimateSpec } from '@/lib/estimate';
import { makeT } from '@/i18n';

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
