import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentType } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { GAME_RESUME_STORE, clearGame, freeKey, listGames, loadGame, openGame, saveGame } from '@/lib/gameResume';
import { gameLevels } from '@/lib/gameLevels';
import { historyRound, openHistory, packHistory } from '@/lib/history';
import { OLD_FLAG_GAMES, oldFlagRound, openOldFlag, packOldFlag } from '@/lib/oldFlags';
import { seeded } from '@/lib/random';
import { ideas, unfinished } from '@/lib/recommend';
import { nl } from '@/i18n/nl';
import { emptyProgress, useProgress } from '@/state/progress';
import { runBackHandlers } from '@/hooks/useBackHandler';
import OldFlags from '@/pages/OldFlags';
import TimeTravel from '@/pages/TimeTravel';
import DrawCountry from '@/pages/DrawCountry';
import Regions from '@/pages/Regions';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public/${String(url).replace(/^.*?data\//, 'data/')}`, 'utf8')) }));
const atlas = loadTestAtlas();
const DAY = 86400000;
const tx = { t: (k: string, v?: Record<string, unknown>) => ((nl as Record<string, string>)[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v?.[x])), lang: 'nl', name: (c?: { name: { nl: string } }) => c?.name.nl ?? '', continent: () => '' } as never;
const open = (Page: ComponentType, at: string) => render(<AtlasContextProvider value={atlas}><MemoryRouter initialEntries={[at]}><Page /></MemoryRouter></AtlasContextProvider>);
const xp = () => useProgress.getState().xp;
beforeEach(() => { cleanup(); localStorage.removeItem(GAME_RESUME_STORE); useProgress.getState().replace(emptyProgress()); });

const answerFlag = (right: boolean) => {
  fireEvent.click(document.querySelectorAll<HTMLButtonElement>(right ? '[data-right]' : 'button:not([data-right])[class*="border-2"]')[0]);
};

describe('a game with its own page that is left halfway', () => {
  it('writes every question down and back, with the answers in the same order', () => {
    for (let i = 0; i < 20; i++) {
      for (const g of ['mix', 'states', 'names'] as const) { const r = historyRound(g, seeded(`${g}${i}`)); expect(r.map(packHistory).map(openHistory)).toEqual(r); }
      for (const g of OLD_FLAG_GAMES) { const r = oldFlagRound(atlas, g, seeded(`${g}${i}`)); expect(r.map(packOldFlag).map(openOldFlag)).toEqual(r); }
    }
  });

  it('is kept for a week, and only while there is something to continue', () => {
    const s = { key: 'history:1', ts: 1000, round: ['a', 'b'], given: [1] };
    saveGame(s);
    expect(loadGame(s.key, 1000 + 6 * DAY)).toEqual(s);
    expect(loadGame(s.key, 1000 + 7 * DAY)).toBeNull();
    saveGame({ ...s, key: 'draw:1', ts: 1000 + 8 * DAY });
    expect(Object.keys(JSON.parse(localStorage.getItem(GAME_RESUME_STORE)!))).toEqual(['draw:1']);
    clearGame('draw:1');
    expect(localStorage.getItem(GAME_RESUME_STORE)).toBeNull();
  });

  it('Oude vlaggen: a level goes on at the next question, in the same order, and counts once', async () => {
    const def = gameLevels('old-flags')[0];
    const view = open(OldFlags, `/old-flags?level=${def.id}`);
    fireEvent.click(await screen.findByTestId('level-start'));
    answerFlag(true);
    fireEvent.click(screen.getByTestId('old-flags-next'));
    answerFlag(false);
    const round = loadGame(def.id)!.round;
    fireEvent.click(screen.getByTestId('old-flags-stop'));
    expect(screen.getByText(/2 van de 8 vragen/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('leave-later'));
    expect(screen.getByTestId(`level-${def.id}`).textContent).toContain('Verder bij vraag 3 van 8');
    expect(useProgress.getState().levels?.[def.id]).toBeUndefined();
    expect(xp()).toBe(0);
    view.unmount();

    open(OldFlags, openGame(def.id)!.to);
    expect(screen.getByText('Je gaat verder bij vraag 3')).toBeTruthy();
    expect(loadGame(def.id)!.round).toEqual(round);
    for (let i = 2; i < 8; i++) { answerFlag(true); fireEvent.click(screen.getByTestId('old-flags-next')); }
    expect(screen.getByTestId('old-flags-result').textContent).toContain('88%');
    expect(useProgress.getState().levels?.[def.id]?.best).toBe(0.88);
    expect(useProgress.getState().counters['oldflags:rounds']).toBe(1);
    expect(loadGame(def.id)).toBeNull();
    // again: a new attempt from the first question
    fireEvent.click(screen.getByTestId('play-again'));
    expect(screen.getByText('1/8')).toBeTruthy();
  });

  it('finishing early counts what was not answered as wrong in a level, and never makes a record in free play', async () => {
    const def = gameLevels('old-flags')[0];
    open(OldFlags, `/old-flags?level=${def.id}`);
    fireEvent.click(await screen.findByTestId('level-start'));
    answerFlag(true);
    fireEvent.click(screen.getByTestId('old-flags-stop'));
    fireEvent.click(screen.getByTestId('leave-finish'));
    expect(screen.getByTestId('old-flags-result').textContent).toContain('13%');
    expect(useProgress.getState().levels?.[def.id]?.stars).toBe(0);
    expect(loadGame(def.id)).toBeNull();
    cleanup();
    open(OldFlags, '/old-flags?view=free');
    fireEvent.click(screen.getByTestId('old-flags-pick'));
    answerFlag(true);
    fireEvent.click(screen.getByTestId('old-flags-stop'));
    fireEvent.click(screen.getByTestId('leave-finish'));
    expect(screen.getByTestId('old-flags-result')).toBeTruthy();
    expect(useProgress.getState().records['oldflags:best:pick']).toBeUndefined();
  });

  it('Tijdreis: free play goes on after the back button of the phone, with the countries you had tapped', async () => {
    const key = freeKey('history', 'states');
    saveGame({ key, ts: Date.now(), round: ['map:ussr', 'map:kalmar', 'map:uar'], given: [{ score: 1, text: '' }], draft: ['SWE', 'NOR'] });
    open(TimeTravel, '/time-travel?view=free');
    expect(screen.getByTestId('history-states').textContent).toContain('Verder bij vraag 2 van 3');
    fireEvent.click(screen.getByTestId('history-states'));
    expect(await screen.findByText(/Je gaat verder bij vraag 2/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('history-check'));
    expect(loadGame(key)!.given).toHaveLength(2);
    await waitFor(() => expect(runBackHandlers()).toBe(true));
    expect(await screen.findByTestId('history-states')).toBeTruthy();
    expect(loadGame(key)!.given).toHaveLength(2);
  });

  it('Teken het land: keeps the drawings and the sheet you were busy with', async () => {
    const key = freeKey('draw', 'easy'), ring = [[10, 10], [200, 10], [200, 200], [10, 200]];
    saveGame({ key, ts: Date.now(), round: ['ITA', 'FRA'], given: [{ score: 0.5, drawing: [ring] }], draft: [ring] });
    open(DrawCountry, openGame(key)!.to);
    expect(screen.getByTestId('draw-question').getAttribute('data-id')).toBe('FRA');
    fireEvent.click(screen.getByTestId('draw-check'));
    fireEvent.click(screen.getByTestId('draw-next'));
    expect(screen.getByTestId('draw-result').textContent).toContain('%');
    expect(useProgress.getState().counters['draw:rounds']).toBe(1);
    expect(loadGame(key)).toBeNull();
  });

  it('Provincies en staten: a level, a whole country and a round with your mistakes each have their own place', async () => {
    saveGame({ key: freeKey('regions', 'NLD:name:all'), ts: Date.now(), round: ['Friesland', 'Drenthe', 'Zeeland'], given: [true] });
    saveGame({ key: freeKey('regions', 'NLD:name:missed'), ts: Date.now(), round: ['Utrecht', 'Limburg', 'Zeeland'], given: [true, false] });
    saveGame({ key: 'regions:9', ts: Date.now(), round: ['Flevoland', 'Groningen'], given: [true] });
    open(Regions, openGame(freeKey('regions', 'NLD:name:all'))!.to);
    expect(await screen.findByText('Je gaat verder bij vraag 2')).toBeTruthy();
    fireEvent.click(screen.getByText('Weet ik niet'));
    expect(screen.getByTestId('region-feedback').textContent).toContain('Drenthe');
    fireEvent.click(screen.getByTestId('region-stop'));
    fireEvent.click(screen.getByTestId('leave-later'));
    expect(screen.getByTestId('region-game-name').textContent).toContain('Verder bij vraag 3 van 3');
    fireEvent.click(screen.getByTestId('region-missed-name'));
    expect(await screen.findByText('Je gaat verder bij vraag 3')).toBeTruthy();
    cleanup();
    open(Regions, openGame('regions:9')!.to);
    expect(await screen.findByText('Je gaat verder bij vraag 2')).toBeTruthy();
  });

  it('a question that no longer exists starts a new round instead of a broken page', () => {
    saveGame({ key: freeKey('old-flags', 'pick'), ts: Date.now(), round: ['old:XXX-1:A|B|C|D', 'old:YYY-1:A|B|C|D'], given: [{ ok: true, key: '', said: '' }] });
    open(OldFlags, '/old-flags?view=free&go=pick');
    expect(screen.getByText('1/10')).toBeTruthy();
  });

  it('is shown in "Voor jou", and then not suggested as something new as well', () => {
    useProgress.getState().setLevel('history:1', 0.9);
    const now = Date.now(), base = { ts: now, round: ['a', 'b', 'c', 'd'], given: [1] };
    saveGame({ ...base, key: 'history:2' });
    saveGame({ ...base, key: freeKey('draw', 'easy'), ts: now - 6 * DAY });
    saveGame({ ...base, key: freeKey('regions', 'NLD:find:short'), ts: now - 5 });
    const p = useProgress.getState();
    const list = unfinished(p, atlas, tx, now, {});
    expect(list.map((r) => [r.title, r.to])).toEqual([
      ['Tijdreis · Level 2', '/time-travel?go=history:2'],
      [`${nl['regions.title']} · Nederland`, '/regions?c=NLD&go=find:short'],
      [`${nl['draw.title']} · ${nl['draw.level.easy']}`, '/draw-country?view=free&go=easy'],
    ]);
    expect(list[0].text).toBe('Je bent bij vraag 2 van 4.');
    expect(list[2].text).not.toBe('Je bent bij vraag 2 van 4.');
    const more = ideas(p, atlas, tx, now, {}, list).map((r) => r.to);
    for (const to of ['/time-travel?level=history:2', '/draw-country', '/regions']) expect(more).not.toContain(to);
  });

  it('goes with the rest when you wipe your progress', () => {
    saveGame({ key: 'history:2', ts: Date.now(), round: ['a', 'b'], given: [1] });
    useProgress.getState().reset();
    expect(listGames()).toEqual([]);
  });
});
