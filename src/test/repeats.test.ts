import { describe, expect, it } from 'vitest';
import { clockQuiz } from '@/lib/clock';
import { dagprikPlaces } from '@/lib/dagprik';
import { sameFlags } from '@/lib/flagGames';
import { levelConfig, levelsFor, LEVEL_MODES } from '@/lib/levels';
import { MATCH_MODES, makeMatchQuestions } from '@/lib/multiplayer';
import { MAX_PARTY, PARTY_MODES, PER_TURN, partyGame } from '@/lib/party';
import { dailyConfig } from '@/lib/quiz/daily';
import { levelPrior, levelQuestions, nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { questionSubjects } from '@/lib/quiz/repeats';
import { MODE_META, type Question, type QuizConfig, type QuizModeId } from '@/lib/quiz/types';
import { addDays, seeded } from '@/lib/random';
import { makeT } from '@/i18n';
import { loadPhysGeoms, loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas(), physGeoms = loadPhysGeoms(), tx = makeT('nl');
const ctxFor = (cfg: QuizConfig, seed = cfg.seed!): GenContext => ({ atlas, physGeoms, items: {}, mistakes: [], tx, rng: seeded(seed), cfg, used: new Set(), index: 0 });
function play(cfg: QuizConfig, seed?: string): Question[] {
  const ctx = ctxFor(cfg, seed), out: Question[] = [];
  for (let i = 0; i < cfg.count; i++) { const q = nextQuestion(ctx); ctx.index++; if (!q) break; out.push(q); }
  return out;
}
const twice = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);
/** Countries (and cities, years, currencies …) that more than one question is about. */
const repeated = (qs: Question[]) => twice(qs.flatMap((q) => questionSubjects(q, atlas)));
const countries = (list: string[]) => list.filter((x) => !x.startsWith('='));

/** Two answers that read or look the same. */
function doubleOptions(q: Question): string[] {
  if (q.kind !== 'choice') return [];
  const flags = q.optionStyle === 'flag' || q.prompt.type === 'flag' ? q.options.filter((o) => o.flag).flatMap((o) => sameFlags(o.id)).filter((id) => q.options.some((o) => o.id === id)) : [];
  return [...twice(q.options.map((o) => o.label.toLowerCase())), ...twice(q.options.map((o) => o.id)), ...flags];
}
// facts of which many countries share the answer: most euro countries started in 2002
const SHARED = ['physical/climate', 'trivia/eu', 'trivia/euro', 'trivia/independence', 'trivia/language', 'trivia/currency'];

describe('a quiz never brings the same country or answer twice', () => {
  for (const [mode, meta] of Object.entries(MODE_META)) {
    if (mode === 'all-countries') continue;
    it(`free play: ${mode}`, () => {
      for (const variant of meta.variants) for (const difficulty of ['beginner', 'medium', 'expert'] as const) for (let s = 0; s < 3; s++) {
        const cfg = { mode: mode as QuizModeId, variant, region: 'world', difficulty, gameMode: 'normal', count: meta.defaultCount || 15, timeLimit: 0, input: 'auto' } as QuizConfig;
        const qs = play(cfg, `${variant}${s}`), name = `${mode}/${variant} ${difficulty} ${s}`;
        expect(qs.flatMap(doubleOptions), name).toEqual([]);
        const again = repeated(qs);
        expect(SHARED.includes(`${mode}/${variant}`) ? countries(again) : again, name).toEqual([]);
      }
    });
  }
  it('levels about the whole world, and nearly all others', () => {
    const left: string[] = [];
    for (const mode of LEVEL_MODES) for (const d of levelsFor(mode)) {
      const ctx = ctxFor(levelConfig(d));
      ctx.prior = levelPrior(ctx, d);
      ctx.prior.forEach((k) => ctx.used.add(k));
      const qs = levelQuestions(ctx, d.count, seeded('o'));
      expect(qs, d.id).toHaveLength(d.count);
      expect(qs.flatMap(doubleOptions), d.id).toEqual([]);
      const again = countries(repeated(qs));
      if (again.length) left.push(`${d.id} ${d.region} ${again.join()}`);
    }
    // a small part of the world does not always have enough countries (or cities) for a whole level
    expect(left.filter((x) => x.includes(' world '))).toEqual([]);
    expect(left.length).toBeLessThan(30);
  }, 60_000);
  it('the daily challenge, also compared with the countries of its five pins', () => {
    for (let i = 0; i < 200; i++) {
      const day = addDays('2027-01-03', i);
      const qs = play(dailyConfig(day)).filter((q) => !(q.kind === 'map-point' && q.dagprik));
      expect(countries(repeated(qs)).concat(dagprikPlaces(day).map((p) => p.c).filter((c) => qs.some((q) => questionSubjects(q, atlas).includes(c)))), day).toEqual([]);
    }
  });
  it('live matches and the party mode, whatever the kind of question', () => {
    for (const mode of MATCH_MODES) for (const n of [15, 106]) for (let s = 0; s < 10; s++) {
      const qs = makeMatchQuestions(atlas.playable, mode, n, `s${s}`);
      expect(twice(qs.map((q) => q.country || String(q.correct))), `${mode} ${n}`).toEqual([]);
      for (const q of qs) expect(twice(q.options.map((o) => o.nl)), q.prompt.nl).toEqual([]);
    }
  });
  it('the biggest party: every kind has enough questions for six players and three turns', () => {
    for (const mode of PARTY_MODES) for (let s = 0; s < 5; s++) {
      const game = partyGame(atlas, tx, mode, MAX_PARTY, 3, `s${s}`);
      expect(game.flat().map((qs) => qs.length), mode).toEqual(Array(MAX_PARTY * 3).fill(PER_TURN));
      for (const q of game.flat(2)) if (q.kind === 'landlocked') {
        const right = atlas.byId.get(q.country)!, wrong = q.options.filter((_, i) => i !== q.correct).map((o) => atlas.playable.find((c) => c.name.nl === o.nl)!);
        expect(wrong.every((c) => c.landlocked !== right.landlocked)).toBe(true);
        expect(q.prompt.nl.includes('wél')).toBe(!right.landlocked);
      }
      if (mode !== 'mixed' && mode !== 'estimate') expect(twice(game.flat(2).map((q) => ('country' in q ? q.country : q.id))), mode).toEqual([]);
    }
  });
  it('the world clock quiz', () => {
    for (let s = 0; s < 20; s++) expect(twice(clockQuiz(atlas, seeded(`c${s}`)).flatMap((q) => (q.kind === 'latest' ? q.places.map((p) => p.c.id) : [q.place.c.id])))).toEqual([]);
  });
});

describe('a region with fewer countries than questions', () => {
  it('ends the quiz instead of starting over', () => {
    const base = { variant: 'default', region: 'south-america', difficulty: 'expert', gameMode: 'normal', count: 20, timeLimit: 0, input: 'auto' } as const;
    const n = atlas.playable.filter((c) => c.continent === 'south-america').length;
    for (const mode of ['flags', 'find-country', 'name-country', 'hot-cold', 'mystery'] as const) {
      const qs = play({ ...base, mode }, 'x');
      expect(qs, mode).toHaveLength(n);
      expect(repeated(qs), mode).toEqual([]);
    }
  });
  it('keeps going in an endless game and with countries you picked yourself', () => {
    const base = { mode: 'flags', variant: 'default', region: 'south-america', difficulty: 'expert', count: 30, timeLimit: 0, input: 'auto' } as const;
    expect(play({ ...base, gameMode: 'marathon' }, 'x')).toHaveLength(30);
    expect(play({ ...base, gameMode: 'normal', region: 'world', focusIds: ['NLD', 'BEL'] }, 'x')).toHaveLength(30);
  });
});

it('varies the wrong answers too: a beginner quiz about Europe shows more than the same few countries', () => {
  const cfg = { mode: 'name-country', variant: 'default', region: 'europe', difficulty: 'beginner', gameMode: 'normal', count: 10, timeLimit: 0, input: 'auto' } as QuizConfig;
  const shown = play(cfg, 'x').flatMap((q) => (q.kind === 'choice' ? q.options.map((o) => o.id) : []));
  expect(new Set(shown).size).toBeGreaterThanOrEqual(18);
  expect(Math.max(...shown.map((id) => shown.filter((x) => x === id).length))).toBeLessThanOrEqual(4);
});
