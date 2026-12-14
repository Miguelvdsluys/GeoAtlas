import { describe, expect, it } from 'vitest';
import { loadTestAtlas, loadPhysGeoms } from './fixtures';
import { makeT } from '@/i18n';
import { CULTURE } from '@/data/culture';
import { SKYLINES } from '@/data/skylines';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { seeded } from '@/lib/random';
import type { QuizConfig, Question } from '@/lib/quiz/types';
import { CONTINENTS } from '@/lib/stats';

const atlas = loadTestAtlas();
const physGeoms = loadPhysGeoms();
const cfgOf = (mode: 'culture' | 'skylines', extra: Partial<QuizConfig> = {}): QuizConfig => ({
  mode, variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 0, input: 'choice', ...extra,
});
const run = (cfg: QuizConfig, n: number, lang: 'nl' | 'en' = 'nl') => {
  const ctx: GenContext = { atlas, physGeoms, items: {}, mistakes: [], tx: makeT(lang), rng: seeded(`${cfg.mode}${cfg.variant}${lang}`), cfg, used: new Set(), index: 0 };
  const out: Question[] = [];
  for (let i = 0; i < n; i++) { const q = nextQuestion(ctx); ctx.index++; if (q) out.push(q); }
  return out;
};

describe('culture & skylines data', () => {
  it('only names countries of the atlas, with unique ids', () => {
    for (const e of [...CULTURE, ...SKYLINES]) expect(atlas.byId.has(e.c), e.id).toBe(true);
    for (const e of CULTURE) for (const n of e.not ?? []) expect(atlas.byId.has(n), `${e.id} not ${n}`).toBe(true);
    expect(new Set(CULTURE.map((e) => e.id)).size).toBe(CULTURE.length);
    expect(new Set(SKYLINES.map((e) => e.id)).size).toBe(SKYLINES.length);
  });
  it('never gives the answer away in the clue', () => {
    for (const e of CULTURE) {
      const c = atlas.byId.get(e.c)!;
      for (const [text, name] of [[e.nl, c.name.nl], [e.en, c.name.en]]) expect(text.toLowerCase().includes(name.toLowerCase()), `${e.id}: ${text}`).toBe(false);
    }
  });
  it('has clues and cities on every continent', () => {
    for (const cont of CONTINENTS) {
      expect(CULTURE.filter((e) => atlas.byId.get(e.c)!.continent === cont).length, cont).toBeGreaterThanOrEqual(10);
      expect(SKYLINES.filter((e) => atlas.byId.get(e.c)!.continent === cont).length, cont).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('culture & skylines quizzes', () => {
  it('asks culture questions without repeats and without countries where the clue also fits', () => {
    for (const variant of ['mixed', 'food', 'festivals', 'customs']) for (const lang of ['nl', 'en'] as const) {
      const qs = run(cfgOf('culture', { variant }), 10, lang);
      expect(qs.length).toBe(10);
      expect(new Set(qs.map((q) => q.title)).size).toBe(10);
      for (const q of qs) {
        if (q.kind !== 'choice') throw new Error('choice expected');
        expect(q.options.length).toBe(4);
        const e = CULTURE.find((x) => x.c === q.answer && q.title.includes(lang === 'nl' ? x.nl : x.en))!;
        expect(e, q.title).toBeTruthy();
        for (const o of q.options) if (o.id !== q.answer) expect(e.not ?? []).not.toContain(o.id);
        expect(q.title).not.toContain('{');
      }
    }
  });
  it('shows a city photo and asks for the city or the country', () => {
    for (const variant of ['city', 'country', 'mixed']) {
      const qs = run(cfgOf('skylines', { variant, difficulty: 'expert' }), 8);
      expect(qs.length).toBe(8);
      for (const q of qs) {
        if (q.kind !== 'choice') throw new Error('choice expected');
        expect(q.prompt.type).toBe('image');
        expect(q.options.length).toBe(6);
        expect(new Set(q.options.map((o) => o.label)).size).toBe(q.options.length);
        if (variant === 'city') expect(q.options.every((o) => !o.flag)).toBe(true);
      }
    }
  });
  it('starts with famous clues on beginner level', () => {
    for (const q of run(cfgOf('culture', { difficulty: 'beginner', region: 'europe' }), 10)) {
      const e = CULTURE.find((x) => q.title.includes(x.nl))!;
      expect(e.fame, e.id).toBeLessThanOrEqual(2);
    }
  });
});
