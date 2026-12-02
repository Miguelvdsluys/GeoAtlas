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
  leaveMatch: mock.leave,
  setMatchReady: vi.fn().mockResolvedValue(undefined),
  publishMatchPoints: vi.fn().mockResolvedValue(undefined),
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
});
