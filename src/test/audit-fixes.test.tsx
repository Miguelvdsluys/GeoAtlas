import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { loadTestAtlas } from './fixtures';
import { AtlasContextProvider } from '@/data/atlas';
import { makeT } from '@/i18n';
import { Modal } from '@/components/ui';
import { emptyProgress, mergeProgress, useProgress, type ProgressData } from '@/state/progress';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { REVIEW_CONFIG, dueKeys } from '@/lib/quiz/review';
import { review, type ItemStat } from '@/lib/srs';
import { challengeable } from '@/lib/challenge';
import { clockSkew, remainingSeconds, type MatchRound } from '@/lib/multiplayer';
import { runBackHandlers } from '@/hooks/useBackHandler';
import type { QuizConfig } from '@/lib/quiz/types';
import Party from '@/pages/Party';
import { AllCountries } from '@/components/quiz/AllCountries';

vi.mock('@/lib/sound', () => ({ sfx: { correct: () => {}, wrong: () => {}, finish: () => {}, unlock: () => {} } }));
vi.mock('@/components/map/WorldMap', () => ({ WorldMap: () => null }));

const atlas = loadTestAtlas();
const NOW = Date.UTC(2026, 11, 22, 12);
const wrap = (node: React.ReactNode) => render(<MemoryRouter><AtlasContextProvider value={atlas}>{node}</AtlasContextProvider></MemoryRouter>);
const data = (p: Partial<ProgressData>): ProgressData => ({ ...emptyProgress(), ...p });
const both = (a: ProgressData, b: ProgressData) => [mergeProgress(a, b), mergeProgress(b, a)];
const right = (s?: ItemStat, at = NOW) => review(s, { score: 1, ms: 3000, hints: 0 }, at);
const wrong = (at = NOW) => review(undefined, { score: 0, ms: 3000, hints: 0 }, at);

afterEach(cleanup);

describe('merging two devices', () => {
  it('keeps the fastest puzzle time, but the most stars and the highest score', () => {
    const a = data({ records: { 'puzzle:europe:names': { value: 90_000, ts: 1 }, 'puzzle:europe:names:stars': { value: 3, ts: 1 }, 'clock:best': { value: 4, ts: 1 } } });
    const b = data({ records: { 'puzzle:europe:names': { value: 150_000, ts: 2 }, 'puzzle:europe:names:stars': { value: 1, ts: 2 }, 'clock:best': { value: 9, ts: 2 } } });
    for (const m of both(a, b)) {
      expect(m.records['puzzle:europe:names'].value).toBe(90_000);
      expect(m.records['puzzle:europe:names:stars'].value).toBe(3);
      expect(m.records['clock:best'].value).toBe(9);
    }
  });

  it('does not bring back a mistake that was corrected on the other device', () => {
    const missed = wrong(NOW - 5000);
    const old = data({ items: { 'cap:PER': missed, 'cap:CHL': wrong(NOW) }, mistakes: [{ key: 'cap:CHL', ts: NOW }, { key: 'cap:PER', ts: NOW - 5000 }] });
    const now = data({ items: { 'cap:PER': right(missed) }, mistakes: [] });
    for (const m of both(old, now)) expect(m.mistakes.map((x) => x.key)).toEqual(['cap:CHL']);
  });

  it('keeps a removed goal away and a completed goal completed', () => {
    const goal = (id: string) => ({ id, skill: 'cap' as const, region: 'europe', createdDay: '2026-12-01', deadline: '2026-12-31' });
    useProgress.getState().replace(data({ goals: [goal('1'), goal('2')] }));
    useProgress.getState().removeGoal('1');
    useProgress.getState().completeGoal('2', '2026-12-20');
    const { goals, goalsRemoved } = useProgress.getState();
    for (const m of both(data({ goals, goalsRemoved }), data({ goals: [goal('1'), goal('2')] }))) {
      expect(m.goals.map((g) => g.id)).toEqual(['2']);
      expect(m.goals[0].completedDay).toBe('2026-12-20');
    }
  });

  it('counts the first daily result of a day and forgets a finished learning session', () => {
    const run = (score: number, ts: number) => ({ '2026-12-22': { score, correct: 1, total: 8, xp: 1, ts } });
    const session = { id: 's', minutes: 5, startedAt: 1, elapsedMs: 1, answered: 1, correct: 1, region: 'world' };
    for (const m of both(data({ daily: run(0.4, 100), session, updatedAt: 100 }), data({ daily: run(1, 200), session: null, updatedAt: 200 }))) {
      expect(m.daily['2026-12-22'].score).toBe(0.4);
      expect(m.session).toBeNull();
    }
  });
});

