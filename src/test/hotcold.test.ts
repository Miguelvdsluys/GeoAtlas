import { describe, it, expect } from 'vitest';
import { clueFor, finished, puzzleXp, MAX_GUESSES, nextTarget, roundPoints } from '@/lib/hotcold';
import type { Country } from '@/data/types';

const c = (id: string, centroid: [number, number], borders: string[] = []) => ({ id, centroid, borders }) as unknown as Country;
const NLD = c('NLD', [5.3, 52.1], ['DEU', 'BEL']);
const DEU = c('DEU', [10.4, 51.1], ['NLD']);
const BRA = c('BRA', [-53, -10]);

describe('hot/cold puzzle', () => {
  it('gives distance, direction and warmth', () => {
    const k = clueFor(NLD, BRA);
    expect(k.hit).toBe(false);
    expect(k.km).toBeGreaterThan(8000);
    expect(k.dir).toBe('SW');
    expect(k.warmth).toBeLessThan(0.75);
  });
  it('marks neighbours as hot and the answer as a hit', () => {
    expect(clueFor(NLD, DEU)).toMatchObject({ neighbour: true, dir: 'E' });
    expect(clueFor(NLD, DEU).warmth).toBeGreaterThanOrEqual(0.95);
    expect(clueFor(NLD, NLD)).toMatchObject({ hit: true, warmth: 1 });
  });
  it('ends after a hit or the last guess, with more XP for fewer guesses', () => {
    expect(finished(['DEU'], NLD)).toBe(false);
    expect(finished(['DEU', 'NLD'], NLD)).toBe(true);
    expect(finished(Array(MAX_GUESSES).fill('X'), NLD)).toBe(true);
    expect(puzzleXp(1)).toBeGreaterThan(puzzleXp(6));
  });
  it('scores quiz rounds by the number of guesses', () => {
    expect(roundPoints(1, true)).toBe(MAX_GUESSES);
    expect(roundPoints(MAX_GUESSES, true)).toBe(1);
    expect(roundPoints(20, true)).toBe(1);
    expect(roundPoints(MAX_GUESSES, false)).toBe(0);
  });
  it('picks a practice country that was not just played', () => {
    const pool = [NLD, DEU, BRA];
    for (let i = 0; i < 20; i++) expect(nextTarget(pool, ['NLD'])).not.toBe(NLD);
    expect(nextTarget([NLD], ['NLD'])).toBe(NLD);
  });
});
