/**
 * "De wereld rond in 80 dagen": you leave Amsterdam with 80 days on the counter and pick your next country again and
 * again, always onwards in the same direction, until you are home. Every leg asks one question about the country you
 * travel to: a right answer saves travel days, a wrong one costs extra days. Every trip has its own seed, so the
 * countries on offer, the questions and the events on the way differ per trip but never change when you reload.
 */
import type { AtlasData, Country } from '@/data/types';
import type { T } from '@/i18n';
import { distanceKm } from '@/lib/geo';
import { fame, nextQuestion } from '@/lib/quiz/engine';
import type { ChoiceQ, QuizConfig } from '@/lib/quiz/types';
import type { Difficulty } from '@/lib/xp';
import { pick, seeded, shuffle, type RNG } from '@/lib/random';
import { itemKey } from '@/lib/srs';

export const TRIP_DAYS = 80;
export const TRIP_HOME = 'NLD';
export const TRIP_BEST = 'trip80:best';
/** Also cleared by `reset` in state/progress: a trip under way belongs to the progress that is wiped. */
export const TRIP_STORE = 'geoatlas-trip80';

/** Closer to home than this (degrees of longitude), going home becomes one of the choices. */
const HOME_RANGE = 75;
const MIN_STEP = 6;
const MAX_STEP = 125;
const OPTIONS = 4;
const APART_KM = 1200;

export type TripDir = 'east' | 'west';
export type TripStars = 1 | 2 | 3;
export type TripEventId = 'storm' | 'strike' | 'elephant' | 'visa' | 'tailwind' | 'express' | 'captain' | 'shortcut';
export interface TripLeg {
  id: string;
  /** travel days without a question */
  base: number;
  /** days the answer saved (negative) or cost (positive) */
  answer: number;
  correct: boolean;
  event?: { id: TripEventId; days: number };
  /** the date line gives a day (eastwards) or takes one (westwards) */
  dateLine?: number;
  /** everything together */
  days: number;
}
export interface Trip { v: 1; seed: string; dir: TripDir; legs: TripLeg[]; /** chosen destination whose question is still open */ pending?: string }
export interface TripOption { country: Country; km: number; base: number; stars: TripStars; home: boolean }

const EVENTS: { id: TripEventId; days: number }[] = [
  { id: 'storm', days: 1 }, { id: 'strike', days: 1 }, { id: 'elephant', days: 1 }, { id: 'visa', days: 1 },
  { id: 'tailwind', days: -1 }, { id: 'express', days: -1 }, { id: 'captain', days: -1 }, { id: 'shortcut', days: -1 },
];
const EVENT_CHANCE = 0.3;
/** Days a right answer saves and a wrong one costs: the harder the country, the higher the stakes. */
export const STAKES: Record<TripStars, { save: number; cost: number }> = { 1: { save: 2, cost: 3 }, 2: { save: 3, cost: 3 }, 3: { save: 4, cost: 4 } };
const LEVEL: Record<TripStars, Difficulty> = { 1: 'beginner', 2: 'medium', 3: 'advanced' };

export const newTrip = (dir: TripDir, seed = Math.random().toString(36).slice(2, 10)): Trip => ({ v: 1, seed, dir, legs: [] });

/** Where a country is visited: its capital. */
export function tripPlace(c: Country): [number, number] {
  const cap = c.capitals[0];
  return cap ? [cap.lng, cap.lat] : [c.latlng[1], c.latlng[0]];
}
/** Degrees of longitude from a to b in the direction of travel (0..360). */
export const tripStep = (a: Country, b: Country, dir: TripDir) => ((((tripPlace(b)[0] - tripPlace(a)[0]) * (dir === 'east' ? 1 : -1)) % 360) + 360) % 360;
export const tripBase = (km: number) => 2 + Math.round(km / 800);

