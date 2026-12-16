import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Multiplayer from '@/pages/Multiplayer';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
const mock = vi.hoisted(() => ({
  user: { uid: 'me', name: 'Speler' } as { uid: string; name: string } | null,
  data: {} as Record<string, unknown>,
  create: vi.fn().mockResolvedValue('ABC234'),
  join: vi.fn().mockResolvedValue(undefined),
  advance: vi.fn().mockResolvedValue(undefined),
  submit: vi.fn().mockResolvedValue(undefined),
  leave: vi.fn().mockResolvedValue(undefined),
  rematch: null as { code: string; host: string } | null,
  startRematch: vi.fn().mockResolvedValue('XYZ234'),
}));
vi.mock('@/state/auth', () => ({
  useAuth: (s: (a: unknown) => unknown) => s({ user: mock.user }),
}));
vi.mock('@/state/multiplayer', () => ({
  useMatch: () => mock.data,
  createMatch: mock.create,
  joinMatch: mock.join,
  advanceMatch: mock.advance,
  submitMatchAnswer: mock.submit,
  submitDuelGuess: mock.submit,
  leaveMatch: mock.leave,
  setMatchReady: vi.fn().mockResolvedValue(undefined),
  publishMatchPoints: vi.fn().mockResolvedValue(undefined),
  useRematch: () => mock.rematch,
  startRematch: mock.startRematch,
}));
const atlas = loadTestAtlas();
const stamp = () => ({ toMillis: () => Date.now() });
const ui = () => (
  <MemoryRouter>
    <AtlasContextProvider value={atlas}>
      <Multiplayer />
    </AtlasContextProvider>
  </MemoryRouter>
);
beforeEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
  mock.user = { uid: 'me', name: 'Speler' };
  mock.rematch = null;
  mock.data = {
    room: {
      host: 'me',
      mode: 'mixed',
      totalRounds: 5,
      seconds: 20,
      playerCount: 2,
      status: 'lobby',
      phase: 'lobby',
      round: -1,
      createdAt: stamp(),
      updatedAt: stamp(),
    },
    players: [
      { uid: 'me', name: 'Speler', ready: true, active: true, lastAnswer: -1 },
      { uid: 'bob', name: 'Bob', ready: true, active: true, lastAnswer: -1 },
    ],
    rounds: [],
    answers: {},
    livePoints: {},
    ownAnswer: null,
    loading: false,
    error: null,
    retry: vi.fn(),
  };
});
describe('multiplayer screens', () => {
  it('creates a single-country duel and lets a player keep guessing after a private clue', async () => {
    mock.data = { ...mock.data,
      room: { host: 'bob', mode: 'hot-cold', status: 'playing', phase: 'question', seconds: 90, round: 0, totalRounds: 1 },
      rounds: [{ index: 0, kind: 'hot-cold', correct: null, options: [], startedAt: stamp(), prompt: { nl: 'Welk land?' } }],
      ownAnswer: { uid: 'me', guesses: [parseInt('BEL', 36)], clues: [{ km: 200, deg: 0, dir: 'N' }], submittedAt: stamp() },
    };
    render(ui());
    fireEvent.click(screen.getByRole('radio', { name: /Warmer of kouder/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Kamer maken' }));
    const box = await screen.findByPlaceholderText('Gok een land…');
    expect(mock.create).toHaveBeenCalledWith('Speler', 'hot-cold', 1, atlas.playable, undefined, 90, false);
    expect(screen.getByText('200 km')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'Nederland' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(mock.submit).toHaveBeenCalledWith('ABC234', 0, 'NLD'));
  });
  it('requires an account', () => {
    mock.user = null;
    render(ui());
    expect(screen.getByRole('link', { name: 'Inloggen' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });
  it('creates a lobby and allows only the ready host to start', async () => {
    render(ui());
    fireEvent.click(screen.getByRole('button', { name: 'Kamer maken' }));
    await waitFor(() =>
      expect(mock.create).toHaveBeenCalledWith(
        'Speler',
        'mixed',
        5,
        atlas.playable,
        undefined,
        20,
        false,
      ),
    );
    const start = await screen.findByRole('button', {
      name: 'Wedstrijd starten',
    });
    expect(start).not.toBeDisabled();
    fireEvent.click(start);
    await waitFor(() =>
      expect(mock.advance).toHaveBeenCalledWith('ABC234', -1, 'lobby'),
    );
  });
  it('shows and updates points above the question while players answer', async () => {
    mock.data = {
      ...mock.data,
      room: {
        host: 'bob',
        mode: 'capitals',
        totalRounds: 5,
        seconds: 20,
        playerCount: 2,
        status: 'playing',
        phase: 'question',
        round: 0,
        createdAt: stamp(),
        updatedAt: stamp(),
      },
      rounds: [
        {
          index: 0,
          kind: 'capitals',
          country: 'NLD',
          flag: '',
          prompt: {
            nl: 'Hoofdstad van Nederland?',
            en: 'Capital of the Netherlands?',
          },
          options: [
            { nl: 'Amsterdam', en: 'Amsterdam' },
            { nl: 'Parijs', en: 'Paris' },
            { nl: 'Rome', en: 'Rome' },
            { nl: 'Berlijn', en: 'Berlin' },
          ],
          correct: null,
          startedAt: stamp(),
          revealedAt: null,
        },
      ],
      livePoints: { 0: { bob: 1375 } },
    };
    const view = render(ui());
    fireEvent.change(screen.getByLabelText('Kamercode'), {
      target: { value: 'ABC234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen' }));
    const live = await screen.findByRole('region', { name: 'Live stand' });
    expect(within(live).getByText('1.375')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'A. Amsterdam' }));
    await waitFor(() =>
      expect(mock.submit).toHaveBeenCalledWith('ABC234', 0, 0),
    );
    mock.data = {
      ...mock.data,
      livePoints: { 0: { bob: 1375, me: 1420 } },
      ownAnswer: { uid: 'me', choice: 0, submittedAt: stamp() },
    };
    view.rerender(ui());
    expect(
      within(screen.getByRole('region', { name: 'Live stand' })).getByText(
        '1.420',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'B. Parijs' })).toBeDisabled();
  });
  it('offers a rematch after a finished match and joins one another player opened', async () => {
    mock.data = {
      ...mock.data,
      room: { ...(mock.data.room as object), host: 'bob', status: 'finished', phase: 'finished', round: 4 },
    };
    mock.rematch = { code: 'XYZ234', host: 'bob' };
    render(ui());
    fireEvent.change(screen.getByLabelText('Kamercode'), { target: { value: 'ABC234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen' }));
    expect(await screen.findByText('Bob wil nog een potje spelen!')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen met nieuw potje' }));
    await waitFor(() =>
      expect(mock.startRematch).toHaveBeenCalledWith('ABC234', expect.objectContaining({ status: 'finished' }), ['me', 'bob'], 'Speler', atlas.playable),
    );
    expect(await screen.findByText('XYZ234')).toBeInTheDocument();
  });
  it('lets any player start a rematch with the same settings', async () => {
    mock.data = {
      ...mock.data,
      room: { ...(mock.data.room as object), status: 'finished', phase: 'finished', round: 4 },
    };
    render(ui());
    fireEvent.change(screen.getByLabelText('Kamercode'), { target: { value: 'ABC234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Nog een potje' }));
    await waitFor(() => expect(mock.startRematch).toHaveBeenCalled());
  });
  it('creates a co-op room when "Samen" is chosen', async () => {
    render(ui());
    fireEvent.click(screen.getByRole('button', { name: 'Samen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kamer maken' }));
    await waitFor(() => expect(mock.create).toHaveBeenCalledWith('Speler', 'mixed', 5, atlas.playable, undefined, 20, true));
  });
  it('gives every co-op player a private tip and shows the team score', async () => {
    mock.data = {
      ...mock.data,
      room: { ...(mock.data.room as object), coop: true, status: 'playing', phase: 'question', round: 0 },
      rounds: [{
        index: 0, kind: 'capitals', country: 'NLD', flag: '',
        prompt: { nl: 'Hoofdstad van Nederland?', en: 'Capital of the Netherlands?' },
        options: [{ nl: 'Amsterdam', en: 'Amsterdam' }, { nl: 'Parijs', en: 'Paris' }, { nl: 'Rome', en: 'Rome' }, { nl: 'Berlijn', en: 'Berlin' }],
        eliminate: [2, 1, 3], correct: null, startedAt: stamp(), revealedAt: null,
      }],
      livePoints: { 0: { bob: 1200 } },
    };
    render(ui());
    fireEvent.change(screen.getByLabelText('Kamercode'), { target: { value: 'ABC234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen' }));
    // players sorted by uid: bob gets tip 0 (Rome), me gets tip 1 (Parijs)
    const paris = await screen.findByRole('button', { name: /Parijs/ });
    expect(paris).toBeDisabled();
    expect(paris).toHaveAttribute('data-tip', 'true');
    expect(screen.getByRole('button', { name: /Rome/ })).not.toBeDisabled();
    expect(screen.getByText(/Jouw geheime tip: Parijs is het niet/)).toBeInTheDocument();
    expect(screen.getByTestId('coop-strip')).toHaveTextContent('1.200');
  });
  it('shows the team medal at the end of a co-op match', async () => {
    mock.data = {
      ...mock.data,
      room: { ...(mock.data.room as object), coop: true, totalRounds: 1, status: 'finished', phase: 'finished', round: 0 },
      rounds: [{
        index: 0, kind: 'capitals', country: 'NLD', flag: '', prompt: { nl: 'Hoofdstad?', en: 'Capital?' },
        options: [{ nl: 'Amsterdam', en: 'Amsterdam' }, { nl: 'Parijs', en: 'Paris' }, { nl: 'Rome', en: 'Rome' }, { nl: 'Berlijn', en: 'Berlin' }],
        correct: 0, startedAt: stamp(), revealedAt: stamp(),
      }],
      livePoints: { 0: { me: 1400, bob: 1300 } },
    };
    render(ui());
    fireEvent.change(screen.getByLabelText('Kamercode'), { target: { value: 'ABC234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen' }));
    expect(await screen.findByText('Jullie wonnen Goud!')).toBeInTheDocument();
    expect(screen.getByText('1× een perfecte teamronde')).toBeInTheDocument();
    expect(screen.queryByText(/Winnaar/)).not.toBeInTheDocument();
  });
});
