/** "Tijdreis": countries that no longer exist, former names of countries and cities. Data in data/history.ts. */
import { LOST_STATES, OLD_CITIES, OLD_NAMES, type LostState, type OldCity, type OldName } from '@/data/history';
import type { AtlasData } from '@/data/types';
import { shuffle, type RNG } from '@/lib/random';

export type HistoryQuestion =
  | { k: 'state'; state: LostState }
  | { k: 'year'; state: LostState; options: number[] }
  | { k: 'name'; name: OldName }
  | { k: 'city'; city: OldCity; options: OldCity[] };
export type HistoryGame = 'mix' | 'states' | 'names';
export const HISTORY_GAMES: HistoryGame[] = ['mix', 'states', 'names'];

/** Four years to choose from: the real one and three that are at least seven years apart from each other. */
export function yearOptions(year: number, rng: RNG): number[] {
  const step = year < 1850 ? 20 : 9;
  const place = Math.floor(rng() * 4);
  return [0, 1, 2, 3].map((i) => (i === place ? year : year + (i - place) * step + Math.round((rng() - 0.5) * 2))).sort((a, b) => a - b);
}
const cityQuestion = (c: OldCity, rng: RNG): HistoryQuestion => ({ k: 'city', city: c, options: shuffle([c, ...shuffle(OLD_CITIES.filter((x) => x !== c && x.region === c.region), rng).slice(0, 3)], rng) });

/** The questions of a round. A country that is asked in one question is not the subject of another. */
export function historyRound(game: HistoryGame, rng: RNG, avoid: string[] = []): HistoryQuestion[] {
  const fresh = <T>(list: T[], id: (x: T) => string, n: number) => { const s = shuffle(list, rng); return [...s.filter((x) => !avoid.includes(id(x))), ...s.filter((x) => avoid.includes(id(x)))].slice(0, n); };
  const states = fresh(LOST_STATES, (s) => s.id, 6);
  if (game === 'states') return states.map((state) => ({ k: 'state', state }));
  if (game === 'names') return fresh(OLD_NAMES, (n) => n.c, 10).map((name) => ({ k: 'name', name }));
  const maps = states.slice(0, 3);
  const years = states.slice(3, 4);
  const names = fresh(OLD_NAMES, (n) => n.c, 4);
  const cities = fresh(OLD_CITIES, (c) => c.old.en, 2);
  return shuffle<HistoryQuestion>([
    ...maps.map((state) => ({ k: 'state' as const, state })), ...years.map((state) => ({ k: 'year' as const, state, options: yearOptions(state.to, rng) })),
    ...names.map((name) => ({ k: 'name' as const, name })), ...cities.map((c) => cityQuestion(c, rng)),
  ], rng);
}
const byId = <T>(list: T[], is: (x: T) => boolean, line: string): T => { const x = list.find(is); if (!x) throw new Error(`level: ${line}`); return x; };
/** A question as it is written in a level (data/gameLevels.ts). */
export function levelQuestion(line: string): HistoryQuestion {
  const [k, id, years] = line.split(':');
  if (k === 'name') return { k, name: byId(OLD_NAMES, (n) => n.c === id, line) };
  if (k === 'city') { const options = id.split('|').map((x) => byId(OLD_CITIES, (c) => c.old.en === x, line)); return { k, city: options[0], options }; }
  const state = byId(LOST_STATES, (s) => s.id === id, line);
  return k === 'year' ? { k, state, options: years.split('|').map(Number) } : { k: 'state', state };
}
/** A question of a round as a line of text and back, with the answers to choose from in the order on screen. */
export const packHistory = (q: HistoryQuestion): string => (q.k === 'name' ? `name:${q.name.c}` : q.k === 'city' ? `city:${[q.city, ...q.options].map((c) => c.old.en).join('|')}` : q.k === 'year' ? `year:${q.state.id}:${q.options.join('|')}` : `map:${q.state.id}`);
export function openHistory(line: string): HistoryQuestion { const q = levelQuestion(line); return q.k === 'city' ? { ...q, options: q.options.slice(1) } : q; }
/** The questions of a level: always the same ones, in another order each time. */
export const levelRound = (ask: string[], rng: RNG): HistoryQuestion[] => shuffle(ask.map(levelQuestion), rng).map((q) => (q.k === 'city' ? { ...q, options: shuffle(q.options, rng) } : q));
/** What a question is about, to leave it out next time. */
export const subject = (q: HistoryQuestion) => (q.k === 'name' ? q.name.c : q.k === 'city' ? q.city.old.en : q.state.id);

const RECENT = 'geoatlas-recent-history';
export function recentHistory(): string[] { try { const l = JSON.parse(localStorage.getItem(RECENT) || '[]') as unknown; return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } }
export function rememberHistory(ids: string[]) { try { localStorage.setItem(RECENT, JSON.stringify([...new Set([...ids, ...recentHistory()])].slice(0, 30))); } catch { /* ignore */ } }

/** Share of today's countries you tapped; every wrong one costs as much as a right one earns. */
export function stateScore(state: LostState, tapped: Iterable<string>): number {
  let good = 0, bad = 0;
  for (const id of tapped) { if (state.now.includes(id)) good++; else if (!state.partly?.includes(id)) bad++; }
  return Math.max(0, (good - bad) / state.now.length);
}
/** The part of the world to show with a question, without giving the answer away: whole continents. */
export function historyView(atlas: AtlasData, state: LostState): string[] {
  const conts = new Set(state.now.map((id) => atlas.byId.get(id)?.continent));
  if (state.id === 'ussr') return ['RUS', 'PRT', 'CHN', 'IRN'];
  // Russia would stretch the map to the whole world; a single country is enough to get Panama and Colombia both in
  if (conts.has('south-america') || state.id === 'central-america') return ['MEX', 'CUB', 'PER', 'GUY'];
  return atlas.playable.filter((c) => conts.has(c.continent) && c.id !== 'RUS').map((c) => c.id);
}
export const historyXp = (score: number) => Math.round(score * 8);
export const stateKey = (id: string) => `history:state:${id}`;
/** Former countries you once put together without a mistake. */
export const statesSolved = (records: Record<string, { value: number }>) => LOST_STATES.filter((s) => (records[stateKey(s.id)]?.value ?? 0) >= 100).length;