const starCache = new WeakMap<AtlasData, Map<string, TripStars>>();
/** How hard the questions about a country are: well-known countries have one star, the least known ones three. */
export function tripStars(atlas: AtlasData, id: string): TripStars {
  let m = starCache.get(atlas);
  if (!m) {
    m = new Map(atlas.playable.slice().sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id)).map((c, i) => [c.id, i < 50 ? 1 : i < 115 ? 2 : 3]));
    starCache.set(atlas, m);
  }
  return m.get(id) ?? 3;
}

export const tripStops = (trip: Trip) => [TRIP_HOME, ...trip.legs.map((l) => l.id)];
export const tripAt = (trip: Trip) => trip.legs[trip.legs.length - 1]?.id ?? TRIP_HOME;
export const tripUsed = (trip: Trip) => trip.legs.reduce((a, l) => a + l.days, 0);

/** Degrees travelled around the world so far; home again is 360. */
export function tripDegrees(atlas: AtlasData, stops: string[], dir: TripDir): number {
  let sum = 0;
  for (let i = 1; i < stops.length; i++) sum += tripStep(atlas.byId.get(stops[i - 1])!, atlas.byId.get(stops[i])!, dir);
  return Math.min(360, sum);
}

export type TripState = 'travelling' | 'won' | 'late' | 'stranded';
export function tripState(trip: Trip): TripState {
  const home = trip.legs.length > 0 && tripAt(trip) === TRIP_HOME;
  if (tripUsed(trip) > TRIP_DAYS) return home ? 'late' : 'stranded';
  return home ? 'won' : 'travelling';
}

/** The countries you can travel to next: near and far, known and less known, and home once it is close. */
export function tripOptions(atlas: AtlasData, trip: Trip): TripOption[] {
  const here = atlas.byId.get(tripAt(trip))!;
  const stops = tripStops(trip);
  const left = 360 - tripDegrees(atlas, stops, trip.dir);
  const visited = new Set(stops);
  const rng = seeded(`trip:${trip.seed}:${stops.join('-')}`);
  const make = (country: Country): TripOption => {
    const km = distanceKm(tripPlace(here), tripPlace(country));
    const home = country.id === TRIP_HOME;
    // the question on the way home is about the country you leave
    return { country, km, base: tripBase(km), stars: tripStars(atlas, home ? here.id : country.id), home };
  };
  const ahead = atlas.playable
    .filter((c) => !visited.has(c.id))
    .map((c) => ({ c, step: tripStep(here, c, trip.dir) }))
    .filter(({ step }) => step >= MIN_STEP && step <= Math.min(MAX_STEP, left - 4))
    .map(({ c }) => make(c))
    .sort((a, b) => a.km - b.km || a.country.id.localeCompare(b.country.id));
  const out: TripOption[] = trip.legs.length > 0 && left <= HOME_RANGE ? [make(atlas.byId.get(TRIP_HOME)!)] : [];
  // something close by, something further on and a big jump, so there is a real choice in every step
  const bands: [number, number][] = shuffle([[0, 2500], [1500, 5000], [3000, 7500], [0, 7500]], rng);
  const take = (from: TripOption[]) => {
    const all = from.filter((o) => !out.includes(o));
    if (!all.length) return false;
    // not right next to another choice: that is a duller choice, and the names on the map would overlap
    const apart = all.filter((o) => out.every((x) => distanceKm(tripPlace(o.country), tripPlace(x.country)) > APART_KM));
    const free = apart.length ? apart : all;
    // a mix of known and less known countries: prefer a number of stars that is not on offer yet
    const fresh = free.filter((o) => !out.some((x) => x.stars === o.stars));
    out.push(pick(fresh.length ? fresh : free, rng));
    return true;
  };
  for (const [lo, hi] of bands) if (out.length < OPTIONS) take(ahead.filter((o) => o.km >= lo && o.km < hi));
  // an empty stretch of ocean: whatever comes first
  while (out.length < OPTIONS && take(ahead.filter((o) => !out.includes(o)).slice(0, 4)));
  return out.sort((a, b) => Number(b.home) - Number(a.home) || a.km - b.km);
}

