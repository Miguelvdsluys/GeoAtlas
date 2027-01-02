/** "Oude vlaggen": former flags of today's countries and flags of countries that no longer exist. Data in data/oldFlags.ts. */
import { ALL_OLD, LOOKALIKES, LOST_FLAGS, OLD_FLAGS, type LostFlag, type OldFlag } from '@/data/oldFlags';
import type { AtlasData } from '@/data/types';
import { shuffle, type RNG } from '@/lib/random';

export type OldFlagQuestion =
  /** the old flag of which country of today? Without options you type the answer */
  | { k: 'now'; flag: OldFlag; options?: string[] }
  /** which of these flags did the country have? */
  | { k: 'old'; flag: OldFlag; options: OldFlag[] }
  /** the flag of which former country? */
  | { k: 'lost'; flag: LostFlag; options: LostFlag[] };
export type OldFlagGame = 'mix' | 'pick' | 'type';
export const OLD_FLAG_GAMES: OldFlagGame[] = ['mix', 'pick', 'type'];
export const OLD_FLAG_ROUND = 10;
export const oldFlagSrc = (id: string) => `${import.meta.env.BASE_URL}old-flags/${id}.webp`;

const alike = (a: string, b: string) => LOOKALIKES.some((l) => l.includes(a) && l.includes(b));
const others = (flag: OldFlag, atlas: AtlasData, rng: RNG): OldFlag[] => {
  const cont = (x: OldFlag) => atlas.byId.get(x.c)?.continent;
  const list = shuffle(OLD_FLAGS.filter((x) => x.c !== flag.c && !alike(x.id, flag.id)), rng);
  const near = [...list.filter((x) => cont(x) === cont(flag)), ...list.filter((x) => cont(x) !== cont(flag))];
  // one flag per country, so that the country itself never gives the answer away
  return near.filter((x, i) => near.findIndex((y) => y.c === x.c) === i);
};
/** Three wrong answers: countries nearby with an old flag of their own. */
export const wrongCountries = (flag: OldFlag, atlas: AtlasData, rng: RNG) => others(flag, atlas, rng).slice(0, 3).map((x) => x.c);
export const wrongFlags = (flag: OldFlag, atlas: AtlasData, rng: RNG) => others(flag, atlas, rng).slice(0, 3);
export const wrongLost = (flag: LostFlag, rng: RNG) => shuffle(LOST_FLAGS.filter((x) => x !== flag && !alike(x.id, flag.id)), rng).slice(0, 3);

const now = (flag: OldFlag, atlas: AtlasData, rng: RNG): OldFlagQuestion => ({ k: 'now', flag, options: shuffle([flag.c, ...wrongCountries(flag, atlas, rng)], rng) });
const old = (flag: OldFlag, atlas: AtlasData, rng: RNG): OldFlagQuestion => ({ k: 'old', flag, options: shuffle([flag, ...wrongFlags(flag, atlas, rng)], rng) });

/** The questions of a free round: a country is asked once, and what you had lately comes last. */
export function oldFlagRound(atlas: AtlasData, game: OldFlagGame, rng: RNG, avoid: string[] = []): OldFlagQuestion[] {
  const fresh = <T extends OldFlag>(list: T[]) => { const s = shuffle(list, rng); return [...s.filter((x) => !avoid.includes(x.id)), ...s.filter((x) => avoid.includes(x.id))]; };
  const flags = fresh(OLD_FLAGS).filter((x, i, l) => l.findIndex((y) => y.c === x.c) === i);
  if (game === 'type') return flags.slice(0, OLD_FLAG_ROUND).map((flag) => ({ k: 'now', flag }));
  if (game === 'pick') return flags.slice(0, OLD_FLAG_ROUND).map((flag) => old(flag, atlas, rng));
  return shuffle([
    ...flags.slice(0, 5).map((x) => now(x, atlas, rng)), ...flags.slice(5, 8).map((x) => old(x, atlas, rng)),
    ...fresh(LOST_FLAGS).slice(0, 2).map((flag): OldFlagQuestion => ({ k: 'lost', flag, options: shuffle([flag, ...wrongLost(flag, rng)], rng) })),
  ], rng);
}

const get = <T extends OldFlag>(list: T[], id: string, line: string): T => { const x = list.find((y) => y.id === id); if (!x) throw new Error(`level: ${line}`); return x; };
/** A question as it is written in a level (data/gameLevels.ts). */
export function oldFlagQuestion(line: string): OldFlagQuestion {
  const [k, id, wrong] = line.split(':');
  const rest = wrong?.split('|') ?? [];
  if (k === 'lost') return { k, flag: get(LOST_FLAGS, id, line), options: [id, ...rest].map((x) => get(LOST_FLAGS, x, line)) };
  const flag = get(OLD_FLAGS, id, line);
  return k === 'old' ? { k, flag, options: [flag, ...rest.map((x) => get(OLD_FLAGS, x, line))] } : { k: 'now', flag, options: wrong ? [flag.c, ...rest] : undefined };
}
/** A question of a round as a line of text and back, with the answers to choose from in the order on screen. */
export const packOldFlag = (q: OldFlagQuestion): string => `${q.k}:${q.flag.id}${q.options ? `:${q.options.map((x) => (typeof x === 'string' ? x : x.id)).join('|')}` : ''}`;
export function openOldFlag(line: string): OldFlagQuestion { const q = oldFlagQuestion(line); return q.options ? { ...q, options: q.options.slice(1) } as OldFlagQuestion : q; }
/** The questions of a level: always the same ones, in another order each time. */
export const oldFlagLevel = (ask: string[], rng: RNG): OldFlagQuestion[] =>
  shuffle(ask.map(oldFlagQuestion), rng).map((q) => (q.options ? { ...q, options: shuffle(q.options as unknown[], rng) } as OldFlagQuestion : q));

const RECENT = 'geoatlas-recent-old-flags';
export function recentOldFlags(): string[] { try { const l = JSON.parse(localStorage.getItem(RECENT) || '[]') as unknown; return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } }
export function rememberOldFlags(ids: string[]) { try { localStorage.setItem(RECENT, JSON.stringify([...new Set([...ids, ...recentOldFlags()])].slice(0, 30))); } catch { /* ignore */ } }

export const oldFlagXp = (q: OldFlagQuestion) => (q.k === 'now' && !q.options ? 8 : 5);
/** Kept once you recognised a flag. */
export const flagKey = (id: string) => `oldflag:${id}`;
export const knownOldFlags = (records: Record<string, unknown>) => ALL_OLD.filter((x) => records[flagKey(x.id)]).length;
