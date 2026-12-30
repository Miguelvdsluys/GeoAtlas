import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { emptyProgress, useProgress } from '@/state/progress';
import HopPage from '@/pages/Hop';
import FlagDrawPage from '@/pages/FlagDraw';
import LinesPage from '@/pages/Lines';
import ClockPage from '@/pages/Clock';
import AntipodePage from '@/pages/Antipode';
import WrappedPage, { WrappedBanner } from '@/pages/Wrapped';
import GhostRacePage from '@/pages/GhostRace';
import { TournamentBracket } from '@/components/Tournament';
import { GhostBar, GhostOutcome, loadGhost, saveGhost } from '@/components/quiz/Ghost';
import { GamesRow } from '@/components/GamesRow';
import { dayKey } from '@/lib/random';
import { hopPuzzle } from '@/lib/hop';
import { flagRound } from '@/lib/flagDraw';
import { decodeTrail } from '@/lib/ghost';
import { GEO_LINES, lineCountries } from '@/lib/lines';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.mock('@/lib/sound', () => ({ sfx: { correct: () => {}, wrong: () => {}, finish: () => {}, unlock: () => {} } }));
// the canvas globe needs a real browser
vi.mock('@/components/map/Globe', () => ({ Globe: () => <div data-testid="globe" /> }));

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const atlas = loadTestAtlas();
const wrap = (ui: JSX.Element, path = '/') => render(<AtlasContextProvider value={atlas}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></AtlasContextProvider>);
beforeEach(() => {
  cleanup();
  localStorage.clear();
  useProgress.getState().replace(emptyProgress());
});
const type = (placeholder: string, value: string) => {
  const input = screen.getByPlaceholderText(placeholder);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
};

describe('border hop page', () => {
  it('connects start and end with the shortest route and pays XP', () => {
    const p = hopPuzzle(atlas, dayKey());
    wrap(<HopPage />);
    expect(screen.getAllByText(p.start.name.nl).length).toBeGreaterThan(0);
    type('Typ een land…', 'Australië');
    expect(screen.getByText('Ver van de route', { selector: 'li span' })).toBeInTheDocument();
    for (const id of p.route) type('Typ een land…', atlas.byId.get(id)!.name.nl);
    expect(screen.getByTestId('hop-result')).toHaveTextContent(`Verbonden in ${p.route.length + 1} pogingen!`);
    const s = useProgress.getState();
    expect(s.counters['hop:solved']).toBe(1);
    expect(s.xp).toBeGreaterThan(0);
  });
});

describe('flag drawing page', () => {
  it('paints a flag, checks it and finishes a round', () => {
    const round = flagRound('flags:42');
    vi.spyOn(Date, 'now').mockReturnValue(42);
    wrap(<FlagDrawPage />);
    vi.restoreAllMocks();
    for (const f of round) {
      fireEvent.click(screen.getByTestId(`layout-${f.layout}`));
      const svg = screen.getByRole('group', { name: 'Jouw tekening' });
      f.colors.forEach((c, slot) => {
        fireEvent.click(screen.getByTestId(`color-${c}`));
        fireEvent.click(svg.querySelector(`[data-slot="${slot}"]`)!);
      });
      fireEvent.click(screen.getByTestId('flag-check'));
      expect(screen.getByRole('status')).toHaveTextContent('100% gelijk');
      fireEvent.click(screen.getByTestId('flag-next'));
    }
    expect(screen.getByTestId('flagdraw-result')).toHaveTextContent('100%');
    expect(useProgress.getState().counters['flagdraw:perfect']).toBe(5);
    expect(useProgress.getState().records['flagdraw:best']?.value).toBe(100);
  });
});

describe('follow the line page', () => {
  it('reveals the countries of a line and stores the score', () => {
    wrap(<LinesPage />);
    fireEvent.click(screen.getByTestId('line-prime'));
    expect(screen.getByTestId('lines-count')).toHaveTextContent('0/8');
    fireEvent.click(screen.getByTestId('lines-giveup'));
    expect(screen.getByTestId('lines-result')).toHaveTextContent('0 van 8 gevonden');
    expect(screen.getByText('Ghana')).toBeInTheDocument();
    expect(useProgress.getState().records['lines:prime']?.value).toBe(0);
    expect(useProgress.getState().counters['lines:done']).toBe(1);
  });
  it('makes you type the countries (a wrong one counts as a miss)', () => {
    wrap(<LinesPage />);
    fireEvent.click(screen.getByTestId('line-prime'));
    type('Typ een land op de lijn…', 'Ghana');
    expect(screen.getByTestId('lines-count')).toHaveTextContent('1/8');
    type('Typ een land op de lijn…', 'Japan');
    expect(screen.getByTestId('lines-count')).toHaveTextContent('1/8');
    expect(screen.getByText(/1 fout/)).toBeInTheDocument();
  });
  it('has every line country in the typing list', () => {
    const playable = new Set(atlas.playable.map((c) => c.id));
    for (const l of GEO_LINES) for (const id of lineCountries(l.id)) expect(playable.has(id), `${l.id}: ${id}`).toBe(true);
  });
});

describe('world clock page', () => {
  it('lists clocks and plays the clock quiz to the end', () => {
    wrap(<ClockPage />);
    expect(within(screen.getByTestId('clock-list')).getAllByRole('listitem').length).toBeGreaterThan(8);
    fireEvent.click(screen.getByTestId('clock-quiz'));
    for (let i = 0; i < 10; i++) {
      const opts = screen.getAllByRole('button').filter((b) => b.className.includes('card'));
      fireEvent.click(opts[0]);
      fireEvent.click(screen.getByTestId('clock-next'));
    }
    expect(screen.getByTestId('clock-result')).toHaveTextContent(/van de 10 goed/);
    expect(useProgress.getState().counters['clock:quiz']).toBe(1);
  });
});