// ---------------------------------------------------------------------------------------------- questions
type Kind = 'cap' | 'flag' | 'nb' | 'cur' | 'lang' | 'city' | 'pop';
const KINDS: Kind[] = ['cap', 'flag', 'nb', 'cur', 'lang', 'city', 'pop'];
const ENGINE: Partial<Record<Kind, [QuizConfig['mode'], string]>> = {
  cap: ['capitals', 'capital-of'], flag: ['flags', 'country-to-flag'], cur: ['trivia', 'currency'], lang: ['trivia', 'language'], city: ['trivia', 'largest-city'],
};

function neighbourQuestion(atlas: AtlasData, tx: T, c: Country, n: number, rng: RNG): ChoiceQ | null {
  const near = c.borders.map((b) => atlas.byId.get(b)).filter((x): x is Country => !!x?.sovereign);
  if (!near.length) return null;
  const right = pick(near, rng);
  // countries close by that do not border it, so the answer is not obvious
  const wrong = shuffle(atlas.playable.filter((x) => x.id !== c.id && !c.borders.includes(x.id) && !x.borders.includes(c.id))
    .map((x) => ({ x, km: distanceKm(c.centroid, x.centroid) })).sort((a, b) => a.km - b.km).slice(0, 12), rng).slice(0, n - 1).map(({ x }) => x);
  return {
    id: '', kind: 'choice', skill: 'nb', items: [itemKey('nb', c.id)], prompt: { type: 'text' }, title: tx.t('trip80.q.nb', { country: tx.name(c) }),
    options: shuffle([right, ...wrong], rng).map((x) => ({ id: x.id, label: tx.name(x), flag: x.cca2 })), answer: right.id, optionStyle: 'country',
    explain: tx.t('q.explain.neighbors', { country: tx.name(c), list: near.map((b) => tx.name(b)).join(', ') }),
  };
}

function populationQuestion(tx: T, c: Country, n: number, rng: RNG): ChoiceQ | null {
  const pop = c.population?.value;
  if (!pop || pop < 20000) return null;
  const at = Math.floor(rng() * n);
  const options = Array.from({ length: n }, (_, i) => ({ id: String(i), label: tx.compact(Number((pop * 3 ** (i - at)).toPrecision(2))) }));
  return {
    id: '', kind: 'choice', skill: 'fact', items: [itemKey('fact', c.id)], prompt: { type: 'flag', code: c.cca2 }, title: tx.t('trip80.q.pop', { country: tx.name(c) }),
    options, answer: String(at), optionStyle: 'text', explain: tx.t('trip80.q.popExplain', { country: tx.name(c), pop: tx.compact(pop) }),
  };
}

/** The question for the chosen destination: always the same one for this trip and this step. */
export function tripQuestion(atlas: AtlasData, tx: T, trip: Trip, to: string): ChoiceQ {
  const step = trip.legs.length;
  const about = atlas.byId.get(to === TRIP_HOME ? tripAt(trip) : to)!;
  const stars = tripStars(atlas, about.id);
  const difficulty = LEVEL[stars];
  const n = stars === 3 ? 6 : 4;
  const order = shuffle(KINDS, seeded(`trip:${trip.seed}:kinds`));
  // the way home asks about the country you just visited: start further on in the list, so it is another question
  const first = step + (to === TRIP_HOME ? 3 : 0);
  for (let i = 0; i < KINDS.length; i++) {
    const kind = order[(first + i) % KINDS.length];
    const rng = seeded(`trip:${trip.seed}:${step}:${to}:${kind}`);
    let q: ChoiceQ | null = null;
    if (kind === 'nb') q = neighbourQuestion(atlas, tx, about, n, rng);
    else if (kind === 'pop') q = populationQuestion(tx, about, n, rng);
    else {
      const [mode, variant] = ENGINE[kind]!;
      const cfg: QuizConfig = { mode, variant, region: 'world', difficulty, gameMode: 'normal', count: 1, timeLimit: 0, input: 'choice', focusIds: [about.id] };
      const got = nextQuestion({ atlas, physGeoms: null, items: {}, mistakes: [], tx, rng, cfg, used: new Set(), index: 0 });
      if (got?.kind === 'choice') q = got;
    }
    if (q) return { ...q, id: `trip-${trip.seed}-${step}-${to}` };
  }
  throw new Error(`no trip question for ${about.id}`);
}

