import { describe, expect, it } from 'vitest';
import { attackConfig, attacksLeft, gameDay, nextAttack, nextAttacksAt, standings, takesLand, type ConquestLand } from '@/lib/conquest';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { challengeable } from '@/lib/challenge';
import { resumeKey } from '@/lib/quiz/resume';
import type { Question } from '@/lib/quiz/types';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const DAY = 86_400_000;
const g = { startedAt: 1_000_000 };

describe('conquer the world: rules of the game', () => {
  it('takes a country with more right answers, or as many but faster, and never with fewer than three', () => {
    expect(takesLand({ correct: 2, ms: 1000 }, undefined)).toBe(false);
    expect(takesLand({ correct: 3, ms: 90000 }, undefined)).toBe(true);
    expect(takesLand({ correct: 4, ms: 90000 }, { correct: 3, ms: 5000 })).toBe(true);
    expect(takesLand({ correct: 4, ms: 5000 }, { correct: 4, ms: 5000 })).toBe(false);
    expect(takesLand({ correct: 4, ms: 4999 }, { correct: 4, ms: 5000 })).toBe(true);
    expect(takesLand({ correct: 3, ms: 1000 }, { correct: 4, ms: 5000 })).toBe(false);
  });
  it('gives ten attacks per day, counted from the start of the game', () => {
    const p = { day: 0, used: 10 };
    expect(attacksLeft(g, p, g.startedAt + DAY - 1)).toBe(0);
    expect(nextAttack(g, p, g.startedAt + DAY - 1)).toBeNull();
    expect(attacksLeft(g, p, g.startedAt + DAY)).toBe(10);
    expect(nextAttack(g, p, g.startedAt + DAY)).toEqual({ day: 1, used: 1 });
    expect(gameDay(g, g.startedAt + 6.5 * DAY)).toBe(6);
    expect(nextAttacksAt(g, g.startedAt + 6.5 * DAY)).toBeNull();
    expect(attacksLeft(g, p, g.startedAt + 7 * DAY)).toBe(0);
  });
  it('ranks by countries, then right answers; equal on both shares a place', () => {
    const land = (id: string, owner: string, correct: number): ConquestLand => ({ id, owner, from: '', correct, ms: 1, takes: 1, at: 1 });
    const rows = standings([{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }, { uid: 'c', name: 'C' }], [land('FRA', 'b', 5), land('ESP', 'a', 4), land('ITA', 'c', 5), land('ZZZ', 'a', 5)], (id) => id !== 'ZZZ');
    expect(rows.map((r) => [r.uid, r.lands, r.rank])).toEqual([['b', 1, 1], ['c', 1, 1], ['a', 1, 3]]);
  });
});

describe('conquer the world: questions', () => {
  const quiz = (land: string, used = 1): Question[] => {
    const cfg = attackConfig('game', 'me', { day: 0, used, land });
    const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(cfg.seed!), cfg, used: new Set(), index: 0 };
    return Array.from({ length: cfg.count }, () => nextQuestion(ctx)).filter((q): q is Question => !!q);
  };
  it('asks five different things about every country, without giving the answer away', () => {
    for (const c of atlas.playable) for (const n of [1, 2, 3]) {
      const qs = quiz(c.id, n);
      expect(qs, c.id).toHaveLength(5);
      expect(new Set(qs.map((q) => q.title)).size, c.id).toBe(5);
      for (const q of qs) {
        if (q.kind === 'neighbors') { expect(q.country).toBe(c.id); continue; }
        if (q.kind === 'map-point') continue;
        expect(q.kind, `${c.id} ${q.title}`).toBe('choice');
        if (q.kind !== 'choice') continue;
        expect(q.prompt.type).not.toBe('flag');
        // choosing between countries is only fair for "which flag" and "which of these two"
        if (q.optionStyle === 'country') expect(q.options).toHaveLength(2);
        else expect([4, 6]).toContain(q.options.length);
      }
    }
  });
  it('is the same quiz when it continues, and another one for the next attack', () => {
    const titles = (n: number) => quiz('BRA', n).map((q) => JSON.stringify({ ...q, id: '' }));
    expect(titles(1)).toEqual(titles(1));
    expect(titles(1)).not.toEqual(titles(2));
    const cfg = attackConfig('game', 'me', { day: 0, used: 1, land: 'BRA' });
    expect(resumeKey(cfg)).toBe('conquest:game:me:0:1:BRA');
    expect(challengeable(cfg)).toBe(false);
  });
});