describe('repeating exactly what is due', () => {
  const ctx = (cfg: Partial<QuizConfig>, items: Record<string, ItemStat>, mistakes: { key: string; ts: number }[] = []): GenContext => ({
    atlas, physGeoms: null, items, mistakes, tx: makeT('nl'), rng: () => 0.3, used: new Set(), index: 0,
    cfg: { ...REVIEW_CONFIG, count: 15, timeLimit: 0, input: 'choice', ...cfg },
  });

  it('asks every due subject once and then stops', () => {
    const long = Date.now() - 90 * 86_400_000;
    const items = { 'cap:PER': right(undefined, long), 'flag:JPN': right(undefined, long), 'loc:FRA': right(undefined, Date.now()), 'pin:city:NLD:Utrecht': right(undefined, long) };
    expect(dueKeys(atlas, items).sort()).toEqual(['cap:PER', 'flag:JPN']);
    const c = ctx({}, items);
    expect([nextQuestion(c)!.items[0], nextQuestion(c)!.items[0]].sort()).toEqual(['cap:PER', 'flag:JPN']);
    expect(nextQuestion(c)).toBeNull();
  });

  it('asks the very same subject again in "repeat mistakes", so the mistake can be put right', () => {
    const c = ctx({ gameMode: 'mistakes' }, {}, [{ key: 'cap:PER', ts: 1 }, { key: 'shape:ITA', ts: 1 }, { key: 'nb:BRA', ts: 1 }]);
    expect([1, 2, 3].map(() => nextQuestion(c)!.items[0])).toEqual(['cap:PER', 'shape:ITA', 'nb:BRA']);
    expect(nextQuestion(c)).not.toBeNull(); // after that it goes on with the countries you missed
  });
});

describe('multiplayer clock', () => {
  const round = (startedAt: number) => ({ startedAt: { toMillis: () => startedAt } }) as MatchRound;
  it('gives the full time on a phone whose clock runs ahead or behind', () => {
    for (const off of [60_000, -60_000]) {
      const phone = NOW + off;
      const skew = clockSkew([phone + 400 - NOW, phone + 9000 - NOW]);
      expect(remainingSeconds(round(NOW), 20, phone + 5000 - skew)).toBeGreaterThanOrEqual(15);
      expect(remainingSeconds(round(NOW), 20, phone + 21_000 - skew)).toBe(0);
    }
  });
  it('leaves a clock that is right alone', () => {
    expect(clockSkew([350, 12_000])).toBe(0);
    expect(clockSkew([])).toBe(0);
  });
});

describe('small faults', () => {
  it('a dialog keeps the cursor in its search field while you type', async () => {
    function Search() { const [q, setQ] = useState(''); return <Modal open onClose={() => {}} title="t"><input aria-label="zoek" value={q} onChange={(e) => setQ(e.target.value)} /></Modal>; }
    render(<Search />);
    await act(() => new Promise((r) => setTimeout(r, 50)));
    const input = screen.getByLabelText('zoek');
    input.focus();
    fireEvent.change(input, { target: { value: 'n' } });
    await act(() => new Promise((r) => setTimeout(r, 60)));
    expect(document.activeElement).toBe(input);
  });

  it('does not offer a challenge that is too long to store', () => {
    const cfg: QuizConfig = { mode: 'capitals', variant: 'capital-of', region: 'custom', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 90, input: 'auto', customIds: atlas.playable.slice(0, 20).map((c) => c.id) };
    expect(challengeable(cfg)).toBe(true);
    expect(challengeable({ ...cfg, customIds: atlas.playable.map((c) => c.id) })).toBe(false);
  });

  describe('with a fake clock', () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] }); vi.setSystemTime(NOW); useProgress.getState().reset(); });
    afterEach(() => { vi.useRealTimers(); });
    const all: QuizConfig = { mode: 'all-countries', variant: 'default', region: 'europe', difficulty: 'medium', gameMode: 'normal', count: 0, timeLimit: 300, input: 'type' };

    it('"Alle landen" keeps counting while the app is in the background', () => {
      wrap(<AllCountries cfg={all} onExit={() => {}} onRestart={() => {}} />);
      vi.setSystemTime(NOW + 299_000); // no ticks in between: the phone paused the app
      act(() => { vi.advanceTimersByTime(250); });
      expect(screen.getByText('0:01')).toBeTruthy();
    });

    it('leaving "Alle landen" without an answer stores nothing', () => {
      const exit = vi.fn();
      wrap(<AllCountries cfg={all} onExit={exit} onRestart={() => {}} />);
      act(() => { expect(runBackHandlers()).toBe(true); });
      expect(exit).toHaveBeenCalled();
      expect(useProgress.getState().quizzes).toHaveLength(0);
    });
  });

  it('party mode: "again" really starts a new game', () => {
    wrap(<Party />);
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent === makeT('nl').t('party.turnsN', { n: '1', q: 5 }))!);
    fireEvent.click(screen.getByTestId('party-start'));
    for (let p = 0; p < 2; p++) {
      fireEvent.click(screen.getByTestId('party-go'));
      for (let q = 0; q < 5; q++) {
        // the last question of a mixed turn is an estimate
        if (q === 4) { fireEvent.change(screen.getByTestId('estimate-range'), { target: { value: '700' } }); fireEvent.click(screen.getByTestId('estimate-submit')); }
        else fireEvent.click(screen.getByTestId('party-question').querySelector('.grid button')!);
        fireEvent.click(screen.getByTestId('party-next'));
      }
      fireEvent.click(screen.getByTestId('party-next-player'));
    }
    expect(screen.getByTestId('party-final')).toBeTruthy();
    fireEvent.click(screen.getByText(makeT('nl').t('party.again')));
    expect(screen.queryByTestId('party-final')).toBeNull();
    expect(screen.getByTestId('party-handoff')).toBeTruthy();
  });
});