/** The leg you travel after answering: base days, your answer, what happened on the way and the date line. */
export function tripTravel(atlas: AtlasData, trip: Trip, to: string, correct: boolean): Trip {
  const opt = tripOptions(atlas, trip).find((o) => o.country.id === to);
  if (!opt) throw new Error(`${to} is not on offer`);
  const { save, cost } = STAKES[opt.stars];
  const rng = seeded(`trip:${trip.seed}:${trip.legs.length}:${to}:event`);
  const [a] = tripPlace(atlas.byId.get(tripAt(trip))!), [b] = tripPlace(opt.country);
  const crossed = trip.dir === 'east' ? b < a : b > a;
  // a leg takes at least one day: whatever would make it shorter does not happen
  const answer = correct ? -Math.min(save, opt.base - 1) : cost;
  let days = opt.base + answer;
  const dateLine = !crossed ? 0 : trip.dir === 'west' ? 1 : days > 1 ? -1 : 0;
  days += dateLine;
  const drawn = rng() < EVENT_CHANCE ? pick(EVENTS, rng) : undefined;
  const event = drawn && days + drawn.days >= 1 ? drawn : undefined;
  days += event?.days ?? 0;
  const leg: TripLeg = { id: to, base: opt.base, answer, correct, days, ...(event ? { event } : {}), ...(dateLine ? { dateLine } : {}) };
  const { pending: _open, ...rest } = trip;
  void _open;
  return { ...rest, legs: [...trip.legs, leg] };
}

/** 5 XP per right answer; home in time adds 50 plus 2 for every day left. */
export function tripXp(trip: Trip): number {
  const right = trip.legs.filter((l) => l.correct).length * 5;
  return tripState(trip) === 'won' ? right + 50 + 2 * (TRIP_DAYS - tripUsed(trip)) : right;
}

// ---------------------------------------------------------------------------------------------- saving and sharing
export function loadTrip(atlas: AtlasData): Trip | null {
  try {
    const t = JSON.parse(localStorage.getItem(TRIP_STORE) || 'null') as Trip | null;
    if (!t || t.v !== 1 || !Array.isArray(t.legs) || tripState(t) !== 'travelling') return null;
    if (!t.legs.every((l) => atlas.byId.has(l.id) && Number.isFinite(l.days))) return null;
    // an update of the app can change what is on offer: then choose again instead of an impossible question
    if (t.pending && !tripOptions(atlas, t).some((o) => o.country.id === t.pending)) delete t.pending;
    return t;
  } catch { return null; }
}
export function saveTrip(t: Trip | null) {
  try { if (t) localStorage.setItem(TRIP_STORE, JSON.stringify(t)); else localStorage.removeItem(TRIP_STORE); } catch { /* storage full or unavailable */ }
}

export interface SharedTrip { dir: TripDir; used: number; stops: { id: string; correct: boolean }[] }
/** A finished trip as a short code for in a link: direction, days used, and per stop right (1) or wrong (0). */
export const encodeTrip = (t: Trip) => `${t.dir === 'east' ? 'e' : 'w'}${tripUsed(t)}-${t.legs.map((l) => l.id + (l.correct ? 1 : 0)).join('')}`;
export function decodeTrip(atlas: AtlasData, code: string | null): SharedTrip | null {
  const m = /^([ew])(\d{1,3})-((?:[A-Z]{3}[01]){1,60})$/.exec(code ?? '');
  if (!m) return null;
  const stops = m[3].match(/.{4}/g)!.map((s) => ({ id: s.slice(0, 3), correct: s[3] === '1' }));
  if (!stops.every((s) => atlas.byId.get(s.id)?.sovereign)) return null;
  return { dir: m[1] === 'e' ? 'east' : 'west', used: Number(m[2]), stops };
}
export const sharedWon = (s: SharedTrip) => s.used <= TRIP_DAYS && s.stops[s.stops.length - 1].id === TRIP_HOME;
