import { describe, it, expect, beforeEach } from 'vitest';
import { forgetHad } from '@/lib/quiz/repeats';
import { loadTestAtlas, loadPhysGeoms } from './fixtures';
import { makeT } from '@/i18n';
import { levelQuestions, nextQuestion, priorLevelSubjects, quizPool, orderScore, neighborScore, mysteryScore, routeScore, optionCount, regionPool, type GenContext } from '@/lib/quiz/engine';
import { dailyConfig, dailyTheme } from '@/lib/quiz/daily';
import { MODE_META, type QuizConfig, type QuizModeId, type Question } from '@/lib/quiz/types';
import { seeded } from '@/lib/random';
import { review } from '@/lib/srs';
import { useProgress, mergeProgress, emptyProgress, liveStreak, progressSnapshot } from '@/state/progress';
import { newlyUnlocked } from '@/lib/achievements';
import { addDays, dayKey } from '@/lib/random';
import { LEVEL_MODES, levelById, levelConfig, levelsFor } from '@/lib/levels';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { resultGrade } from '@/lib/quiz/grade';

const atlas = loadTestAtlas();
const physGeoms = loadPhysGeoms();
const tx = makeT('nl');

const cfgOf = (mode: QuizModeId, extra: Partial<QuizConfig> = {}): QuizConfig => ({
  mode, variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 90, input: 'choice', ...extra,
});
function ctxFor(cfg: QuizConfig, seed = 'test'): GenContext {
  return { atlas, physGeoms, items: {}, mistakes: [], tx, rng: seeded(seed), cfg, used: new Set(), index: 0 };
}
function generate(cfg: QuizConfig, n: number, seed = 'test'): Question[] {
  const ctx = ctxFor(cfg, seed);
  const out: Question[] = [];
  for (let i = 0; i < n; i++) { const q = nextQuestion(ctx); ctx.index++; if (q) out.push(q); }
  return out;
}

const MODES: QuizModeId[] = ['hot-cold', 'find-country', 'name-country', 'capitals', 'flags', 'silhouettes', 'neighbors', 'pinpoint', 'higher-lower', 'landscape', 'physical', 'border', 'mystery', 'ranking', 'master', 'trivia', 'blitz', 'flag-type', 'flag-match', 'flag-color', 'flag-map', 'flag-minute'];

