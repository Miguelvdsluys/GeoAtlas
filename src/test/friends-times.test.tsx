import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FriendsAllCountries, FriendsLevel, FriendsDaily, rankRows } from '@/components/FriendsBoard';
import { allRunKey, decodeAllRun, encodeAllRun } from '@/lib/allRun';
import { mergeLevels, nextLevelResult } from '@/lib/levels';
import { socialDaily, socialLevels } from '@/lib/social';
import { encodeTrail } from '@/lib/ghost';
import { emptyProgress, useProgress, type QuizRecord } from '@/state/progress';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: { uid: 'me' } }) }));
vi.mock('@/state/social', () => ({
  useSocialData: () => ({
    profile: { name: 'Atlas', active: true },
    requests: [
      { id: 'me~sam', from: 'me', to: 'sam', status: 'accepted' },
      { id: 'me~kim', from: 'me', to: 'kim', status: 'accepted' },
      { id: 'me~old', from: 'me', to: 'old', status: 'accepted' },
    ],
    people: {
      sam: { profile: { name: 'Sam', active: true }, levels: { 'flags:3': 90, 'all:world:600': 150 }, levelTimes: { 'flags:3': 75_000, 'all:world:600': 600_000 }, daily: { '2026-12-21': 80 }, dailyTimes: { '2026-12-21': 50_000 } },
      kim: { profile: { name: 'Kim', active: true }, levels: { 'flags:3': 90, 'all:world:600': 120 }, levelTimes: { 'flags:3': 48_000, 'all:world:600': 600_000 }, daily: { '2026-12-21': 80 }, dailyTimes: { '2026-12-21': 95_000 } },
      // an older app version shares no times
      old: { profile: { name: 'Oud', active: true }, levels: { 'flags:3': 90 }, daily: { '2026-12-21': 60 } },
    },
    error: null,
    loading: false,
  }),
}));

beforeEach(() => {
  cleanup();
  useProgress.getState().replace(emptyProgress());
});

const names = (board: HTMLElement) => within(board).getAllByRole('listitem').map((li) => li.textContent ?? '');

describe('times on the friends boards', () => {
  it('ranks the same level score by time and shows each time', () => {
    render(<MemoryRouter><FriendsLevel id="flags:3" /></MemoryRouter>);
    const board = screen.getByRole('region', { name: 'Vrienden op dit level' });
    const rows = names(board);
    expect(rows[0]).toMatch(/Kim.*90%.*48 s/);
    expect(rows[1]).toMatch(/Sam.*90%.*1:15/);
    expect(rows[2]).toMatch(/Oud.*90%/);
    expect(board.textContent).toContain('Wie sneller was, staat hoger');
  });

  it('shows times on the daily board, including your own run', () => {
    useProgress.getState().setDaily('2026-12-21', { score: 0.8, correct: 8, total: 10, xp: 10, ts: 1, ms: 62_000 });
    render(<MemoryRouter><FriendsDaily day="2026-12-21" /></MemoryRouter>);
    const rows = names(screen.getByRole('region', { name: 'Vrienden vandaag' }));
    expect(rows.slice(0, 3).map((r) => r.match(/Jij|Sam|Kim/)?.[0])).toEqual(['Sam', 'Jij', 'Kim']);
    expect(rows[1]).toContain('1:02');
  });

  it('puts a missing time after a known one with the same score', () => {
    expect(rankRows([{ score: 50 }, { score: 50, ms: 9000 }, { score: 70 }]).map((r) => r.ms ?? r.score)).toEqual([70, 9000, 50]);
  });
});

describe('time of the best attempt', () => {
  it('follows the best score, and the fastest run with that score', () => {
    let r = nextLevelResult(undefined, 0.7, 1, 30_000);
    expect(r.bestMs).toBe(30_000);
    r = nextLevelResult(r, 0.5, 2, 10_000); // worse score: the time stays
    expect(r.bestMs).toBe(30_000);
    r = nextLevelResult(r, 0.7, 3, 20_000); // same score, faster
    expect(r.bestMs).toBe(20_000);
    r = nextLevelResult(r, 0.9, 4, 50_000); // better score counts even when slower
    expect(r.bestMs).toBe(50_000);
    const merged = mergeLevels({ a: { best: 0.9, stars: 2, plays: 1, ts: 1, bestMs: 50_000 } }, { a: { best: 0.7, stars: 1, plays: 3, ts: 2, bestMs: 9_000 } });
    expect(merged.a.bestMs).toBe(50_000);
  });

  it('shares the times, taking older results from the ghost trail and the quiz history', () => {
    const ghost = encodeTrail([{ ok: true, at: 4000 }, { ok: false, at: 9000 }]);
    const p = { ...emptyProgress(), levels: { 'flags:1': { best: 0.5, stars: 0, plays: 1, ts: 1, ghost }, 'flags:2': { best: 1, stars: 3, plays: 1, ts: 2, bestMs: 12_345 } } };
    expect(socialLevels(p).times).toEqual({ 'flags:1': 9000, 'flags:2': 12_300 });
    const q = { ...emptyProgress(), daily: { '2026-12-20': { score: 0.6, correct: 6, total: 10, xp: 1, ts: 1000 } },
      quizzes: [{ id: 'x', mode: 'daily', region: 'world', difficulty: 'medium' as QuizRecord['difficulty'], gameMode: 'classic', ts: 1200, day: '2026-12-20', questions: 10, correct: 6, score: 0.6, points: 600, xp: 1, durationMs: 41_000, mistakes: [], daily: true }] };
    expect(socialDaily(q, '2026-12-21').times).toEqual({ '2026-12-20': 41_000 });
  });
});

describe('Alle landen with friends', () => {
  it('keeps the best run: most countries, then the fastest', () => {
    expect(decodeAllRun(encodeAllRun(197, 431_000))).toEqual({ named: 197, ms: 431_000 });
    expect(encodeAllRun(150, 600_000)).toBeGreaterThan(encodeAllRun(149, 10_000));
    expect(encodeAllRun(197, 400_000)).toBeGreaterThan(encodeAllRun(197, 500_000));
  });

  it('ranks you and your friends by countries named and shows the time', () => {
    const s = useProgress.getState();
    s.setRecord('all:world:600', 150);
    s.setRecord(allRunKey('world', 600), encodeAllRun(150, 590_000));
    render(<MemoryRouter><FriendsAllCountries region="world" limit={600} total={197} /></MemoryRouter>);
    const rows = names(screen.getByRole('region', { name: 'Vrienden bij deze regio en tijd' }));
    expect(rows[0]).toMatch(/Jij.*150\/197.*9:50/);
    expect(rows[1]).toMatch(/Sam.*150\/197.*10:00/);
    expect(rows[2]).toMatch(/Kim.*120\/197/);
    expect(rows[3]).toMatch(/Oud.*nog niet gespeeld/);
  });

  it('shares the best run per region and time in the levels document', () => {
    const p = { ...emptyProgress(), records: { 'all:europe:300': { value: 40, ts: 1 }, [allRunKey('europe', 300)]: { value: encodeAllRun(40, 250_000), ts: 1 }, 'all:asia:600': { value: 12, ts: 1 } } };
    const shared = socialLevels(p);
    expect(shared.levels).toMatchObject({ 'all:europe:300': 40, 'all:asia:600': 12 });
    expect(shared.times).toEqual({ 'all:europe:300': 250_000 });
  });
});
