import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { loadTestAtlas } from './fixtures';
import { AtlasContextProvider } from '@/data/atlas';
import { DISHES } from '@/data/travelDishes';
import { PHRASES, PHRASE_KEYS, phraseCodes } from '@/data/travelPhrases';
import { TIPS } from '@/data/travelTips';
import { makeT } from '@/i18n';
import { tripForReminder } from '@/lib/reminders';
import { parentRoute, navOwner } from '@/lib/navRoutes';
import { travelPlaceById, travelPlaces } from '@/lib/overseas';
import { addDays, dayKey, seeded } from '@/lib/random';
import { activeTrips, answerDay, endTrip, mergeTrips, nextLessonDay, openLessons, planTrip, preparedCountries, seeLessons } from '@/lib/trips';
import { clockGap, finalQuiz, lessons, practical, prepQuestions, questionOfDay, travelInfo } from '@/lib/tripDeck';
import { NextTripCard, TripsSection, tripPlaces } from '@/components/travel/TripCards';
import TripPrep from '@/pages/TripPrep';
import { emptyProgress, mergeProgress, progressSnapshot, useProgress } from '@/state/progress';
import { useSettings } from '@/state/settings';

const atlas = loadTestAtlas();
const nl = makeT('nl'), en = makeT('en');
const places = tripPlaces(travelPlaces(atlas));
const at = (id: string) => travelPlaceById(atlas).get(id)!;

describe('planning a trip', () => {
  it('deals the lessons over the days until departure', () => {
    const p = { from: '2027-01-02', day: '2027-01-12' };
    expect(openLessons(p, 24, '2027-01-02')).toBe(3);
    expect(openLessons(p, 24, '2027-01-09')).toBe(24); // two days of spare time for the quiz
    const far = { from: '2027-01-02', day: '2027-08-01' };
    expect(openLessons(far, 24, '2027-01-02')).toBe(1);
    expect(nextLessonDay(far, 24, '2027-01-02')! > '2027-01-05').toBe(true);
    for (const day of ['2027-01-02', '2027-01-03', '2027-01-05', '2027-01-08', '2027-03-20']) {
      let before = 0;
      for (let d = '2027-01-02'; d <= day; d = addDays(d, 1)) { const n = openLessons({ from: '2027-01-02', day }, 24, d); expect(n).toBeGreaterThanOrEqual(Math.max(1, before)); before = n; }
      expect(before).toBe(24);
      expect(nextLessonDay({ from: '2027-01-02', day }, 24, day)).toBeNull();
    }
  });
  it('keeps what you learned when the date moves, and starts clean for a new trip', () => {
    let t = planTrip(undefined, 'JPN', '2027-02-01', '2027-01-02', 1);
    t = seeLessons(t, 'JPN', ['a'])!;
    expect(seeLessons(t, 'JPN', ['a'])).toBeNull();
    t = answerDay(t, 'JPN', '2027-01-02', true)!;
    expect(answerDay(t, 'JPN', '2027-01-02', false)).toBeNull();
    t = planTrip(t, 'JPN', '2027-03-01', '2027-01-10', 2);
    expect(t.JPN).toMatchObject({ from: '2027-01-02', day: '2027-03-01', seen: ['a'] });
    t = endTrip(t, 'JPN', 3);
    expect(activeTrips(t)).toEqual([]);
    expect(planTrip(t, 'JPN', '2028-01-01', '2027-06-01', 4).JPN.seen).toBeUndefined();
  });
  it('merges two devices: latest plan, all you read, and a removed trip stays away', () => {
    const base = planTrip(undefined, 'JPN', '2027-02-01', '2027-01-02', 1);
    const a = seeLessons(planTrip(base, 'JPN', '2027-02-05', '2027-01-03', 5), 'JPN', ['x'])!;
    const b = seeLessons(answerDay(base, 'JPN', '2027-01-03', true)!, 'JPN', ['y'])!;
    for (const m of [mergeTrips(a, b), mergeTrips(b, a)]) { expect(m.JPN).toMatchObject({ day: '2027-02-05', days: { '2027-01-03': 1 } }); expect(m.JPN.seen!.slice().sort()).toEqual(['x', 'y']); }
    expect(activeTrips(mergeTrips(endTrip(base, 'JPN', 9), a))).toEqual([]);
    expect(mergeProgress({ ...emptyProgress(), trips: a }, emptyProgress()).trips).toEqual(a);
  });
});

