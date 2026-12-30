import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { QuestionView } from '@/components/quiz/Questions';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import Quizzes from '@/pages/Quizzes';
import { newlyUnlocked } from '@/lib/achievements';
import { challengeable } from '@/lib/challenge';
import { flagFills, flagGameCounters, sameFlags, withoutFills, wrongFills } from '@/lib/flagGames';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { resumeKey } from '@/lib/quiz/resume';
import type { ChoiceQ, MatchQ, Question, QuizConfig, QuizModeId, TypeQ } from '@/lib/quiz/types';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import { emptyProgress, useProgress } from '@/state/progress';
import { loadTestAtlas } from './fixtures';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.mock('@/lib/sound', () => ({ sfx: { correct: vi.fn(), wrong: vi.fn(), finish: vi.fn(), unlock: vi.fn(), level: vi.fn() } }));

const atlas = loadTestAtlas();
const cfgOf = (mode: QuizModeId, extra: Partial<QuizConfig> = {}): QuizConfig => ({ mode, variant: 'default', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 60, input: 'auto', ...extra });
function questions(cfg: QuizConfig, n: number, seed = 's'): Question[] {
  const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(seed), cfg, used: new Set(), index: 0 };
  return Array.from({ length: n }, () => nextQuestion(ctx)!);
}
const show = (q: Question, onAnswer = vi.fn()) => {
  render(<AtlasContextProvider value={atlas}><MemoryRouter><QuestionView q={q} onAnswer={onAnswer} answered={false} practice={false} difficulty="medium" regionFocus={null} physGeoms={null} onSkip={vi.fn()} /></MemoryRouter></AtlasContextProvider>);
  return onAnswer;
};
const type = (text: string) => {
  const box = screen.getByRole('textbox');
  fireEvent.change(box, { target: { value: text } });
  return box;
};

beforeEach(() => { cleanup(); localStorage.clear(); useProgress.getState().replace(emptyProgress()); });

describe('Vlag typen', () => {
  it('always asks to type, also for beginners', () => {
    for (const q of questions(cfgOf('flag-type', { difficulty: 'beginner' }), 10)) expect(q).toMatchObject({ kind: 'type', prompt: { type: 'flag' } });
  });
  it('does not show flags in the suggestions, which would give the answer away', () => {
    const q = questions(cfgOf('flag-type'), 1)[0] as TypeQ;
    show(q);
    type('Ned');
    const list = screen.getByRole('listbox');
    expect(within(list).getAllByRole('option').length).toBeGreaterThan(0);
    expect(list.querySelector('img')).toBeNull();
  });
  it('accepts the country with practically the same flag', () => {
    const q = questions(cfgOf('flag-type', { focusIds: ['ROU'] }), 1)[0] as TypeQ;
    expect(q.alsoRight).toEqual(['TCD']);
    expect(q.explain).toContain('Tsjaad');
    const onAnswer = show(q);
    fireEvent.keyDown(type('Tsjaad'), { key: 'Enter' });
    expect(onAnswer.mock.calls[0][0]).toMatchObject({ correct: true });
  });
  it('still rejects another country', () => {
    const onAnswer = show(questions(cfgOf('flag-type', { focusIds: ['ROU'] }), 1)[0]);
    fireEvent.keyDown(type('Frankrijk'), { key: 'Enter' });
    expect(onAnswer.mock.calls[0][0]).toMatchObject({ correct: false, picked: 'FRA' });
  });
});

describe('Vlaggen koppelen', () => {
  it('never puts two flags that look the same in one row', () => {
    // the round ends when there are not enough flags left for a full row
    for (const d of ['beginner', 'expert'] as const) for (const q of questions(cfgOf('flag-match', { difficulty: d }), 60).filter(Boolean) as MatchQ[]) {
      const ids = q.pairs.map((p) => p.id);
      expect(ids).toHaveLength(d === 'beginner' ? 5 : 6);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) for (const s of sameFlags(id)) expect(ids).not.toContain(s);
    }
  });
  it('is right when every flag is matched without a mistake, and trains flags', () => {
    const q = questions(cfgOf('flag-match'), 1)[0] as MatchQ;
    const onAnswer = show(q);
    q.pairs.forEach((p, i) => {
      fireEvent.click(screen.getByAltText(makeT('nl').t('quiz.flagOption', { n: i + 1 })).closest('button')!);
      fireEvent.click(screen.getByRole('button', { name: p.right }));
    });
    const r = onAnswer.mock.calls[0][0];
    expect(r).toMatchObject({ correct: true, score: 1 });
    expect(Object.keys(r.itemScores).sort()).toEqual(q.pairs.map((p) => `flag:${p.id}`).sort());
  });
});