describe('antipode page', () => {
  it('starts in Amsterdam and ends near New Zealand, Madrid lands in New Zealand', () => {
    wrap(<AntipodePage />);
    expect(screen.getByTestId('antipode-info')).toHaveTextContent('de Grote Oceaan');
    expect(screen.getByTestId('antipode-info')).toHaveTextContent('Nieuw-Zeeland');
    fireEvent.click(screen.getByRole('button', { name: 'Madrid' }));
    expect(within(screen.getByTestId('antipode-info')).getAllByText('Nieuw-Zeeland').length).toBeGreaterThan(0);
  });
  it('switches to a globe and remembers it', () => {
    wrap(<AntipodePage />);
    fireEvent.click(screen.getByTestId('antipode-globe'));
    expect(screen.getByTestId('globe')).toBeInTheDocument();
    expect(screen.getByTestId('antipode-flip')).toHaveTextContent('Naar de andere kant');
    expect(localStorage.getItem('geoatlas-antipode-view')).toBe('globe');
  });
});

describe('year in review', () => {
  it('asks you to guess, reveals the answers and shares at the end', async () => {
    useProgress.setState({ activity: { '2026-03-02': { xp: 300, answers: 20, correct: 15, ms: 60000, quizzes: 2, minutes: 10 }, '2026-03-03': { xp: 50, answers: 5, correct: 5, ms: 1, quizzes: 1, minutes: 2 } } });
    wrap(<WrappedPage />, '/wrapped?year=2026');
    expect(screen.getByTestId('wrapped-intro')).toHaveTextContent('Jouw 2026 in GeoAtlas');
    // opening it moves the overview from the dashboard to the profile
    expect(useProgress.getState().counters['wrapped:seen:2026']).toBe(1);
    const next = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Volgende' })); });
    await next();
    expect(await screen.findByTestId('wrapped-days')).toHaveTextContent('Hoeveel dagen');
    fireEvent.click(screen.getAllByTestId('wrapped-option').find((b) => b.textContent === '2 dagen')!);
    expect(screen.getByTestId('wrapped-reveal')).toHaveTextContent('Goed geraden!');
    await next();
    await screen.findByTestId('wrapped-time');
    await next();
    fireEvent.click(await screen.findByTestId('wrapped-month-3'));
    expect(screen.getByTestId('wrapped-months')).toHaveTextContent('Ja! Dat was je topmaand.');
    for (let i = 0; i < 12 && !screen.queryByTestId('wrapped-share'); i++) {
      if (screen.queryByTestId('wrapped-persona-card')) fireEvent.click(screen.getByTestId('wrapped-persona-card'));
      await next();
      await new Promise((r) => setTimeout(r, 450));
    }
    expect(await screen.findByTestId('wrapped-share')).toBeInTheDocument();
  });
  it('leaves the dashboard once opened, but stays on the profile', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T12:00:00'));
    useProgress.setState({ activity: { '2026-03-02': { xp: 1, answers: 1, correct: 1, ms: 1, quizzes: 0, minutes: 1 } } });
    wrap(<WrappedBanner />);
    expect(screen.getByTestId('wrapped-banner')).toBeInTheDocument();
    cleanup();
    act(() => useProgress.getState().bumpCounter('wrapped:seen:2026'));
    wrap(<WrappedBanner />);
    expect(screen.queryByTestId('wrapped-banner')).toBeNull();
    cleanup();
    wrap(<WrappedBanner always />);
    expect(screen.getByTestId('wrapped-banner')).toHaveTextContent('Jouw jaaroverzicht 2026');
    vi.useRealTimers();
  });
});

describe('friends features when signed out', () => {
  it('explains how to join the tournament and the ghost race', () => {
    wrap(<><TournamentBracket /><GhostRacePage /></>);
    expect(screen.getAllByText('Log in en voeg vrienden toe om hun scores te zien.').length).toBe(2);
  });
  it('shows the new games in the games row (Vlag tekenen stands with the flag quizzes)', () => {
    wrap(<GamesRow />);
    for (const name of ['Volg de lijn', 'Spookrace', 'Grenshoppen', 'Wereldklok', 'Recht door de aarde']) expect(screen.getByText(name)).toBeInTheDocument();
  });
});

describe('ghost on screen', () => {
  it('keeps the chosen ghost for its level only', () => {
    saveGhost('flags:2', { uid: 'u1', name: 'Sam', trail: '1.10,0.25' });
    expect(loadGhost({ level: 'flags:2', ghost: 'u1' })?.trail).toHaveLength(2);
    expect(loadGhost({ level: 'flags:3', ghost: 'u1' })).toBeNull();
    expect(loadGhost({ level: 'flags:2', ghost: 'u2' })).toBeNull();
  });
  it('shows the race and its outcome', () => {
    const ghost = { uid: 'u1', name: 'Sam', trail: decodeTrail('1.10,1.25') };
    wrap(<><GhostBar ghost={ghost} startTs={Date.now() - 1500} mine={[{ r: { correct: true } }]} total={2} /><GhostOutcome ghost={ghost} mine={decodeTrail('1.8,1.20')} /></>);
    expect(screen.getByTestId('ghost-bar')).toHaveTextContent('Tegen de geest van Sam');
    expect(screen.getByTestId('ghost-outcome')).toHaveTextContent('Je hebt de geest van Sam verslagen!');
    expect(useProgress.getState().counters['ghost:won']).toBe(1);
  });
});