describe('question generators', () => {
  for (const mode of MODES) {
    it(`${mode}: produces valid questions`, () => {
      const qs = generate(cfgOf(mode), 8, mode);
      expect(qs.length).toBeGreaterThan(0);
      for (const q of qs) {
        expect(q.title.length).toBeGreaterThan(3);
        expect(q.items.length).toBeGreaterThan(0);
        expect(q.title).not.toMatch(/\{\w+\}/); // all placeholders filled
        if (q.kind === 'choice') {
          const ids = q.options.map((o) => o.id);
          expect(new Set(ids).size).toBe(ids.length);
          expect(ids).toContain(q.answer);
          const labels = q.options.map((o) => o.label);
          expect(new Set(labels).size).toBe(labels.length);
        }
        if (q.kind === 'neighbors') expect(q.answer).toEqual(atlas.byId.get(q.country)!.borders);
        if (q.kind === 'border') {
          for (let i = 1; i < q.shortest.length; i++) expect(atlas.byId.get(q.shortest[i - 1])!.borders).toContain(q.shortest[i]);
        }
        if (q.kind === 'order') {
          const vals = q.correct.map((id) => q.values[id]);
          expect(vals).toEqual([...vals].sort((a, b) => b - a));
        }
        if (q.kind === 'mystery') expect(q.clues.length).toBeGreaterThanOrEqual(8);
      }
    });
  }
  it('does not repeat the same country within a quiz', () => {
    const qs = generate(cfgOf('flags', { variant: 'flag-to-country' }), 20, 'norepeat');
    const subjects = qs.map((q) => q.items[0]);
    expect(new Set(subjects).size).toBe(subjects.length);
  });
  it('varies questions between runs', () => {
    const a = generate(cfgOf('capitals', { variant: 'capital-of' }), 10, 'run-a').map((q) => q.items[0]);
    const b = generate(cfgOf('capitals', { variant: 'capital-of' }), 10, 'run-b').map((q) => q.items[0]);
    expect(a).not.toEqual(b);
  });
  it('respects region and difficulty', () => {
    const qs = generate(cfgOf('find-country', { region: 'europe', difficulty: 'beginner' }), 10, 'eu');
    for (const q of qs) expect(atlas.byId.get((q as { target: string }).target)!.continent).toBe('europe');
    const beginner = quizPool(atlas, cfgOf('flags', { region: 'europe', difficulty: 'beginner' }), {});
    const expert = quizPool(atlas, cfgOf('flags', { region: 'europe', difficulty: 'expert' }), {});
    expect(beginner.length).toBeLessThan(expert.length);
    expect(beginner.map((c) => c.id)).toContain('DEU');
    expect(optionCount(cfgOf('flags', { difficulty: 'beginner' }))).toBe(4);
    expect(optionCount(cfgOf('flags', { difficulty: 'advanced' }))).toBe(6);
    expect(optionCount(cfgOf('flags', { difficulty: 'expert' }))).toBe(6);
  });
  it('shows four or six answers in every region, also for countries with few known cities', () => {
    for (const region of ['world', 'europe', 'africa', 'asia', 'north-america', 'south-america', 'oceania'] as const)
      for (const variant of MODE_META.trivia.variants) for (const difficulty of ['medium', 'advanced', 'expert'] as const)
        for (const q of generate(cfgOf('trivia', { region, variant, difficulty }), 40, `${region}${variant}`))
          if (q.kind === 'choice') expect([4, 6], `${region}/${variant}: ${q.title}`).toContain(q.options.length);
  });
  it('expert mode respects explicitly requested typing', () => {
    const qs = generate(cfgOf('name-country', { difficulty: 'expert', input: 'type' }), 3, 'typed');
    expect(qs.every((q) => q.kind === 'type')).toBe(true);
  });
  it('weak region targets practised but weak countries', () => {
    const items: Record<string, ReturnType<typeof review>> = {};
    for (const id of ['FRA', 'DEU', 'ITA', 'ESP', 'POL', 'SWE', 'NOR']) items[`loc:${id}`] = review(undefined, { score: 0, ms: 3000, hints: 0 });
    const pool = regionPool(atlas, { region: 'weak' }, items).map((c) => c.id);
    expect(pool.sort()).toEqual(['DEU', 'ESP', 'FRA', 'ITA', 'NOR', 'POL', 'SWE']);
  });
  it('focus ids limit the pool (practise missed countries)', () => {
    const pool = quizPool(atlas, cfgOf('find-country', { focusIds: ['NLD', 'BEL'] }), {});
    expect(pool.map((c) => c.id).sort()).toEqual(['BEL', 'NLD']);
  });
});