describe('Kleur de vlag', () => {
  const svg = (id: string) => fs.readFileSync(path.resolve(__dirname, `../../public/flags/${atlas.byId.get(id)!.cca2.toLowerCase()}.svg`), 'utf8');
  it('can take every listed colour out of the flag', () => {
    let n = 0;
    for (const c of atlas.playable) for (const f of flagFills(c.id)) {
      n++;
      const left = withoutFills(svg(c.id), f.fills);
      expect(left, c.id).toContain('url(#ga-gone)');
      for (const x of f.fills) expect(left, `${c.id} ${x}`).not.toMatch(new RegExp(`(fill|stroke|stop-color)="${x}"`));
      expect(wrongFills(f).length, `${c.id} ${f.name}`).toBeGreaterThanOrEqual(5);
    }
    expect(n).toBeGreaterThan(400);
  });
  it('asks for a colour of the flag, with four or six different answers', () => {
    for (const [d, n] of [['medium', 4], ['expert', 6]] as const) for (const q of questions(cfgOf('flag-color', { difficulty: d }), 40) as ChoiceQ[]) {
      expect(q.options).toHaveLength(n);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(n);
      expect(atlas.byId.get(q.items[0].split(':')[1])!.flagColors).toContain(q.answer);
    }
  });
});

describe('Vorm en vlag', () => {
  it('shows a shape and flags without names, never two flags that look the same', () => {
    for (const q of questions(cfgOf('flag-map', { difficulty: 'expert' }), 197) as ChoiceQ[]) {
      expect(q).toMatchObject({ prompt: { type: 'silhouette' }, optionStyle: 'flag' });
      for (const s of sameFlags(q.answer)) expect(q.options.map((o) => o.id)).not.toContain(s);
    }
    const q = questions(cfgOf('flag-map'), 1)[0] as ChoiceQ;
    show(q);
    for (const o of q.options) expect(screen.queryByText(o.label)).toBeNull();
  });
});

describe('Eén minuut vlaggen', () => {
  it('goes on to the next flag by itself', async () => {
    const { container } = render(<AtlasContextProvider value={atlas}><MemoryRouter><QuizRunner cfg={cfgOf('flag-minute', { variant: 'mixed', gameMode: 'time-attack' })} onExit={vi.fn()} /></MemoryRouter></AtlasContextProvider>);
    fireEvent.click(container.querySelector('.quiz-option')!);
    expect(screen.getByTestId('quiz-next')).toBeTruthy();
    // nobody taps "next": a new question comes that can be answered
    await waitFor(() => expect([...container.querySelectorAll<HTMLButtonElement>('.quiz-option')].filter((b) => !b.disabled).length).toBe(4), { timeout: 4000 });
  });
  it('is not kept for later and cannot be sent as a challenge', () => {
    expect(resumeKey(cfgOf('flag-minute'))).toBeNull();
    expect(challengeable(cfgOf('flag-minute'))).toBe(false);
  });
});

describe('the heading Vlaggen', () => {
  it('holds every flag game, and Vlag tekenen stands nowhere else on the page', () => {
    render(<AtlasContextProvider value={atlas}><MemoryRouter initialEntries={['/quizzes']}><Quizzes /></MemoryRouter></AtlasContextProvider>);
    const box = screen.getByTestId('quiz-group-flags');
    expect(within(box).getByRole('heading', { name: 'Vlaggen' })).toBeTruthy();
    for (const m of ['flags', 'flag-type', 'flag-match', 'flag-color', 'flag-map', 'flag-minute']) expect(within(box).getByTestId(`mode-${m}`)).toBeTruthy();
    expect(within(box).getByTestId('flag-draw-card').getAttribute('href')).toBe('/flag-draw');
    expect(document.querySelectorAll('a[href="/flag-draw"]')).toHaveLength(1);
    // the minute has no levels: it opens on its settings
    fireEvent.click(within(box).getByTestId('mode-flag-minute'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Start quiz' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Levels' })).toBeNull();
  });
});

describe('badges', () => {
  it('count right answers outside practice, and are not earned by one try', () => {
    const [q] = questions(cfgOf('flag-type'), 1);
    const list = [{ q, r: { correct: true } }, { q, r: { correct: false } }];
    expect(flagGameCounters(cfgOf('flag-type'), list)).toEqual({ 'flagtype:correct': 1 });
    expect(flagGameCounters(cfgOf('flag-type', { gameMode: 'practice' }), list)).toEqual({});
    const base = emptyProgress();
    const minute = (region: string, value: number) => ({ [`quiz:flag-minute:${region}:medium:time-attack`]: { value, ts: 1 } });
    expect(newlyUnlocked({ ...base, counters: { 'flagtype:correct': 10, 'flagmatch:perfect': 5, 'flagcolor:correct': 10, 'flagmap:correct': 10 }, records: minute('custom', 40) }, atlas)).toEqual([]);
    expect(newlyUnlocked({ ...base, counters: { 'flagtype:correct': 500, 'flagmatch:perfect': 50, 'flagcolor:correct': 150, 'flagmap:correct': 250 }, records: minute('world', 20) }, atlas).sort())
      .toEqual(['flag-color-150', 'flag-map-250', 'flag-match-50', 'flag-minute-20', 'flag-type-500']);
  });
});
