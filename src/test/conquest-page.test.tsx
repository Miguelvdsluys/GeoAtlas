import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Conquest from '@/pages/Conquest';
import { ConquestCard } from '@/components/conquest/ConquestCard';
import { AtlasContextProvider } from '@/data/atlas';
import { useConquestList } from '@/state/conquestList';
import { useProgress } from '@/state/progress';
import { conquestWins } from '@/lib/conquest';
import type { ConquestGame, ConquestLand, ConquestPlayer } from '@/lib/conquest';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
const mock = vi.hoisted(() => ({
  players: [] as unknown[], lands: [] as unknown[],
  start: vi.fn(), join: vi.fn().mockResolvedValue(undefined), leave: vi.fn().mockResolvedValue(undefined), attack: vi.fn(), finish: vi.fn(),
}));
vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: { uid: 'me' } }) }));
vi.mock('@/state/social', () => ({
  useSocialData: () => ({
    loading: false, error: null, profile: { name: 'Atlas', active: true },
    requests: [{ id: '1', from: 'me', to: 'sam', status: 'accepted' }, { id: '2', from: 'eve', to: 'me', status: 'pending' }],
    people: { sam: { profile: { name: 'Sam', active: true } }, eve: { profile: { name: 'Eve', active: true } } },
  }),
}));
vi.mock('@/state/conquest', () => ({
  useConquestGame: () => ({ players: mock.players, lands: mock.lands, error: false }),
  startConquest: mock.start, joinConquest: mock.join, leaveConquest: mock.leave, startAttack: mock.attack, finishAttack: mock.finish, inviteToConquest: vi.fn().mockResolvedValue([]),
}));

const game = (o: Partial<ConquestGame> = {}): ConquestGame => ({ id: 'g1', host: 'sam', hostName: 'Sam', members: ['sam', 'me'], joined: ['sam', 'me'], startedAt: Date.now() - 1000, questions: 10, ...o });
const player = (uid: string, name: string, o: Partial<ConquestPlayer> = {}): ConquestPlayer => ({ uid, name, day: 0, used: 0, land: '', ...o });
const land = (id: string, owner: string, o: Partial<ConquestLand> = {}): ConquestLand => ({ id, owner, from: '', correct: 8, ms: 30000, takes: 1, at: Date.now() - 500, ...o });
const mount = (games: ConquestGame[]) => {
  useConquestList.setState({ status: 'ready', games });
  return render(<MemoryRouter><AtlasContextProvider value={atlas}><Conquest /><ConquestCard /></AtlasContextProvider></MemoryRouter>);
};
const choose = (name: string) => { const box = screen.getByPlaceholderText('Zoek een land'); fireEvent.change(box, { target: { value: name } }); fireEvent.keyDown(box, { key: 'Enter' }); };

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  mock.players = [player('me', 'Atlas', { used: 3 }), player('sam', 'Sam')];
  mock.lands = [];
});

describe('conquer the world page', () => {
  it('starts a game with accepted friends only', async () => {
    mock.start.mockResolvedValue({ id: 'g1', failed: [] });
    mount([]);
    expect(screen.queryByRole('button', { name: 'Eve' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Spel starten' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Sam' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spel starten' }));
    await waitFor(() => expect(mock.start).toHaveBeenCalledWith('Atlas', ['sam']));
  });
  it('asks before joining and lets you decline', async () => {
    mount([game({ joined: ['sam'] })]);
    expect(screen.getByTestId('conquest-card')).toHaveTextContent('Sam nodigt je uit');
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen' }));
    await waitFor(() => expect(mock.join).toHaveBeenCalledWith('g1', 'Atlas'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Nee, bedankt' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Nee, bedankt' }));
    await waitFor(() => expect(mock.leave).toHaveBeenCalled());
  });
  it('shows what it takes to win a country, and tells which ones were taken from you', () => {
    localStorage.setItem('geoatlas-conquest-visit:g1', String(Date.now() - 60000));
    mock.lands = [land('ITA', 'sam', { from: 'me' }), land('FRA', 'sam', { correct: 10 }), land('ESP', 'me')];
    mount([game()]);
    expect(screen.getByTestId('conquest-lost')).toHaveTextContent('Afgepakt sinds je vorige bezoek: Italië (Sam)');
    expect(screen.getByTestId('conquest-standings')).toHaveTextContent('Sam2 landen');
    expect(screen.getByTestId('conquest-attacks')).toHaveTextContent('7 van 10');
    choose('Frankrijk');
    expect(screen.getByTestId('conquest-land')).toHaveTextContent('Haal alle 10 goed in minder dan 30 s.');
    choose('Italië');
    expect(screen.getByTestId('conquest-land')).toHaveTextContent('Haal meer dan 8 goed, of 8 in minder dan 30 s.');
    choose('Spanje');
    expect(screen.getByTestId('conquest-attack')).toHaveTextContent('Verdediging versterken');
    choose('Peru');
    expect(screen.getByTestId('conquest-land')).toHaveTextContent('Haal minstens 7 van de 10 goed.');
    cleanup();
    mount([game({ questions: 5 })]); // a week that started with five questions
    choose('Peru');
    expect(screen.getByTestId('conquest-land')).toHaveTextContent('Haal minstens 3 van de 5 goed.');
  });
  it('has no attacks left after ten, and announces the winner after a week', () => {
    mock.players = [player('me', 'Atlas', { used: 10 }), player('sam', 'Sam')];
    mock.lands = [land('ITA', 'sam')];
    mount([game()]);
    choose('Peru');
    expect(screen.getByTestId('conquest-attack')).toBeDisabled();
    expect(mock.attack).not.toHaveBeenCalled();
    cleanup();
    mount([game({ startedAt: Date.now() - 7.5 * 86_400_000 })]);
    expect(screen.getByTestId('conquest-outcome')).toHaveTextContent('Sam heeft de wereld veroverd!');
    choose('Peru');
    expect(screen.queryByTestId('conquest-attack')).toBeNull();
    expect(conquestWins(useProgress.getState().counters)).toBe(0);
  });
  it('counts a won game once, and only when a friend played along', () => {
    useProgress.getState().reset();
    const over = { startedAt: Date.now() - 7.5 * 86_400_000 };
    const wins = () => conquestWins(useProgress.getState().counters);
    mock.lands = [land('ITA', 'me')];
    mount([game()]); // still running
    expect(wins()).toBe(0);
    cleanup();
    mount([game(over)]); // Sam never attacked
    expect(wins()).toBe(0);
    cleanup();
    mock.players = [player('me', 'Atlas', { used: 3 }), player('sam', 'Sam', { used: 1 })];
    mount([game(over)]);
    expect(wins()).toBe(1);
    cleanup();
    mount([game(over)]);
    expect(wins()).toBe(1);
  });
});
