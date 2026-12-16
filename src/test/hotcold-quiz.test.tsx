import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { HotColdQuestion } from '@/components/quiz/HotColdQuestion';
import { hotColdCounters } from '@/lib/quiz/hotcold';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { ACHIEVEMENTS } from '@/lib/achievements';
import { COSMETICS, lookCtx, sharedLook, unlocked } from '@/lib/cosmetics';
import { FRAME_STYLE, BANNER_STYLE } from '@/components/profile/Look';
import { emptyProgress } from '@/state/progress';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import type { AnswerResult, HotColdQ, QuizConfig } from '@/lib/quiz/types';

vi.mock('@/components/map/WorldMap', () => ({ WorldMap: () => <div data-testid="answer-map" /> }));
const atlas = loadTestAtlas();
const cfg: QuizConfig = { mode: 'hot-cold', variant: 'default', region: 'world', difficulty: 'expert', gameMode: 'normal', count: 5, input: 'auto', timeLimit: 0 };
const q: HotColdQ = { id: 'secret', kind: 'hot-cold', skill: 'loc', items: ['loc:NLD'], title: 'Welk land zoeken we?', target: 'NLD', maxGuesses: 4 };
const common = { answered: false, practice: false, difficulty: 'expert' as const, regionFocus: null, physGeoms: null, onSkip: () => {} };
const wrap = (ui: JSX.Element) => render(<AtlasContextProvider value={atlas}>{ui}</AtlasContextProvider>);
function guess(id: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: atlas.byId.get(id)!.name.nl } });
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
}
const result = (points = 3, extra: Partial<AnswerResult> = {}): AnswerResult => ({ score: 1, correct: true, given: 'Nederland', expected: 'Nederland', hints: 0, ms: 5000, points, ...extra });
const answers = (n = 5) => Array.from({ length: n }, () => ({ q, r: result() }));
beforeEach(cleanup);

describe('warmer or colder quiz', () => {
  it('uses the selected region, avoids repeated targets and changes the guess budget by difficulty', () => {
    for (const [difficulty, maxGuesses] of [['beginner', 8], ['medium', 6], ['advanced', 5], ['expert', 4]] as const) {
      const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded('thermal'), cfg: { ...cfg, difficulty, region: 'europe' }, used: new Set(), index: 0 };
      const targets = new Set<string>();
      for (let i = 0; i < 5; i++) {
        const next = nextQuestion(ctx);
        expect(next?.kind).toBe('hot-cold');
        if (next?.kind !== 'hot-cold') throw new Error('Missing question');
        expect(next.maxGuesses).toBe(maxGuesses);
        expect(atlas.byId.get(next.target)!.continent).toBe('europe');
        targets.add(next.target);
      }
      expect(targets.size).toBe(5);
    }
    expect(configFromParams(new URLSearchParams(quizUrl(cfg).split('?')[1]))?.mode).toBe('hot-cold');
  });

  it('shows warmer and colder clues, ignores duplicates and ends with the real guess count', () => {
    const onAnswer = vi.fn();
    wrap(<HotColdQuestion q={q} {...common} onAnswer={onAnswer} />);
    expect(screen.queryByTestId('answer-map')).not.toBeInTheDocument();
    guess('BRA'); guess('DEU');
    expect(screen.getByText('🔥 Warmer')).toBeInTheDocument();
    guess('DEU');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    guess('AUS');
    expect(screen.getByText('❄️ Kouder')).toBeInTheDocument();
    guess('NLD'); guess('BEL');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true, points: 4, hints: 0 }));
  });

  it('loses when the guess budget is exhausted and reveals the map after answering', () => {
    const onAnswer = vi.fn();
    const ui = (answered: boolean) => <HotColdQuestion q={{ ...q, maxGuesses: 2 }} {...common} answered={answered} onAnswer={onAnswer} />;
    const view = wrap(ui(false));
    guess('DEU'); guess('BEL'); guess('NLD');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: false, score: 0, expected: 'Nederland' }));
    view.rerender(<AtlasContextProvider value={atlas}>{ui(true)}</AtlasContextProvider>);
    expect(screen.getByTestId('answer-map')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('lets practice continue beyond the budget and records optional hints', () => {
    const onAnswer = vi.fn();
    wrap(<HotColdQuestion q={{ ...q, maxGuesses: 1 }} {...common} practice onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    guess('DEU'); guess('BRA');
    expect(onAnswer).not.toHaveBeenCalled();
    guess('NLD');
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true, points: 3, hints: 1 }));
  });

  it('supports giving up without awarding a successful answer', () => {
    const onAnswer = vi.fn();
    wrap(<HotColdQuestion q={q} {...common} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole('button', { name: 'Geef op en toon het land' }));
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: false, score: 0, points: 0 }));
  });
});

describe('earned thermal and mythic rewards', () => {
  it('requires complete, fresh, accurate expert rounds for the hardest thermal reward', () => {
    expect(hotColdCounters(cfg, answers())).toEqual({ 'hc:solved': 5, 'hc:sharp': 5, 'hc:expert-round': 1 });
    for (const change of [{ seed: 'repeat' }, { level: 'hot-cold:10' }, { region: 'europe' as const }, { focusIds: ['NLD'] }, { poolSize: 10 }, { gameMode: 'mistakes' as const }]) {
      expect(hotColdCounters({ ...cfg, ...change }, answers())['hc:expert-round']).toBeUndefined();
    }
    expect(hotColdCounters({ ...cfg, gameMode: 'practice' }, answers())).toEqual({});
    expect(hotColdCounters(cfg, answers(4))['hc:expert-round']).toBe(0);
    for (const bad of [result(4), result(3, { hints: 1 }), result(3, { correct: false }), result(0)]) {
      expect(hotColdCounters(cfg, [...answers(4), { q, r: bad }])['hc:expert-round']).toBe(0);
    }
  });

  it('unlocks the ice frame only after ten qualifying rounds and shares only earned items', () => {
    const achievement = ACHIEVEMENTS.find((a) => a.id === 'absolute-zero')!;
    const p = { ...emptyProgress(), counters: { 'hc:expert-round': 9 }, look: { frame: 'absolute-zero' } };
    expect(achievement.check(p, atlas)).toBe(0.9);
    expect(sharedLook(p, atlas).frame).toBe('line');
    p.counters['hc:expert-round'] = 10;
    expect(achievement.check(p, atlas)).toBe(1);
    p.achievements['absolute-zero'] = Date.now();
    expect(sharedLook(p, atlas).frame).toBe('absolute-zero');
    expect(unlocked(COSMETICS.find((c) => c.kind === 'frame' && c.id === 'absolute-zero')!, lookCtx(p, atlas))).toBe(true);
  });

  it('provides actual artwork for every frame and banner, with no new achievements unlocked on an empty profile', () => {
    for (const item of COSMETICS) {
      if (item.kind === 'frame') expect(FRAME_STYLE[item.id]).toBeDefined();
      if (item.kind === 'banner') expect(BANNER_STYLE[item.id]).toBeDefined();
    }
    for (const ach of ACHIEVEMENTS) expect(ach.check(emptyProgress(), atlas)).toBeLessThan(1);
  });
});