describe('what there is to learn', () => {
  it('has enough to read and to ask about every place you can pick, in both languages', () => {
    for (const c of places) for (const tx of [nl, en]) {
      const deck = lessons(atlas, c, tx);
      expect(deck.length, c.id).toBeGreaterThanOrEqual(1);
      expect(new Set(deck.map((l) => l.id)).size, c.id).toBe(deck.length);
      for (const l of deck) { expect(l.title && l.text, `${c.id} ${l.id}`).toBeTruthy(); expect(l.title + l.text, `${c.id} ${l.id}`).not.toMatch(/undefined|\{|prep\./); }
      const qs = prepQuestions(atlas, c, '2027-07-15', tx, seeded(c.id));
      expect(qs.length, c.id).toBeGreaterThanOrEqual(3);
      for (const q of qs) {
        expect(q.options, `${c.id} ${q.id}`).toHaveLength(4);
        expect(new Set(q.options).size, `${c.id} ${q.id}`).toBe(4);
        expect(q.options).toContain(q.answer);
        expect(q.prompt + q.explain + q.options.join(), `${c.id} ${q.id}`).not.toMatch(/undefined|\{|prep\.|NaN/);
      }
      for (const f of practical(c, '2027-07-15', tx)) expect(f.value + f.text, `${c.id} ${f.id}`).not.toMatch(/undefined|\{|prep\.|NaN/);
    }
  }, 60_000);
  it('only has content for places that exist, and every phrase', () => {
    const ids = new Set(travelPlaceById(atlas).keys());
    for (const id of [...Object.keys(DISHES), ...Object.keys(TIPS)]) expect(ids.has(id), id).toBe(true);
    for (const b of Object.values(PHRASES)) for (const k of PHRASE_KEYS) expect(b.say[k][0]).toBeTruthy();
    expect(phraseCodes('BEL', [])).toEqual(['nld', 'fra']);
  });
  it('knows the practical facts of well-known places', () => {
    expect(travelInfo('GBR')).toMatchObject({ plug: 'GDM', left: true, sos: ['999'] });
    expect(travelInfo('JPN')).toMatchObject({ plug: 'AB', volt: 100, left: true, sos: ['110', '119', '119'] });
    expect(travelInfo('FRA')).toMatchObject({ plug: 'CE', left: false });
    expect(travelInfo('SUR').left).toBe(true);
    expect(practical(at('FRA'), '2027-07-01', nl).find((f) => f.id === 'plug')!.text).toMatch(/passen meestal/);
    expect(practical(at('GBR'), '2027-07-01', nl).find((f) => f.id === 'plug')!.text).toMatch(/passen niet/);
    expect(practical(at('USA'), '2027-07-01', nl).find((f) => f.id === 'plug')!.text).toMatch(/120 volt/);
    expect(practical(at('BES'), '2027-07-01', en).find((f) => f.id === 'money')!.value).toMatch(/dollar/i);
    expect(practical(at('BGR'), '2027-07-01', nl).find((f) => f.id === 'money')!.value).toBe('Euro');
    expect(practical(at('CUW'), '2027-07-01', nl).find((f) => f.id === 'money')!.value).toBe('Caribische gulden');
    expect(clockGap(at('JPN'), '2027-07-01')).toBe(540 + new Date('2027-07-01T12:00:00').getTimezoneOffset());
  });
  it('gives Scotland the Scottish places, not the English ones', () => {
    const scots = lessons(atlas, at('SCT'), nl).map((l) => l.title).join();
    expect(scots).toMatch(/Edinburgh/); expect(scots).not.toMatch(/Londen|Stonehenge/);
    expect(lessons(atlas, at('SCT'), nl).length).toBeGreaterThan(4);
  });
  it('asks one question a day about what is open, and varies', () => {
    const deck = lessons(atlas, at('JPN'), nl);
    const open = deck.slice(0, 5);
    const ids = Array.from({ length: 8 }, (_, i) => questionOfDay(atlas, at('JPN'), { day: '2027-07-01' }, open, addDays('2027-01-02', i), nl)!);
    for (const q of ids) expect(!q.lesson || open.some((l) => l.id === q.lesson)).toBe(true);
    expect(new Set(ids.map((q) => q.id)).size).toBeGreaterThan(4);
    const quiz = finalQuiz(atlas, at('JPN'), '2027-07-01', nl, seeded('a'));
    expect(quiz).toHaveLength(10);
    expect(new Set(quiz.map((q) => q.id)).size).toBe(10);
  });
  it('counts countries for the badges', () => expect(preparedCountries({ 'prep:JPN': { value: 100 }, 'prep:FRA': { value: 70 }, 'draw:top': { value: 99 } })).toBe(1));
});

describe('reminders and navigation', () => {
  it('mentions the trip every other day and the last three days', () => {
    const trips = [{ id: 'JPN', day: '2027-01-12', name: 'Japan' }];
    const days = Array.from({ length: 12 }, (_, i) => tripForReminder(trips, new Date(2027, 0, 2 + i, 14))?.days ?? null);
    expect(days).toEqual([10, null, 8, null, 6, null, 4, 3, 2, 1, null, null]);
  });
  it('belongs to Mijn reizen', () => { expect(navOwner('/travels/prep')).toBe('/travels'); expect(parentRoute('/travels/prep', '?c=JPN')).toBe('/travels'); });
});

describe('the pages', () => {
  const ui = (path: string) => render(<AtlasContextProvider value={atlas}><MemoryRouter initialEntries={[path]}><Routes><Route path="/travels" element={<TripsSection />} /><Route path="/travels/prep" element={<TripPrep />} /><Route path="/" element={<NextTripCard />} /></Routes></MemoryRouter></AtlasContextProvider>);
  beforeEach(() => { useProgress.getState().reset(); useSettings.setState({ lang: 'nl' }); vi.stubGlobal('scrollTo', vi.fn()); });

  it('adds a trip, reads the lessons, answers the question and takes the quiz', () => {
    const view = ui('/travels');
    useProgress.getState().setTravel('JPN', 'wish');
    fireEvent.click(screen.getByTestId('trip-add'));
    expect((screen.getByTestId('trip-save') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Japan'));
    fireEvent.change(screen.getByTestId('trip-date'), { target: { value: addDays(dayKey(), 1) } });
    fireEvent.click(screen.getByTestId('trip-save'));
    expect(screen.getByTestId('trip-countdown').textContent).toBe('Morgen vertrek je');
    expect(screen.getByTestId('trip-question').textContent).toMatch(/Lees eerst/);
    fireEvent.click(screen.getByTestId('trip-lesson-next'));
    fireEvent.click(screen.getByTestId('trip-question').querySelector('[data-right]')!);
    expect(screen.getByTestId('prep-feedback').textContent).toMatch(/Goed|Juist|Correct/);
    expect(progressSnapshot().counters['prep:right']).toBe(1);
    fireEvent.click(screen.getByTestId('trip-quiz'));
    for (let i = 0; i < 10; i++) { fireEvent.click(screen.getByTestId('prep-play').querySelector('[data-right]')!); fireEvent.click(screen.getByTestId('prep-next')); }
    expect(screen.getByTestId('prep-result').textContent).toMatch(/10\/10/);
    expect(useProgress.getState().records['prep:JPN'].value).toBe(100);
    const xp = useProgress.getState().xp;
    fireEvent.click(screen.getByTestId('play-again'));
    for (let i = 0; i < 10; i++) { fireEvent.click(screen.getByTestId('prep-play').querySelector('[data-right]')!); fireEvent.click(screen.getByTestId('prep-next')); }
    expect(useProgress.getState().xp).toBe(xp); // no XP for the same score again
    view.unmount();
    ui('/');
    expect(screen.getByTestId('next-trip').textContent).toMatch(/Japan.*klaar voor vandaag/);
  });
  it('asks afterwards whether you went, and shows nothing for a trip that is gone', () => {
    const from = addDays(dayKey(), -5);
    useProgress.setState({ trips: { PRT: { day: addDays(dayKey(), -1), from, ts: 1 } } });
    ui('/travels/prep?c=PRT');
    fireEvent.click(screen.getByTestId('trip-been'));
    expect(useProgress.getState().travel?.PRT.s).toBe('been');
    expect(useProgress.getState().trips?.PRT.off).toBe(true);
    expect(screen.getByTestId('trips')).toBeTruthy();
  });
  it('never puts a planned country on the wish list that friends can see', () => {
    useProgress.getState().planTrip('ITA', addDays(dayKey(), 20));
    expect(useProgress.getState().travel?.ITA).toBeUndefined();
  });
});
