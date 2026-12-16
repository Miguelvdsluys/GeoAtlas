import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import League from '@/pages/League';
import Friends from '@/pages/Friends';
import { emptyProgress, useProgress } from '@/state/progress';
import { socialDetail, socialStats } from '@/lib/social';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
const atlas = loadTestAtlas();
// recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
const mock = vi.hoisted(() => ({
  user: null as null | { uid: string },
  profile: null as null | { name: string; active: boolean },
  requests: [] as {
    id: string;
    from: string;
    to: string;
    status: 'pending' | 'accepted';
  }[],
  people: {} as Record<string, unknown>,
  save: vi.fn().mockResolvedValue(undefined),
  send: vi.fn().mockResolvedValue(undefined),
  accept: vi.fn().mockResolvedValue(undefined),
  remove: vi.fn().mockResolvedValue(undefined),
  challenges: [] as unknown[],
  deleteChallenge: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/state/auth', () => ({
  useAuth: (select: (s: unknown) => unknown) => select({ user: mock.user }),
}));
vi.mock('@/state/social', () => ({
  useSocialData: () => ({
    profile: mock.profile,
    requests: mock.requests,
    people: mock.people,
    error: null,
    loading: false,
  }),
  saveSocialProfile: mock.save,
  sendFriendRequest: mock.send,
  acceptFriendRequest: mock.accept,
  removeFriendship: mock.remove,
  publishSocialStats: vi.fn().mockResolvedValue(undefined),
  stopSharing: vi.fn().mockResolvedValue(undefined),
  watchChallenges: (_uid: string, cb: (l: unknown[]) => void) => { cb(mock.challenges); return () => {}; },
  deleteChallenge: mock.deleteChallenge,
}));
beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  useProgress.getState().replace(emptyProgress());
  mock.user = { uid: 'me' };
  mock.profile = { name: 'Atlas', active: true };
  mock.requests = [];
  mock.people = {};
  mock.challenges = [];
});
const mount = () =>
  render(
    <MemoryRouter>
      <AtlasContextProvider value={atlas}>
        <Friends />
      </AtlasContextProvider>
    </MemoryRouter>,
  );
describe('friends page', () => {
  it('shows only accepted friends and avoids stale divisions in the weekly standings', () => {
    const stats = socialStats(emptyProgress());
    for (const id of ['Alice', 'Bob', 'Eve']) {
      mock.requests.push({ id, from: 'me', to: id, status: id === 'Eve' ? 'pending' : 'accepted' });
      mock.people[id] = { profile: { active: true, name: id }, stats: {
        ...stats, week: id === 'Bob' ? '2021-01-04' : stats.week, weekXp: 480, division: 1,
      } };
    }
    render(<MemoryRouter><League /></MemoryRouter>);
    expect(screen.getByText('Alice').closest('li')).toHaveTextContent('Zilveren divisie');
    expect(screen.getByText('Alice').closest('li')).toHaveTextContent('480 XP');
    expect(screen.getByText('Bob').closest('li')).toHaveTextContent('Nog geen divisie gedeeld');
    expect(screen.queryByText('Eve')).toBeNull();
    expect(screen.getByText('Nog 300 XP voor de volgende divisie.')).toBeInTheDocument();
  });
  it('lists challenges: play one you received, see who won one you sent', async () => {
    mock.challenges = [
      { id: 'c1', from: 'alice', to: 'me', fromName: 'Alice', toName: 'Atlas', quiz: 'mode=flags&count=10&seed=c:x', fromCorrect: 7, fromTotal: 10, fromScore: 70, fromMs: 30000, createdAt: Date.now() },
      { id: 'c2', from: 'me', to: 'bob', fromName: 'Atlas', toName: 'Bob', quiz: 'mode=capitals&count=10&seed=c:y', fromCorrect: 9, fromTotal: 10, fromScore: 90, fromMs: 30000, toCorrect: 6, toTotal: 10, toScore: 60, toMs: 20000, createdAt: Date.now() - 1000 },
    ];
    mount();
    expect(screen.getByText('Alice daagt je uit')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Spelen' })).toHaveAttribute('href', '/quizzes?mode=flags&count=10&seed=c:x&challenge=c1&start=1');
    expect(screen.getByText('Jij tegen Bob')).toBeInTheDocument();
    expect(screen.getByText(/Gewonnen · 9\/10 – 6\/10/)).toBeInTheDocument();
  });
  it('requires sign-in rather than showing a fake leaderboard', () => {
    mock.user = null;
    mount();
    expect(screen.getByRole('link', { name: 'Inloggen' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(screen.queryByText('Jullie ranglijst')).not.toBeInTheDocument();
  });
  it('requires explicit opt-in with a player name', async () => {
    mock.profile = null;
    mount();
    fireEvent.change(screen.getByLabelText('Spelersnaam (2–40 tekens)'), {
      target: { value: 'Wereldreiziger' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Delen met vrienden inschakelen' }),
    );
    await waitFor(() =>
      expect(mock.save).toHaveBeenCalledWith('Wereldreiziger'),
    );
  });
  it('sends a friend code and allows the recipient to accept a request', async () => {
    mock.requests = [
      { id: 'alice~me', from: 'alice', to: 'me', status: 'pending' },
    ];
    mock.people = { alice: { profile: { name: 'Alice', active: true } } };
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Accepteren' }));
    await waitFor(() => expect(mock.accept).toHaveBeenCalledWith('alice~me'));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Verzoek sturen' }),
      ).not.toBeDisabled(),
    );
    fireEvent.change(screen.getByLabelText('Vriendencode van je vriend'), {
      target: { value: 'GA-bob' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verzoek sturen' }));
    await waitFor(() => expect(mock.send).toHaveBeenCalledWith('GA-bob'));
  });
  it('shows accepted friends and requires confirmation before removal', async () => {
    mock.requests = [
      { id: 'alice~me', from: 'alice', to: 'me', status: 'accepted' },
    ];
    mock.people = {
      alice: {
        profile: { name: 'Alice', active: true },
        stats: socialStats(emptyProgress()),
      },
    };
    mount();
    expect(screen.getAllByText('Alice').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Vriend verwijderen' }));
    expect(mock.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));
    await waitFor(() => expect(mock.remove).toHaveBeenCalledWith('alice~me'));
  });
  it('compares your statistics with a friend', async () => {
    useProgress.setState({ xp: 500, counters: { quizzes: 4 } } as never);
    const friend = { ...emptyProgress(), xp: 2000, counters: { quizzes: 9 } };
    mock.requests = [{ id: 'alice~me', from: 'alice', to: 'me', status: 'accepted' }];
    mock.people = {
      alice: {
        profile: { name: 'Alice', active: true },
        stats: socialStats(friend as never),
        detail: socialDetail(friend as never, atlas),
      },
    };
    mount();
    fireEvent.click(screen.getAllByRole('button', { name: /Alice/ })[0]);
    expect(await screen.findByRole('list', { name: 'Onderlinge vergelijking' })).toBeInTheDocument();
    expect(screen.getByText('Alice staat voor')).toBeInTheDocument();
    expect(screen.getByText('Kennis per werelddeel')).toBeInTheDocument();
  });
});
