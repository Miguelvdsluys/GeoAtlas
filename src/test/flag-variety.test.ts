import { beforeEach, describe, expect, it } from 'vitest';
import { challengeQuiz } from '@/lib/challenge';
import { flagRound } from '@/lib/flagDraw';
import { flagFits } from '@/lib/quiz/flagPlan';
import { sameFlags } from '@/lib/flagGames';
import { recentFlags, rememberFlags } from '@/lib/flagRecent';
import { levelConfig, levelsByStep, levelsFor, type LevelMode } from '@/lib/levels';
import { flagLikeness, flagsToAvoid, levelPrior, levelQuestions, nextQuestion, type GenContext } from '@/lib/quiz/engine';
import type { ChoiceQ, Question, QuizConfig, QuizModeId } from '@/lib/quiz/types';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const NEW: LevelMode[] = ['flag-type', 'flag-match', 'flag-color', 'flag-map'];
const ids = (qs: Question[]) => qs.flatMap((q) => q.items.map((k) => k.split(':')[1]));
function level(mode: LevelMode, n: number, lang: 'nl' | 'en' = 'nl'): Question[] {
  const d = levelsByStep(mode)[n - 1], cfg = levelConfig(d);
  const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT(lang), rng: seeded(cfg.seed!), cfg, used: new Set(), index: 0 };
  ctx.prior = levelPrior(ctx, d);
  ctx.prior.forEach((k) => ctx.used.add(k));
  return levelQuestions(ctx, cfg.count, seeded('o'));
}
const all = new Map([...NEW, 'flags' as LevelMode].map((m) => [m, Array.from({ length: 30 }, (_, i) => level(m, i + 1))]));
const cfgOf = (mode: QuizModeId, extra: Partial<QuizConfig> = {}): QuizConfig => ({ mode, variant: 'default', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 60, input: 'auto', ...extra });
function play(cfg: QuizConfig, n = cfg.count): Question[] {
  const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(cfg.seed ?? 'x'), cfg, used: new Set(), index: 0 };
  return Array.from({ length: n }, () => nextQuestion(ctx)!);
}
beforeEach(() => localStorage.clear());

describe('levels of the flag games', () => {
  it('ask different flags in every game on the same step, also compared with the Vlaggenquiz', () => {
    for (let n = 1; n <= 30; n++) {
      const list = [...all.values()].flatMap((l) => [...new Set(ids(l[n - 1]))]);
      const twice = list.filter((x, i) => list.indexOf(x) !== i);
      expect(twice, `level ${n}`).toEqual([]);
    }
  });
  it('never ask a flag twice in one level, and not again in the next steps', () => {
    for (const m of NEW) all.get(m)!.forEach((qs, i, l) => {
      const mine = ids(qs);
      expect(new Set(mine).size, `${m} ${i + 1}`).toBe(mine.length);
      for (const back of m === 'flag-match' ? [1] : [1, 2, 3]) if (i >= back) expect(ids(l[i - back]).filter((x) => mine.includes(x)), `${m} ${i + 1} and ${i + 1 - back}`).toEqual([]);
    });
  });
  it('bring nearly every flag of the world in each game', () => {
    for (const m of NEW) {
      const possible = atlas.playable.filter((c) => flagFits(m, c, 'expert')).length;
      expect(new Set(all.get(m)!.flatMap(ids)).size, m).toBeGreaterThan(possible * 0.9);
    }
  });
  it('only ask what the game can show, with the right number of answers', () => {
    for (const m of NEW) all.get(m)!.forEach((qs, i) => {
      const d = levelsByStep(m)[i];
      for (const q of qs) {
        for (const id of ids([q])) expect(flagFits(m, atlas.byId.get(id)!, d.difficulty), `${m} ${id}`).toBe(true);
        if (q.kind === 'match') expect(q.pairs).toHaveLength(d.difficulty === 'beginner' ? 5 : 6);
        if (q.kind === 'choice') {
          expect(q.options).toHaveLength(d.difficulty === 'beginner' || d.difficulty === 'medium' ? 4 : 6);
          expect(q.options.filter((o) => o.id === q.answer)).toHaveLength(1);
          if (m === 'flag-map') for (const o of q.options) for (const s of sameFlags(o.id)) expect(q.options.map((x) => x.id)).not.toContain(s);
        }
      }
    });
  });
  it('do not give an answer away: a wrong flag in Vorm en vlag is never an answer in the same level', () => {
    all.get('flag-map')!.forEach((qs, i) => {
      const answers = new Set(ids(qs));
      for (const q of qs as ChoiceQ[]) expect(q.options.filter((o) => o.id !== q.answer && answers.has(o.id)), `level ${i + 1}`).toEqual([]);
    });
  });
  it('are the same for every player, whatever their language', () => {
    for (const m of NEW) for (const n of [1, 12, 30]) expect(ids(level(m, n, 'en'))).toEqual(ids(all.get(m)![n - 1]));
  });
});

