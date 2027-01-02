import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { makeT } from '@/i18n';
import { ForYou, NextUp } from '@/components/ForYou';
import { bossById, bossConfig } from '@/lib/bosses';
import { levelById, levelConfig, levelNeeds, levelsFor, type LevelResult } from '@/lib/levels';
import { IDEAS_PAGE, hideTip, ideas, unfinished } from '@/lib/recommend';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { resumeKey, saveResume, type ResumeSnapshot } from '@/lib/quiz/resume';
import type { QuizConfig } from '@/lib/quiz/types';
import { dayKey } from '@/lib/random';
import { emptyProgress, useProgress, type ProgressData } from '@/state/progress';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));

const atlas = loadTestAtlas();
const nl = makeT('nl');
const NOW = new Date(2027, 0, 6, 12).getTime(); // a Wednesday
const DAY = 86400000;
const ago = (days: number) => NOW - days * DAY;
/** As the quiz page starts it: the settings have been through the link. */
const free = configFromParams(new URLSearchParams(quizUrl({ mode: 'flags', variant: 'flag-to-country', region: 'europe', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 90, input: 'auto', customIds: [] }).split('?')[1]))!;

/** A quiz left after `n` answers. */
function leave(cfg: QuizConfig, n: number, ts = ago(0.1), extra: Partial<ResumeSnapshot> = {}) {
  const key = resumeKey(cfg)!;
  saveResume({ key, ts, cfg, genCfg: cfg, done: Array.from({ length: n }, () => ({ q: {}, r: {}, xp: 0 })) as never, current: null, rng: 1, used: [], index: n, levelQueue: null, streak: 0, bestStreak: 0, lives: 3, bossHp: 0, elapsedMs: 1, ...extra });
  return key;
}
const opens = (to: string) => resumeKey(configFromParams(new URLSearchParams(to.split('?')[1]))!);
const result = (id: string, right: number, ts: number): LevelResult => {
  const d = levelById(id)!;
  return { best: right / d.count, stars: levelNeeds(d).filter((n) => right >= n).length, plays: 1, ts };
};
/** Someone who has played for a while. */
const player = (p: Partial<ProgressData> = {}): ProgressData => ({
  ...emptyProgress(), activity: { '2027-01-05': { xp: 100, answers: 60, correct: 50, ms: 1, quizzes: 6, minutes: 5 } }, counters: { quizzes: 10, 'mode:flags': 6 }, ...p,
});
const open = (p = player()) => unfinished(p, atlas, nl, NOW);
const tips = (p = player()) => ideas(p, atlas, nl, NOW);

beforeEach(() => { cleanup(); localStorage.clear(); useProgress.getState().replace(emptyProgress()); });

describe('what you left halfway', () => {
  it('links to exactly the same quiz, the most recent first', () => {
    const level = leave(levelConfig(levelById('flags:3')!), 4, ago(2));
    // a seed and flags to avoid are added when the quiz starts: the link must still find it
    const quiz = leave(free, 2, ago(1), { cfg: { ...free, seed: 'c:abc', avoid: ['NLD'] } });
    const boss = leave(bossConfig(bossById('alpine-giant')!), 5, ago(0.5), { bossHp: 4 });
    const challenge = leave({ ...free, seed: 'c:xyz', challenge: 'abc' }, 1, ago(3));
    const list = open();
    expect(list.map((r) => opens(r.to))).toEqual([boss, quiz, level, challenge]);
    expect(list[0]).toMatchObject({ title: 'De Alpenreus', progress: 0.6 });
    expect(list[2].text).toBe('Je bent bij vraag 5 van 10.');
  });

  it('leaves out an old daily quiz, a daily quiz already done and a run without answers', () => {
    const today = dayKey(new Date(NOW));
    leave({ ...free, daily: '2027-01-05' }, 2);
    leave({ ...free, daily: today }, 2);
    leave(levelConfig(levelById('flags:1')!), 0);
    expect(open().map((r) => r.to)).toEqual(['/daily']);
    expect(open(player({ daily: { [today]: { score: 1, correct: 1, total: 1, xp: 1, ts: NOW } } }))).toEqual([]);
  });

  it('warns when it is about to expire', () => {
    leave(free, 2, ago(6.5));
    expect(open()[0].text).toContain('Morgen vervalt hij.');
  });

  it('"not now" hides it until you play on', () => {
    leave(free, 2, ago(1));
    hideTip(open()[0].id, NOW);
    expect(open()).toEqual([]);
    leave(free, 3, NOW + 1000);
    expect(unfinished(player(), atlas, nl, NOW + 2000)).toHaveLength(1);
  });
});