describe('scoring rules', () => {
  it('ranking uses pairwise order', () => {
    expect(orderScore(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(1);
    expect(orderScore(['c', 'b', 'a'], ['a', 'b', 'c'])).toBe(0);
    expect(orderScore(['b', 'a', 'c'], ['a', 'b', 'c'])).toBeCloseTo(2 / 3);
  });
  it('neighbours penalise wrong guesses', () => {
    expect(neighborScore(4, 4, 0)).toBe(1);
    expect(neighborScore(4, 4, 2)).toBe(0.75);
    expect(neighborScore(0, 4, 3)).toBe(0);
  });
  it('mystery rewards using fewer clues', () => {
    expect(mysteryScore(1, 10, true)).toBe(1);
    expect(mysteryScore(5, 10, true)).toBeLessThan(mysteryScore(2, 10, true));
    expect(mysteryScore(3, 10, false)).toBe(0);
  });
  it('border route compares to the shortest route', () => {
    expect(routeScore(4, 4, true)).toBe(1);
    expect(routeScore(6, 4, true)).toBeCloseTo(0.67, 2);
    expect(routeScore(4, 4, false)).toBe(0);
  });
});

describe('daily challenge', () => {
  it('is deterministic per day and differs between days', () => {
    const a = generate(dailyConfig('2026-11-29'), 5, 'daily:2026-11-29').map((q) => q.title);
    const b = generate(dailyConfig('2026-11-29'), 5, 'daily:2026-11-29').map((q) => q.title);
    expect(a).toEqual(b);
    const themes = new Set(Array.from({ length: 30 }, (_, i) => dailyTheme(addDays('2026-11-01', i)).id));
    expect(themes.size).toBeGreaterThan(2);
  });
});

describe('progress store & achievements', () => {
  beforeEach(() => useProgress.getState().reset());
  it('records answers, activity, streak and mistakes', () => {
    const st = useProgress.getState();
    st.recordAnswer('cap:NLD', { score: 0, ms: 3000, hints: 0 });
    st.recordAnswer('cap:BEL', { score: 1, ms: 3000, hints: 0 });
    const s = useProgress.getState();
    expect(s.items['cap:NLD'].w).toBe(1);
    expect(s.mistakes.map((m) => m.key)).toEqual(['cap:NLD']);
    expect(s.activity[dayKey()].answers).toBe(2);
    expect(liveStreak(s.streak)).toBe(1);
    st.recordAnswer('cap:NLD', { score: 1, ms: 3000, hints: 0 });
    expect(useProgress.getState().mistakes).toEqual([]);
  });
  it('tracks records and unlocks achievements based on real results', () => {
    const st = useProgress.getState();
    const base = { mode: 'flags', region: 'world', difficulty: 'medium' as const, gameMode: 'normal', ts: Date.now(), day: dayKey(), questions: 5, correct: 5, score: 1, xp: 50, durationMs: 60000, mistakes: [] };
    expect(newlyUnlocked(progressSnapshot(), atlas)).toEqual([]);
    const r1 = st.finishQuiz({ ...base, id: 'a', points: 800 });
    expect(r1.newRecord).toBe(false); // first result is not a "beaten" record
    const r2 = st.finishQuiz({ ...base, id: 'b', points: 900 });
    expect(r2).toEqual({ newRecord: true, previous: 800 });
    const unlocked = newlyUnlocked(progressSnapshot(), atlas);
    expect(unlocked).toEqual(expect.arrayContaining(['first-quiz', 'perfect-round']));
  });
  it('merges guest progress into an account without losing data', () => {
    const a = { ...emptyProgress(), xp: 100, items: { 'cap:NLD': review(undefined, { score: 1, ms: 1, hints: 0 }) } };
    const b = { ...emptyProgress(), xp: 250, items: { 'flag:BEL': review(undefined, { score: 1, ms: 1, hints: 0 }) }, achievements: { 'first-quiz': 5 } };
    const m = mergeProgress(a, b);
    expect(m.xp).toBe(250);
    expect(Object.keys(m.items).sort()).toEqual(['cap:NLD', 'flag:BEL']);
    expect(m.achievements['first-quiz']).toBe(5);
  });
});

describe('cloud sync payload', () => {
  it('stays below the Firestore document limit for heavy users', async () => {
    const { compactForSync } = await import('@/state/progress');
    const base = emptyProgress();
    for (let i = 0; i < 1600; i++) base.items[`loc:X${i}`] = review(undefined, { score: 1, ms: 1234, hints: 0 });
    base.quizzes = Array.from({ length: 300 }, (_, i) => ({ id: String(i), mode: 'flags', region: 'world', difficulty: 'medium' as const, gameMode: 'normal', ts: i, day: '2026-11-29', questions: 30, correct: 0, score: 0, points: 0, xp: 0, durationMs: 1,
      mistakes: Array.from({ length: 30 }, () => ({ key: 'cap:NLD', prompt: 'Wat is de hoofdstad van Bosnië en Herzegovina? '.repeat(3), given: 'x', expected: 'Sarajevo' })) }));
    const json = compactForSync(base);
    expect(json.length).toBeLessThan(900_000);
    const back = JSON.parse(json);
    expect(Object.keys(back.items).length).toBe(1600);
    expect(back.quizzes[0].mistakes.length).toBe(30);
  });
});

describe('explicit answer input', () => {
  it('preserves choice and typing when starting a quiz via a URL', async () => {
    const { quizUrl, configFromParams } = await import('@/lib/quiz/url');
    for (const input of ['choice', 'type'] as const) {
      const url = quizUrl({ mode: 'capitals', input, difficulty: 'expert' });
      expect(configFromParams(new URLSearchParams(url.split('?')[1]))?.input).toBe(input);
    }
  });
  it('never silently changes the default or multiple-choice input to typing at expert level', async () => {
    const { useTyping } = await import('@/lib/quiz/engine');
    expect(useTyping({ input: 'auto', difficulty: 'expert' } as QuizConfig)).toBe(false);
    expect(useTyping({ input: 'choice', difficulty: 'expert' } as QuizConfig)).toBe(false);
    expect(useTyping({ input: 'type', difficulty: 'beginner' } as QuizConfig)).toBe(true);
  });
});

describe('fun facts quiz', () => {
  const topics = ['independence', 'eu', 'euro', 'currency', 'language', 'tld', 'largest-city'];
  for (const topic of topics) {
    it(`${topic}: one right answer among distinct options`, () => {
      const qs = generate(cfgOf('trivia', { variant: topic, difficulty: 'expert' }), 12, topic);
      expect(qs.length).toBeGreaterThan(5);
      for (const q of qs) {
        expect(q.kind).toBe('choice');
        if (q.kind !== 'choice') continue;
        const labels = q.options.map((o) => o.label.toLowerCase());
        expect(new Set(labels).size).toBe(labels.length);
        expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length);
        expect(q.options.filter((o) => o.id === q.answer)).toHaveLength(1);
        expect(q.explain).toBeTruthy();
        expect(q.title).not.toMatch(/\{|q\.trivia/);
      }
    });
  }
  it('asks the "no coast" question at most once per quiz, with exactly one landlocked country', () => {
    const qs = generate(cfgOf('trivia'), 40, 'land').filter((q) => q.title.includes('zee'));
    expect(qs.length).toBeLessThanOrEqual(1);
    const q = generate(cfgOf('trivia', { variant: 'landlocked' }), 1, 'land1')[0];
    if (q?.kind === 'choice') expect(q.options.filter((o) => atlas.byId.get(o.id)?.landlocked)).toHaveLength(1);
  });
  it('asks about years with plausible, distinct years', () => {
    for (const q of generate(cfgOf('trivia', { variant: 'independence' }), 10, 'years')) {
      if (q.kind !== 'choice') continue;
      for (const o of q.options) expect(Number(o.label)).toBeLessThanOrEqual(new Date().getFullYear());
    }
  });
  it('never shows the flag of the asked country when the internet domain is the question', () => {
    for (const q of generate(cfgOf('trivia', { variant: 'tld' }), 6, 'tld')) expect(q.kind === 'choice' && q.prompt.type).toBe('text');
  });
});

describe('against the clock quiz', () => {
  it('only asks quick one-tap questions', () => {
    const qs = generate(cfgOf('blitz', { gameMode: 'time-attack', input: 'auto' }), 30, 'blitz');
    expect(qs.length).toBe(30);
    for (const q of qs) expect(q.kind).toBe('choice');
  });
});

describe('level difficulty', () => {
  it('starts with only famous countries and widens the pool level by level', () => {
    const sizes = levelsFor('flags').map((d) => quizPool(atlas, levelConfig(d), {}).length);
    expect(sizes[0]).toBeLessThanOrEqual(20);
    expect(sizes.at(-1)).toBeGreaterThan(150);
    const first = new Set(quizPool(atlas, levelConfig(levelsFor('flags')[0]), {}).map((c) => c.id));
    for (const id of ['USA', 'FRA', 'DEU', 'BRA', 'JPN', 'CHN']) expect(first.has(id)).toBe(true);
    for (const id of ['TUV', 'NRU', 'COM', 'BTN', 'PAK', 'TZA']) expect(first.has(id)).toBe(false);
  });

  it('can generate questions for every level of every quiz type', () => {
    for (const m of LEVEL_MODES) {
      for (const d of levelsFor(m)) {
        const qs = generate(levelConfig(d), 3, d.id);
        expect(qs.length, d.id).toBeGreaterThan(0);
      }
    }
  });
});

describe('level question sets', () => {
  const key = (q: Question) => JSON.stringify({ ...q, id: undefined });
  it('gives every attempt of a level the same questions, in a shuffled order', () => {
    for (const mode of ['flags', 'capitals', 'find-country', 'trivia', 'master'] as const) {
      const cfg = levelConfig(levelById(`${mode}:3`)!);
      expect(cfg.seed).toBe(`level:${mode}:3`);
      const run = (order: string) => levelQuestions({ ...ctxFor(cfg, cfg.seed), used: new Set() }, cfg.count, seeded(order)).map(key);
      const a = run('first'), b = run('second');
      expect(a.length).toBe(cfg.count);
      expect([...b].sort()).toEqual([...a].sort());
    }
    const cfg = levelConfig(levelsFor('flags')[2]);
    const a = levelQuestions(ctxFor(cfg, cfg.seed), cfg.count, seeded('x')).map(key);
    const b = levelQuestions(ctxFor(cfg, cfg.seed), cfg.count, seeded('y')).map(key);
    expect(b).not.toEqual(a);
  });
  it('asks about other subjects than the earlier levels of the same quiz', () => {
    for (const mode of ['flags', 'capitals', 'find-country', 'silhouettes', 'trivia', 'pinpoint'] as const) {
      const defs = levelsFor(mode);
      const seen = new Map<string, number>();
      let repeats = 0;
      for (const def of defs.slice(0, 4)) {
        const cfg = levelConfig(def);
        const ctx = { ...ctxFor(cfg, cfg.seed), used: new Set<string>() };
        ctx.prior = priorLevelSubjects(ctx, defs.slice(0, def.n - 1).map(levelConfig));
        ctx.prior.forEach((k) => ctx.used.add(k));
        const before = new Set(ctx.used);
        const qs = levelQuestions(ctx, cfg.count, seeded('o'));
        expect(qs.length).toBe(cfg.count);
        for (const k of forgetHad(ctx.used)) if (!before.has(k)) { if (seen.has(k)) repeats++; seen.set(k, def.n); }
      }
      expect(repeats, mode).toBe(0);
    }
  });
  it('keeps the level seed when a level is started from its URL', () => {
    const cfg = levelConfig(levelsFor('flags')[0]);
    expect(configFromParams(new URL(`http://x${quizUrl(cfg)}`).searchParams)?.seed).toBe('level:flags:1');
  });
});

describe('result headline', () => {
  it('says flawless when every answer was right, also with a score just under 100%', () => {
    expect(resultGrade(1, 10, 10)).toBe('perfect');
    expect(resultGrade(0.96, 10, 10)).toBe('perfect');
  });
  it('says nearly flawless only when something was wrong', () => {
    expect(resultGrade(0.95, 19, 20)).toBe('excellent');
  });
  it('keeps the other headlines and handles an empty quiz', () => {
    expect([resultGrade(0.8, 8, 10), resultGrade(0.5, 5, 10), resultGrade(0.2, 2, 10), resultGrade(0, 0, 0)]).toEqual(['good', 'ok', 'practice', 'practice']);
  });
});
