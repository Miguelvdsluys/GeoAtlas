import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { makeT } from '@/i18n';
import { mulberry32 } from '@/lib/random';
import { emptyProgress, useProgress } from '@/state/progress';
import WorldTrip from '@/pages/WorldTrip';
import {
  TRIP_BEST, TRIP_DAYS, TRIP_HOME, TRIP_STORE, decodeTrip, encodeTrip, loadTrip, newTrip, saveTrip, sharedWon, tripAt, tripDegrees, tripOptions, tripQuestion,
  tripState, tripStops, tripTravel, tripUsed, type Trip, type TripDir,
} from '@/lib/worldTrip';
import { loadTestAtlas } from './fixtures';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.mock('@/lib/sound', () => ({ sfx: { correct: () => {}, wrong: () => {}, finish: () => {}, unlock: () => {} } }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};
window.scrollTo = () => {};

const atlas = loadTestAtlas();
const DIRS: TripDir[] = ['east', 'west'];

/** Plays a whole trip with random choices; `right` decides whether an answer is right. */
function play(dir: TripDir, seed: number, right: (r: number) => boolean, each?: (t: Trip, to: string) => void): Trip {
  const rng = mulberry32(seed + 1);
  let t = newTrip(dir, `s${seed}`);
  while (tripState(t) === 'travelling') {
    const o = tripOptions(atlas, t);
    const to = o[Math.floor(rng() * o.length)].country.id;
    each?.(t, to);
    t = tripTravel(atlas, t, to, right(rng()));
  }
  return t;
}

describe('around the world in 80 days: rules', () => {
  it('never gets stuck, never repeats a country and goes all the way around', () => {
    for (const dir of DIRS) for (let i = 0; i < 40; i++) {
      const t = play(dir, i, () => true, (cur) => expect(tripOptions(atlas, cur).length).toBeGreaterThan(0));
      const stops = tripStops(t);
      expect(tripState(t)).toBe('won');
      expect(stops[stops.length - 1]).toBe(TRIP_HOME);
      expect(new Set(stops).size).toBe(stops.length - 1);
      expect(tripDegrees(atlas, stops, dir)).toBeCloseTo(360, 3);
    }
  });
  it('is lost with only wrong answers, and a coin toss usually is not enough', () => {
    for (const dir of DIRS) {
      let won = 0;
      for (let i = 0; i < 150; i++) {
        expect(tripState(play(dir, i, () => false))).not.toBe('won');
        if (tripState(play(dir, i, (r) => r < 0.5)) === 'won') won++;
      }
      expect(won).toBeLessThan(75);
    }
  });
  it('adds up the days of every leg, with at least one day per leg', () => {
    for (const dir of DIRS) for (let i = 0; i < 40; i++) {
      const t = play(dir, i, (r) => r < 0.7);
      for (const l of t.legs) {
        expect(l.days).toBeGreaterThanOrEqual(1);
        expect(l.days).toBe(l.base + l.answer + (l.dateLine ?? 0) + (l.event?.days ?? 0));
        expect(Math.sign(l.answer)).toBe(l.correct ? -1 : 1);
      }
      expect(t.legs.filter((l) => l.dateLine).length).toBeLessThanOrEqual(1);
    }
  });
  it('differs per trip, but offers the same countries again after a reload', () => {
    const ids = (t: Trip) => tripOptions(atlas, t).map((o) => o.country.id).join();
    expect(new Set(Array.from({ length: 12 }, (_, i) => ids(newTrip('east', `x${i}`)))).size).toBeGreaterThan(8);
    expect(ids(newTrip('east', 'same'))).toBe(ids(newTrip('east', 'same')));
  });
  it('asks a fair question for every destination: 4 or 6 different answers, one of them right', () => {
    for (const lang of ['nl', 'en'] as const) {
      const tx = makeT(lang);
      for (const dir of DIRS) for (let i = 0; i < 12; i++) play(dir, i, () => true, (t, to) => {
        const q = tripQuestion(atlas, tx, t, to);
        expect([4, 6]).toContain(q.options.length);
        expect(new Set(q.options.map((o) => o.label)).size).toBe(q.options.length);
        expect(q.options.filter((o) => o.id === q.answer)).toHaveLength(1);
        const again = tripQuestion(atlas, tx, t, to);
        expect(again.options.map((o) => o.id)).toEqual(q.options.map((o) => o.id));
        expect(again.id).toBe(q.id);
      });
    }
  });
  it('asks about the country you leave on the way home', () => {
    const tx = makeT('nl');
    play('east', 3, () => true, (t, to) => {
      if (to !== TRIP_HOME) return;
      expect(tripQuestion(atlas, tx, t, to).title).toContain(tx.name(atlas.byId.get(tripAt(t))));
    });
  });
  it('shares a trip as a short code and refuses a broken one', () => {
    const t = play('west', 5, (r) => r < 0.8);
    const s = decodeTrip(atlas, encodeTrip(t))!;
    expect(s).toEqual({ dir: 'west', used: tripUsed(t), stops: t.legs.map((l) => ({ id: l.id, correct: l.correct })) });
    expect(sharedWon(s)).toBe(tripState(t) === 'won');
    for (const bad of [null, '', 'e10-', 'e10-XXX1', 'e10-DEU2', '<script>']) expect(decodeTrip(atlas, bad)).toBeNull();
  });
  it('is wiped with the rest of the progress', () => {
    saveTrip(newTrip('east', 'a'));
    expect(loadTrip(atlas)).not.toBeNull();
    useProgress.getState().reset();
    expect(localStorage.getItem(TRIP_STORE)).toBeNull();
  });
});

describe('around the world in 80 days: on screen', () => {
  const show = (url = '/world-trip') => render(<AtlasContextProvider value={atlas}><MemoryRouter initialEntries={[url]}><WorldTrip /></MemoryRouter></AtlasContextProvider>);
  beforeEach(() => { cleanup(); localStorage.clear(); useProgress.getState().replace(emptyProgress()); });
  /** Travels one leg on screen with a right answer. */
  const leg = () => {
    fireEvent.click(screen.getAllByTestId(/^trip-to-/)[0]);
    const t = loadTrip(atlas)!;
    const q = tripQuestion(atlas, makeT('nl'), t, t.pending!);
    const buttons = screen.getByTestId('trip-question').querySelectorAll('.quiz-option');
    fireEvent.click(buttons[q.options.findIndex((o) => o.id === q.answer)]);
    expect(screen.getByTestId('trip-feedback')).toHaveTextContent('Goed antwoord');
    fireEvent.click(screen.getByTestId('trip-next'));
  };

  it('plays a trip until you are home and counts it once', () => {
    show();
    fireEvent.click(screen.getByTestId('trip-east'));
    expect(screen.getByTestId('trip-left')).toHaveTextContent('Nog 80 dagen');
    for (let i = 0; i < 60 && !screen.queryByTestId('trip-result'); i++) leg();
    expect(screen.getByTestId('trip-result')).toHaveTextContent(/De wereld rond in \d+ dagen!/);
    const p = useProgress.getState();
    expect(p.counters).toMatchObject({ 'trip80:done': 1, 'trip80:won': 1 });
    expect(p.records[TRIP_BEST].value).toBeGreaterThan(0);
    expect(p.records[TRIP_BEST].value).toBeLessThan(TRIP_DAYS);
    expect(loadTrip(atlas)).toBeNull();
  });
  it('continues later, at the same open question', () => {
    show();
    fireEvent.click(screen.getByTestId('trip-west'));
    leg();
    fireEvent.click(screen.getAllByTestId(/^trip-to-/)[1]);
    const title = screen.getByTestId('trip-question').querySelector('h2')!.textContent;
    cleanup();
    show();
    fireEvent.click(screen.getByTestId('trip-continue'));
    expect(screen.getByTestId('trip-question').querySelector('h2')!.textContent).toBe(title);
  });
  it('shows a shared trip, and a friendly page for a broken link', () => {
    show('/world-trip?trip=e63-DEU1TUR0NLD1');
    expect(screen.getByTestId('trip-result')).toHaveTextContent('De wereld rond in 63 dagen!');
    fireEvent.click(screen.getByTestId('trip-try'));
    expect(screen.getByTestId('trip-east')).toBeInTheDocument();
    cleanup();
    show('/world-trip?trip=nonsense');
    expect(screen.getByText('Deze link naar een reis klopt niet.')).toBeInTheDocument();
  });
});
