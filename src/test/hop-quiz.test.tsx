import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { HopQuestion } from '@/components/quiz/HopQuestion';
import { levelQuestions, nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { levelConfig, levelsFor, LEVEL_MODES } from '@/lib/levels';
import { HOP_LEVELS, hopDistances, hopGraphOf } from '@/lib/hop';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import type { AnswerResult, HopQ, QuizConfig } from '@/lib/quiz/types';

vi.mock('@/components/map/WorldMap', () => ({ WorldMap: () => <div data-testid="hop-map" /> }));
vi.mock('@/lib/sound', () => ({ sfx: { correct: vi.fn(), wrong: vi.fn(), finish: vi.fn(), unlock: vi.fn() } }));

const atlas = loadTestAtlas();
const g = hopGraphOf(atlas);
const ctxFor = (cfg: QuizConfig): GenContext => ({ atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(cfg.seed ?? 'hop'), cfg, used: new Set(), index: 0 });
const common = { answered: false, practice: false, difficulty: 'medium' as const, regionFocus: null, physGeoms: null, onSkip: () => {} };
const wrap = (ui: JSX.Element) => render(<AtlasContextProvider value={atlas}>{ui}</AtlasContextProvider>);
function guess(id: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: atlas.byId.get(id)!.name.nl } });
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
}
beforeEach(cleanup);

describe('Grenshoppen as a quiz', () => {
  it('has ten levels whose routes fit the level and stay in the level region', () => {
    expect(LEVEL_MODES).toContain('hop');
    for (const def of levelsFor('hop')) {
      const cfg = levelConfig(def);
      const qs = levelQuestions(ctxFor(cfg), cfg.count, seeded('order'));
      expect(qs.length, def.id).toBe(cfg.count);
      const rule = HOP_LEVELS[cfg.difficulty];
      const pairs = new Set<string>();
      for (const q of qs) {
        if (q.kind !== 'hop') throw new Error(`not a hop question in ${def.id}`);
        const d = hopDistances(g, q.start).get(q.end)!;
        expect(d, def.id).toBe(q.steps);
        expect(q.steps).toBeGreaterThanOrEqual(rule.min);
        expect(q.steps).toBeLessThanOrEqual(rule.max);
        expect(q.route.length).toBe(q.steps - 1);
        expect(q.maxGuesses).toBe(q.route.length + rule.spare);
        if (def.region !== 'world') {
          expect(atlas.byId.get(q.start)!.continent, def.id).toBe(def.region);
          expect(atlas.byId.get(q.end)!.continent, def.id).toBe(def.region);
        }
        pairs.add(q.start);
      }
      expect(pairs.size, `${def.id} repeats a start country`).toBe(qs.length);
    }
  });

  it('gives every attempt of a level the same routes', () => {
    const cfg = levelConfig(levelsFor('hop')[4]);
    const key = (q: { start?: string; end?: string }) => `${q.start}-${q.end}`;
    const a = levelQuestions(ctxFor(cfg), cfg.count, seeded('a')).map((q) => key(q as HopQ)).sort();
    const b = levelQuestions(ctxFor(cfg), cfg.count, seeded('b')).map((q) => key(q as HopQ)).sort();
    expect(b).toEqual(a);
  });

  it('also works outside levels, for every region you can pick', () => {
    for (const region of ['world', 'europe', 'asia', 'africa', 'north-america', 'south-america'] as const) {
      const cfg: QuizConfig = { mode: 'hop', variant: 'default', region, difficulty: 'adaptive', gameMode: 'normal', count: 5, input: 'auto', timeLimit: 0 };
      expect(nextQuestion(ctxFor(cfg))?.kind, region).toBe('hop');
    }
  });

  it('is solved when your guesses connect start and end, in any order', () => {
    // the generated shortest route, guessed backwards
    const cfg = levelConfig(levelsFor('hop')[1]);
    const q = nextQuestion(ctxFor(cfg)) as HopQ;
    const onAnswer = vi.fn<(r: Omit<AnswerResult, 'ms'>) => void>();
    wrap(<HopQuestion q={q} onAnswer={onAnswer} {...common} />);
    for (const id of [...q.route].reverse()) guess(id);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer.mock.calls[0][0]).toMatchObject({ correct: true, score: 1, points: q.route.length });
  });

  it('fails once the guesses run out, and shows the shortest route', () => {
    const cfg = levelConfig(levelsFor('hop')[8]);
    const q = nextQuestion(ctxFor(cfg)) as HopQ;
    const onAnswer = vi.fn<(r: Omit<AnswerResult, 'ms'>) => void>();
    wrap(<HopQuestion q={q} onAnswer={onAnswer} {...common} />);
    const far = atlas.playable.filter((c) => c.sovereign && ![q.start, q.end, ...q.route].includes(c.id) && (hopDistances(g, q.start).get(c.id) ?? 99) > 8);
    for (const c of far.slice(0, q.maxGuesses)) guess(c.id);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    const r = onAnswer.mock.calls[0][0];
    expect(r).toMatchObject({ correct: false, score: 0, points: q.maxGuesses });
    expect(r.expected.split(' → ')).toHaveLength(q.route.length + 2);
  });

  it('has no guess limit in practice', () => {
    const cfg = levelConfig(levelsFor('hop')[8]);
    const q = nextQuestion(ctxFor(cfg)) as HopQ;
    const onAnswer = vi.fn();
    wrap(<HopQuestion q={q} onAnswer={onAnswer} {...common} practice />);
    const far = atlas.playable.filter((c) => c.sovereign && ![q.start, q.end, ...q.route].includes(c.id) && (hopDistances(g, q.start).get(c.id) ?? 99) > 8);
    for (const c of far.slice(0, q.maxGuesses + 2)) guess(c.id);
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Geef op en toon de route'));
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: false }));
  });
});
