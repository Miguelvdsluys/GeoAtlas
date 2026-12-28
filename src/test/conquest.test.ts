import { describe, expect, it } from 'vitest';
import { attackConfig, attacksLeft, gameDay, minCorrect, nextAttack, nextAttacksAt, standings, takesLand, type ConquestLand } from '@/lib/conquest';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { challengeable } from '@/lib/challenge';
import { resumeKey } from '@/lib/quiz/resume';
import type { Question } from '@/lib/quiz/types';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import { loadPhysGeoms, loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const DAY = 86_400_000;
const g = { startedAt: 1_000_000 };

describe('conquer the world: rules of the game', () => {
  it('takes a country with more right answers, or as many but faster, and never with too few', () => {
    expect(takesLand({ correct: 6, ms: 1000 }, undefined, 7)).toBe(false);
    expect(takesLand({ correct: 7, ms: 90000 }, undefined, 7)).toBe(true);
    expect(takesLand({ correct: 8, ms: 90000 }, { correct: 7, ms: 5000 }, 7)).toBe(true);
    expect(takesLand({ correct: 8, ms: 5000 }, { correct: 8, ms: 5000 }, 7)).toBe(false);
    expect(takesLand({ correct: 8, ms: 4999 }, { correct: 8, ms: 5000 }, 7)).toBe(true);
    expect(takesLand({ correct: 7, ms: 1000 }, { correct: 8, ms: 5000 }, 7)).toBe(false);
  });
  it('asks ten questions and wants seven right, but games that already ran keep five and three', () => {
    const p = { day: 0, used: 1, land: 'BRA' };
    expect([attackConfig({ id: 'g', questions: 10 }, 'me', p).count, minCorrect({ questions: 10 })]).toEqual([10, 7]);
    expect([attackConfig({ id: 'g', questions: 5 }, 'me', p).count, minCorrect({ questions: 5 })]).toEqual([5, 3]);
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
  const quiz = (land: string, used = 1, lang: 'nl' | 'en' = 'nl'): Question[] => {
    const cfg = attackConfig({ id: 'game', questions: 10 }, 'me', { day: 0, used, land });
    const ctx: GenContext = { atlas, physGeoms: loadPhysGeoms(), items: {}, mistakes: [], tx: makeT(lang), rng: seeded(cfg.seed!), cfg, used: new Set(), index: 0 };
    return Array.from({ length: cfg.count }, () => nextQuestion(ctx)).filter((q): q is Question => !!q);
  };
  it('asks ten different things about every country, without giving the answer away', () => {
    for (const c of atlas.playable) for (const n of [1, 2]) {
      const qs = quiz(c.id, n);
      expect(qs, c.id).toHaveLength(10);
      expect(new Set(qs.map((q) => q.title + (q.kind === 'choice' ? q.answer : ''))).size, c.id).toBe(10);
      for (const q of qs) {
        const at = `${c.id} ${q.title}`;
        if (q.kind === 'neighbors') { expect(q.country).toBe(c.id); continue; }
        if (q.kind === 'order') { expect(q.ids).toContain(c.id); continue; }
        if (q.kind === 'map-point') continue;
        expect(q.kind, at).toBe('choice');
        if (q.kind !== 'choice') continue;
        expect(q.prompt.type).not.toBe('flag');
        expect(q.options.filter((o) => o.id === q.answer), at).toHaveLength(1);
        expect(new Set(q.options.map((o) => o.label)).size, at).toBe(q.options.length);
        // two answers only as a last resort
        if (q.optionStyle === 'country') expect(q.options, at).toHaveLength(2);
        else expect([4, 6], at).toContain(q.options.length);
      }
    }
  }, 120000);
  it('never offers a wrong answer that is true as well', () => {
    const land = (id: string) => atlas.byId.get(id)!;
    for (const c of atlas.playable) for (const n of [3, 4]) for (const q of quiz(c.id, n, 'en')) {
      if (q.kind !== 'choice') continue;
      const wrong = q.options.filter((o) => o.id !== q.answer);
      const at = `${c.id} ${q.title}`;
      for (const o of wrong) {
        const f = atlas.featureById.get(o.id);
        if (f) expect(f.countries, `${at} ${o.label}`).not.toContain(c.id);
      }
      if (q.title.startsWith('Which country does not border')) {
        expect(c.borders, at).not.toContain(q.answer);
        for (const o of wrong) expect(c.borders, at).toContain(o.id);
      }
      if (q.title.startsWith('Which city is in')) for (const o of wrong) expect(c.cities.map((x) => x.name), at).not.toContain(o.label);
      if (q.title.includes('about as big as')) for (const o of wrong) expect(Math.abs(Math.log(land(o.id).area! / c.area!)), at).toBeGreaterThan(Math.log(1.5));
    }
  }, 120000);
  it('asks other things from one country to the next, and half of them about that country alone', () => {
    const own = ['river', 'lake', 'range', 'peak', 'desert', 'sea', 'island', 'landmark', 'culture', 'city', 'notcity', 'notneighbor', 'pin', 'phys'];
    const count = (id: string) => quiz(id).filter((q) => q.kind === 'neighbors' || own.some((k) => q.id.startsWith(`land-${k}-`))).length;
    for (const id of ['FRA', 'BRA', 'JPN', 'EGY', 'NLD']) expect(count(id), id).toBeGreaterThanOrEqual(4);
    const kinds = (id: string) => quiz(id).map((q) => q.title.replace(makeT('nl').name(atlas.byId.get(id)!), '')).sort();
    expect(kinds('FRA')).not.toEqual(kinds('BRA'));
  });
  it('is the same quiz when it continues, and another one for the next attack', () => {
    const titles = (n: number) => quiz('BRA', n).map((q) => JSON.stringify({ ...q, id: '' }));
    expect(titles(1)).toEqual(titles(1));
    expect(titles(1)).not.toEqual(titles(2));
    const cfg = attackConfig({ id: 'game', questions: 10 }, 'me', { day: 0, used: 1, land: 'BRA' });
    expect(resumeKey(cfg)).toBe('conquest:game:me:0:1:BRA');
    expect(challengeable(cfg)).toBe(false);
  });
});