describe('free play', () => {
  it('leaves out the flags of earlier rounds, in whichever flag game', () => {
    const seen: string[] = [];
    (['flag-type', 'flag-color', 'flag-map', 'flags', 'flag-type', 'flag-color'] as const).forEach((mode, i) => {
      const base = cfgOf(mode, { variant: mode === 'flags' ? 'flag-to-country' : 'default' });
      const got = ids(play({ ...base, avoid: flagsToAvoid(atlas, base, recentFlags()), seed: `r${i}` }));
      expect(got.filter((x) => seen.includes(x)), `round ${i + 1}`).toEqual([]);
      seen.push(...got);
      rememberFlags(got);
    });
    expect(new Set(seen).size).toBe(60);
  });
  it('still has enough flags in a small region', () => {
    rememberFlags(atlas.playable.map((c) => c.id));
    for (const region of ['oceania', 'south-america', 'europe'] as const) for (const mode of ['flag-type', 'flag-map', 'flag-color'] as const) {
      const base = cfgOf(mode, { region });
      const got = ids(play({ ...base, avoid: flagsToAvoid(atlas, base, recentFlags()) }));
      const possible = atlas.playable.filter((c) => c.continent === region && flagFits(mode, c, 'medium')).length;
      expect(new Set(got).size, `${mode} ${region}`).toBe(Math.min(10, new Set(got).size, possible));
      if (region === 'europe') expect(new Set(got).size).toBe(10);
    }
  });
  it('leaves a level, a challenge and your own choice of countries alone', () => {
    const recent = atlas.playable.slice(0, 50).map((c) => c.id);
    for (const extra of [{ level: 'flag-type:1' }, { challenge: 'x' }, { seed: 's' }, { region: 'custom' as const }, { focusIds: ['NLD'] }]) expect(flagsToAvoid(atlas, cfgOf('flag-type', extra), recent)).toEqual([]);
    expect(flagsToAvoid(atlas, cfgOf('capitals'), recent)).toEqual([]);
  });
  it('gives a friend the same questions in a challenge, within the size the database allows', () => {
    const base = cfgOf('flag-map', { count: 20, difficulty: 'expert' });
    const cfg = { ...base, avoid: flagsToAvoid(atlas, base, atlas.playable.map((c) => c.id)), seed: 'c:abcdefgh' };
    expect(cfg.avoid).toHaveLength(100);
    expect(challengeQuiz(cfg, cfg.seed).length).toBeLessThanOrEqual(600);
    const friend = configFromParams(new URLSearchParams(quizUrl(cfg).split('?')[1]))!;
    expect(friend.avoid).toEqual(cfg.avoid);
    expect(ids(play(friend))).toEqual(ids(play(cfg)));
  });
  it('Vlag tekenen brings flags you did not have lately', () => {
    const first = flagRound('a').map((f) => f.id);
    expect(flagRound('a', 5, first).map((f) => f.id).filter((x) => first.includes(x))).toEqual([]);
  });
});

describe('difficulty', () => {
  it('shows wrong flags that look more like the right one than a random flag does', () => {
    const like = (qs: ChoiceQ[]) => { const v = qs.flatMap((q) => q.options.filter((o) => o.id !== q.answer).map((o) => flagLikeness(atlas.byId.get(q.answer)!, atlas.byId.get(o.id)!))); return v.reduce((a, b) => a + b, 0) / v.length; };
    const random = atlas.playable.flatMap((a) => atlas.playable.filter((b) => b !== a).map((b) => flagLikeness(a, b)));
    const avg = random.reduce((a, b) => a + b, 0) / random.length;
    expect(like(play(cfgOf('flag-map', { difficulty: 'expert' })) as ChoiceQ[])).toBeGreaterThan(avg + 0.25);
    expect(like(play(cfgOf('flag-minute')) as ChoiceQ[])).toBeGreaterThan(avg + 0.15);
  });
  it('starts above the best-known flags and has the hard answers by half way', () => {
    for (const m of NEW) { const l = levelsFor(m); expect(l[0].pool).toBeGreaterThanOrEqual(75); expect(l[14].tier).toBe('advanced'); expect(l.filter((d) => d.tier === 'expert')).toHaveLength(8); }
  });
});
