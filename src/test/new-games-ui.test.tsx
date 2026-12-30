import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { geoPath } from 'd3-geo';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { emptyProgress, useProgress } from '@/state/progress';
import Party from '@/pages/Party';
import Detective from '@/pages/Detective';
import Travels from '@/pages/Travels';
import PuzzlePage from '@/pages/Puzzle';
import { BossHud, BossList, BossOutcome } from '@/components/quiz/Boss';
import { CountryPanel } from '@/components/CountryPanel';
import { BOSSES } from '@/lib/bosses';
import { caseFor, caseWeek } from '@/lib/detective';
import { dayKey } from '@/lib/random';
import { focusGeometry } from '@/lib/mapUtil';
import { pieceAnchor, puzzleProjection } from '@/lib/puzzle';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.mock('@/lib/sound', () => ({ sfx: { correct: () => {}, wrong: () => {}, finish: () => {} } }));

// jsdom has no ResizeObserver (used by the world map)
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const atlas = loadTestAtlas();
const wrap = (ui: JSX.Element) => render(<AtlasContextProvider value={atlas}><MemoryRouter>{ui}</MemoryRouter></AtlasContextProvider>);
beforeEach(() => {
  cleanup();
  localStorage.clear();
  useProgress.getState().replace(emptyProgress());
});

describe('bosses on screen', () => {
  it('lists the bosses with only the first one open', () => {
    const onStart = vi.fn();
    wrap(<BossList onStart={onStart} />);
    expect(screen.getByTestId(`boss-${BOSSES[1].id}`)).toBeDisabled();
    fireEvent.click(screen.getByTestId(`boss-${BOSSES[0].id}`));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ boss: BOSSES[0].id, region: 'europe', mode: 'master' }));
  });
  it('shows the health bar and the outcome with the next boss', () => {
    wrap(<><BossHud boss={BOSSES[0]} hp={4} hit={{ dmg: 2, crit: true, key: 1 }} /><BossOutcome result={{ id: BOSSES[0].id, won: true, first: true, hearts: 2, hp: 0, xp: 170 }} onPlay={vi.fn()} /></>);
    expect(screen.getByRole('meter', { name: 'Levensbalk van de baas' })).toHaveAttribute('aria-valuenow', '4');
    expect(screen.getByText('Voltreffer!')).toBeInTheDocument();
    expect(screen.getByText('De Alpenreus is verslagen!')).toBeInTheDocument();
    expect(screen.getByTestId('next-boss')).toBeInTheDocument();
  });
});

