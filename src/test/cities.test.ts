import { describe, expect, it } from 'vitest';
import { loadTestAtlas } from './fixtures';
import { makeT } from '@/i18n';
import { CITY_FACTS } from '@/data/cityFacts';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { numberSpec } from '@/lib/quiz/cities';
import { cityNames, isCity } from '@/lib/cityNames';
import { estimateScore, toPos } from '@/lib/estimate';
import { distanceKm, distanceToGeometry } from '@/lib/geo';
import { normalize } from '@/lib/fuzzy';
import { seeded } from '@/lib/random';
import type { QuizConfig, Question } from '@/lib/quiz/types';
import { CONTINENTS } from '@/lib/stats';

const atlas = loadTestAtlas();
const cfgOf = (extra: Partial<QuizConfig> = {}): QuizConfig => ({ mode: 'cities', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 0, input: 'auto', ...extra });
const run = (cfg: QuizConfig, n: number, lang: 'nl' | 'en' = 'nl') => {
  const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT(lang), rng: seeded(`${JSON.stringify(cfg)}${lang}`), cfg, used: new Set(), index: 0 };
  const out: Question[] = [];
  for (let i = 0; i < n; i++) { const q = nextQuestion(ctx); ctx.index++; if (q) out.push(q); }
  return out;
};

describe('city facts', () => {
  it('has unique cities that lie in their country, on every continent', () => {
    expect(new Set(CITY_FACTS.map((c) => c.id)).size).toBe(CITY_FACTS.length);
    for (const c of CITY_FACTS) {
      expect(atlas.byId.get(c.c)?.sovereign, c.id).toBe(true);
      expect(distanceToGeometry([c.lng, c.lat], atlas.shapeById.get(c.c)!.geometry), c.id).toBeLessThan(15);
      const own = atlas.byId.get(c.c)!.capitals.find((x) => [x.en, x.nl].some((n) => normalize(n) === normalize(c.en) || normalize(n) === normalize(c.nl)));
      if (own) expect(distanceKm([own.lng, own.lat], [c.lng, c.lat]), c.id).toBeLessThan(25);
    }
    for (const cont of CONTINENTS) expect(CITY_FACTS.filter((c) => atlas.byId.get(c.c)!.continent === cont).length, cont).toBeGreaterThanOrEqual(8);
  });
  it('never names the city in a fact, and has two different facts per city in both languages', () => {
    for (const c of CITY_FACTS) {
      expect(c.facts.length, c.id).toBeGreaterThanOrEqual(2);
      expect(new Set(c.facts.flatMap((f) => [f.nl, f.en])).size, c.id).toBe(c.facts.length * 2);
      for (const f of c.facts) for (const n of [c.nl, c.en, ...c.alt]) if (normalize(n).length > 3) expect(normalize(f.nl + f.en), `${c.id}: ${n}`).not.toContain(normalize(n));
    }
  });
  it('gives every number a slider that holds the answer, away from the ends, and a fair margin', () => {
    for (const c of CITY_FACTS) for (const n of c.numbers) for (const d of ['beginner', 'expert'] as const) {
      const q = numberSpec(n, d);
      const pos = toPos(q, n.value);
      expect(pos, `${c.id} ${n.en}`).toBeGreaterThan(0.02);
      expect(pos, `${c.id} ${n.en}`).toBeLessThan(0.99);
      expect(estimateScore(q, n.value)).toEqual({ score: 1, correct: true });
      expect(estimateScore(q, q.min).correct, `${c.id} ${n.en}`).toBe(false);
      expect(n.source.length).toBeGreaterThan(2);
    }
  });
});

describe('city quiz', () => {
  it('asks for names by typing and for numbers with the slider, without repeats', () => {
    for (const lang of ['nl', 'en'] as const) for (const difficulty of ['beginner', 'expert'] as const) {
      const qs = run(cfgOf({ difficulty }), 40, lang);
      expect(qs.length).toBe(40);
      const kinds = new Set(qs.map((q) => q.kind));
      expect([...kinds].sort()).toEqual(['estimate', 'type']);
      expect(new Set(qs.map((q) => q.title + (q.kind === 'type' ? JSON.stringify(q.prompt) : ''))).size).toBe(40);
      for (const q of qs) { expect(q.title).not.toMatch(/[{}]|q\.city/); expect(q.story?.text).toBeTruthy(); expect(JSON.parse(JSON.stringify(q)).title).toBe(q.title); }
    }
  });
  it('tells the country with a clue on easy levels and only the continent on hard ones', () => {
    const flags = (difficulty: 'beginner' | 'expert') => run(cfgOf({ difficulty, variant: 'city-guess' }), 20).map((q) => q.kind === 'type' && q.prompt.type === 'clue' && !!q.prompt.flag);
    expect(flags('beginner').filter(Boolean).length).toBeGreaterThan(15);
    expect(flags('expert').some(Boolean)).toBe(false);
  });
  it('shows another fact after the answer than the one in the clue', () => {
    for (const q of run(cfgOf({ variant: 'city-guess' }), 30)) if (q.kind === 'type' && q.prompt.type === 'clue') expect(q.story!.text).not.toBe(q.prompt.text);
  });
  it('accepts every spelling and small typos, but not another city', () => {
    const names = cityNames(atlas, makeT('nl'));
    for (const c of CITY_FACTS) for (const n of [c.nl, c.en, ...c.alt]) expect(isCity(n, [c.nl, c.en, ...c.alt], names), n).toBe(true);
    const ok = (text: string, id: string) => { const c = CITY_FACTS.find((x) => x.id === id)!; return isCity(text, [c.nl, c.en, ...c.alt], names); };
    expect(ok('samarkant', 'uzb-samarkand')).toBe(true);
    expect(ok('kopenhage', 'dnk-copenhagen')).toBe(true);
    expect(ok('Lyon', 'prt-lisbon')).toBe(false);
    expect(ok('Bucharest', 'hun-budapest')).toBe(false);
    expect(ok('Boekarest', 'hun-budapest')).toBe(false);
    expect(new Set(names.map((n) => n.id)).size).toBe(names.length);
  });
});