describe('ideas', () => {
  it('a new player gets an easy start first', () => {
    const list = tips(emptyProgress());
    expect(list[0].kind).toBe('weak');
    expect(list.some((r) => r.kind === 'new' || r.kind === 'boss')).toBe(false);
  });

  it('a level missed by one answer comes first', () => {
    const list = tips(player({ levels: { 'flags:1': result('flags:1', 8, ago(3)), 'capitals:1': result('capitals:1', 5, ago(1)) } }));
    expect(list[0]).toMatchObject({ kind: 'almost', id: 'almost:capitals:1' });
    expect(list[0].text).toContain('Met 1 goed antwoord meer');
  });

  it('proposes the next level, and after two weeks calls it a comeback', () => {
    const second = levelsFor('flags')[1].id, first = levelsFor('flags')[0].id;
    expect(tips(player({ levels: { [first]: result(first, 10, ago(2)) } })).find((r) => r.kind === 'next')!.id).toBe(`next:${second}`);
    const back = tips(player({ levels: { [first]: result(first, 10, ago(22)) } }));
    expect(back.some((r) => r.kind === 'next')).toBe(false);
    expect(back.find((r) => r.kind === 'comeback')!.text).toContain('Al 3 weken');
  });

  it('counts the answers missing for the next star', () => {
    const star = (right: number) => tips(player({ levels: { 'flags:1': result('flags:1', right, ago(1)) } })).find((r) => r.kind === 'star');
    expect(star(7)!.text).toContain('tweede ster');
    expect(star(9)!.text).toContain('derde ster');
    expect(star(8)).toBeUndefined();
    expect(star(10)).toBeUndefined();
  });

  it('knows your mix-ups, travels, journey, boss and quizzes you never tried', () => {
    const p = player({
      mixups: { 'SVK~SVN': { n: 3, ts: ago(1), s: 'flag' } },
      travel: Object.fromEntries(['DEU', 'FRA', 'ESP', 'PRT', 'ITA'].map((id) => [id, { s: 'been', ts: 1 }])) as never,
      journey: { 'europe:lesson': { best: 1, done: true } },
    });
    const by = (k: string) => tips(p).find((r) => r.kind === k);
    expect(by('mixup')!.to).toBe('/mixups?pair=SVK~SVN');
    expect(by('travel')!.to).toContain('region=custom');
    expect(by('journey')!.text).toBe('Stap 2 van 6: Op de kaart.');
    expect(by('boss')!.title).toBe('De Alpenreus');
    expect(by('new')!.text).toContain('Vlaggenquiz');
  });

  it('never shows the same quiz twice on a page, and every text is filled in', () => {
    const levels = Object.fromEntries(['flags:1', 'flags:11', 'capitals:1', 'trivia:1', 'silhouettes:1'].map((id, i) => [id, result(id, 7, ago(i))]));
    for (const tx of [nl, makeT('en')]) {
      const list = ideas(player({ levels }), atlas, tx, NOW);
      const first = list.slice(0, IDEAS_PAGE);
      expect(new Set(first.map((r) => r.kind)).size).toBe(IDEAS_PAGE);
      expect(new Set(first.map((r) => r.mode ?? r.id)).size).toBe(IDEAS_PAGE);
      expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
      for (const r of list) expect(`${r.title} ${r.text}`).not.toMatch(/[{}]|undefined|tips\.|[.!?]\./);
    }
  });
});

describe('"Voor jou" on the screen', () => {
  const wrap = (ui: JSX.Element) => render(<AtlasContextProvider value={atlas}><MemoryRouter>{ui}</MemoryRouter></AtlasContextProvider>);

  it('puts an unfinished quiz first, and its cross takes it away', () => {
    leave(free, 2, Date.now());
    wrap(<ForYou />);
    expect(screen.getByText('Je bent bij vraag 3 van 10.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Niet nu: Vlaggenquiz · Europa' }));
    expect(screen.queryByTestId('tip-resume')).toBeNull();
  });

  it('shows two cards at most; the other unfinished quizzes are behind a button', () => {
    for (const region of ['europe', 'asia', 'africa'] as const) leave({ ...free, region }, 2, Date.now());
    wrap(<ForYou />);
    const cards = () => screen.getByTestId('for-you').querySelectorAll('a').length;
    expect(cards()).toBe(2);
    fireEvent.click(screen.getByText('Alles wat nog open staat (3)'));
    expect(cards()).toBe(4);
  });

  it('"Andere tips" turns to other ideas', () => {
    useProgress.getState().replace(player());
    wrap(<ForYou />);
    const titles = () => [...screen.getByTestId('for-you').querySelectorAll('a')].map((a) => a.textContent);
    const before = titles();
    fireEvent.click(screen.getByTestId('tips-more'));
    expect(titles().some((x) => before.includes(x))).toBe(false);
  });

  it('after a quiz it proposes something else', () => {
    useProgress.getState().replace(player({ levels: { 'flags:1': result('flags:1', 5, Date.now()), 'capitals:1': result('capitals:1', 5, Date.now()) } }));
    wrap(<NextUp mode="flags" replace />);
    const links = [...screen.getByTestId('next-up').querySelectorAll('a')].map((a) => a.getAttribute('href')!);
    expect(links).toHaveLength(2);
    expect(links.some((h) => h.includes('mode=flags&'))).toBe(false);
  });
});