describe('party mode', () => {
  it('passes the phone around and ends with a winner', () => {
    wrap(<Party />);
    fireEvent.change(screen.getByLabelText('Speler 1'), { target: { value: 'Lisa' } });
    fireEvent.change(screen.getByLabelText('Speler 2'), { target: { value: 'Tom' } });
    fireEvent.click(screen.getByRole('button', { name: /^1 \(5 vragen/ }));
    fireEvent.click(screen.getByTestId('party-start'));
    for (const name of ['Lisa', 'Tom']) {
      expect(within(screen.getByTestId('party-handoff')).getByText(name)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('party-go'));
      for (let i = 0; i < 5; i++) {
        const q = screen.getByTestId('party-question');
        // the last question of a mixed turn is an estimate
        if (i === 4) { fireEvent.change(within(q).getByTestId('estimate-range'), { target: { value: '700' } }); fireEvent.click(within(q).getByTestId('estimate-submit')); expect(within(q).getByTestId('estimate-result')).toBeInTheDocument(); }
        else fireEvent.click(within(q).getAllByRole('button').find((b) => /^A\./.test(b.textContent ?? ''))!);
        fireEvent.click(screen.getByTestId('party-next'));
      }
      expect(screen.getByTestId('party-turn-end')).toHaveTextContent(name);
      fireEvent.click(screen.getByTestId('party-next-player'));
    }
    expect(screen.getByTestId('party-final')).toHaveTextContent(/wint!/);
    expect(useProgress.getState().counters['party:played']).toBe(1);
  });
});

describe('detective case', () => {
  it('opens clues, gives a distance for a wrong guess and moves on after the right one', () => {
    const dc = caseFor(atlas, caseWeek(dayKey()));
    const target = atlas.byId.get(dc.stops[0].country)!;
    const wrong = atlas.playable.find((c) => c.id !== target.id && c.name.nl.length > 4)!;
    wrap(<Detective />);
    const stop = screen.getByTestId('detective-stop');
    expect(within(stop).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByTestId('detective-clue'));
    expect(within(screen.getByTestId('detective-stop')).getAllByRole('listitem')).toHaveLength(3);
    const input = screen.getByPlaceholderText('Waar is de dief nu?');
    fireEvent.change(input, { target: { value: wrong.name.nl } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText(wrong.name.nl)).toBeInTheDocument();
    expect(screen.getByText(/km$/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: target.name.nl } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('status')).toHaveTextContent(`Gevonden! De dief was in ${target.name.nl}`);
    expect(screen.getByText('Stop 2 van 5')).toBeInTheDocument();
    expect(useProgress.getState().xp).toBeGreaterThan(0);
  });
});

describe('my travels', () => {
  it('adds countries from the country panel and the travel page', () => {
    const actions = { onSelectCountry: vi.fn(), onFeature: vi.fn(), onPoint: vi.fn(), onClose: vi.fn() };
    wrap(<CountryPanel id="NLD" actions={actions} />);
    fireEvent.click(within(screen.getByTestId('travel-buttons')).getByRole('button', { name: /Geweest/ }));
    expect(useProgress.getState().travel?.NLD.s).toBe('been');
    cleanup();
    wrap(<Travels />);
    fireEvent.click(screen.getByRole('button', { name: 'Verlanglijst' }));
    const input = screen.getByPlaceholderText('Land op je verlanglijst…');
    fireEvent.change(input, { target: { value: 'Japan' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(useProgress.getState().travel?.JPN.s).toBe('wish');
    expect(screen.getByText('Geweest (1)')).toBeInTheDocument();
    expect(screen.getByText('Verlanglijst (1)')).toBeInTheDocument();
    expect(screen.getByTestId('travel-quiz')).toBeDisabled();
  });
  it('marks overseas places separately and opens the map full screen', () => {
    useProgress.setState({ travel: undefined });
    wrap(<Travels />);
    fireEvent.click(screen.getByTestId('travel-fullscreen'));
    const view = screen.getByTestId('travel-fullscreen-view');
    const input = within(view).getByPlaceholderText('Land toevoegen waar je was…');
    fireEvent.change(input, { target: { value: 'Bonaire' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(useProgress.getState().travel?.BES.s).toBe('been');
    expect(useProgress.getState().travel?.NLD).toBeUndefined();
    fireEvent.click(within(view).getByRole('button', { name: 'Volledig scherm sluiten' }));
    expect(screen.queryByTestId('travel-fullscreen-view')).toBeNull();
    expect(screen.getByText('Caribisch Nederland')).toBeInTheDocument();
  });
});

describe('world puzzle', () => {
  it('snaps a piece dropped on its place and counts a miss elsewhere', () => {
    wrap(<PuzzlePage />);
    fireEvent.click(screen.getByTestId('puzzle-europe'));
    const svg = screen.getByRole('img', { name: 'Lege kaart om de landen op te leggen' });
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => ({}) });
    const piece = screen.getAllByTestId(/^piece-/)[0];
    const id = piece.dataset.testid!.slice(6);
    const path = geoPath(puzzleProjection('europe', 1000, 800));
    const [cx, cy] = pieceAnchor(path.bounds(focusGeometry(atlas.shapeById.get(id)!)), 1000, 800);
    // a miss: far away from its place
    fireEvent.pointerDown(piece, { clientX: 5, clientY: 5 });
    act(() => { window.dispatchEvent(new MouseEvent('pointerup', { clientX: cx > 500 ? 30 : 970, clientY: cy > 400 ? 30 : 770 })); });
    expect(screen.getByTitle('Fouten')).toHaveTextContent('1');
    // right on its place (the piece is drawn 34 px above the finger)
    fireEvent.pointerDown(screen.getByTestId(`piece-${id}`), { clientX: 5, clientY: 5 });
    act(() => { window.dispatchEvent(new MouseEvent('pointerup', { clientX: cx, clientY: cy + 34 })); });
    expect(screen.queryByTestId(`piece-${id}`)).toBeNull();
    expect(screen.getByTitle('Fouten')).toHaveTextContent('1');
  });
});
