/**
 * "Haal ze uit elkaar": which countries you mix up (you answered Slovenia where Slovakia was right), and a short
 * practice round with only those two. Pure functions; the counts live in progress.mixups.
 */
import type { AtlasData, Country, Lang } from '@/data/types';
import { SAME_FLAG, TRICKS } from '@/data/tricks';
import { normalize } from '@/lib/fuzzy';
import { bearing, compass, type Compass } from '@/lib/geo';
import { shuffle, type RNG } from '@/lib/random';
import { itemKey, type Skill } from '@/lib/srs';
import type { AnswerResult, Question } from '@/lib/quiz/types';

/** The skills where a wrong answer says "I took it for that other country" (not facts such as the larger population). */
export const MIXUP_SKILLS = ['loc', 'cap', 'flag', 'shape'] as const;
export type MixupSkill = (typeof MIXUP_SKILLS)[number];
const isSkill = (s: string): s is MixupSkill => (MIXUP_SKILLS as readonly string[]).includes(s);

/** `n` times mixed up, last at `ts` in skill `s`; `ok` = when you last passed a practice round with this pair. */
export interface Mixup { n: number; ts: number; s?: MixupSkill; ok?: number }
export type Mixups = Record<string, Mixup>;

const MAX_PAIRS = 200;

export const pairKey = (a: string, b: string) => (a < b ? `${a}~${b}` : `${b}~${a}`);
export const pairIds = (key: string) => key.split('~') as [string, string];
/** The two countries of a pair, or null when it is not a pair of two different quiz countries. */
export function pairOf(atlas: AtlasData, key: string | null | undefined): [Country, Country] | null {
  const [a, b] = (key ?? '').split('~').map((id) => atlas.byId.get(id));
  return a?.sovereign && b?.sovereign && a !== b ? [a, b] : null;
}

const spellings = new WeakMap<AtlasData, Map<string, string>>();
/** The country a stored or typed answer names, by its own name or its capital. */
function countryByText(atlas: AtlasData, text: string): string | null {
  let m = spellings.get(atlas);
  if (!m) {
    m = new Map();
    const add = (s: string, id: string) => { const k = normalize(s); if (k && !m!.has(k)) m!.set(k, id); };
    // names first: they win over a capital with the same spelling
    for (const c of atlas.playable) for (const s of [c.name.nl, c.name.en]) add(s, c.id);
    for (const c of atlas.playable) for (const cap of c.capitals) for (const s of [cap.nl, cap.en]) add(s, c.id);
    spellings.set(atlas, m);
  }
  return m.get(normalize(text)) ?? null;
}

function mixupFrom(atlas: AtlasData, itemId: string | undefined, picked: string | undefined, given: string): { key: string; skill: MixupSkill } | null {
  const [skill, right, more] = (itemId ?? '').split(':');
  if (!isSkill(skill) || more) return null;
  const wrong = picked ?? countryByText(atlas, given);
  const key = wrong && pairKey(right, wrong);
  return key && pairOf(atlas, key) ? { key, skill } : null;
}

/** The pair a wrong answer mixed up, if it named another country. */
export function detectMixup(atlas: AtlasData, q: Pick<Question, 'items'>, r: Pick<AnswerResult, 'correct' | 'picked' | 'given'>) {
  return r.correct || q.items.length !== 1 ? null : mixupFrom(atlas, q.items[0], r.picked, r.given);
}

export function addMixup(m: Mixups, key: string, skill: MixupSkill, ts: number): Mixups {
  const cur = m[key];
  return trim({ ...m, [key]: { ...cur, n: (cur?.n ?? 0) + 1, ts, s: skill } });
}

const trim = (m: Mixups): Mixups => {
  const list = Object.entries(m);
  return list.length <= MAX_PAIRS ? m : Object.fromEntries(list.sort(([, a], [, b]) => b.ts - a.ts).slice(0, MAX_PAIRS));
};

/** The mix-ups in quizzes played before they were counted: the stored mistakes hold the answer that was given. */
export function mixupsFromHistory(atlas: AtlasData, quizzes: readonly { ts: number; mistakes: { key: string; given: string }[] }[]): Mixups {
  let out: Mixups = {};
  for (const q of quizzes.slice().sort((a, b) => a.ts - b.ts)) {
    for (const x of q.mistakes) {
      const hit = mixupFrom(atlas, x.key, undefined, x.given);
      if (hit) out = addMixup(out, hit.key, hit.skill, q.ts);
    }
  }
  return out;
}

/** Two devices: the highest count and the latest moments. */
export function mergeMixups(a: Mixups = {}, b: Mixups = {}): Mixups {
  const out = { ...a };
  for (const [k, y] of Object.entries(b)) {
    const x = out[k];
    if (!x) { out[k] = y; continue; }
    const ok = Math.max(x.ok ?? 0, y.ok ?? 0);
    out[k] = { ...(x.ts >= y.ts ? x : y), n: Math.max(x.n, y.n), ...(ok ? { ok } : {}) };
  }
  return trim(out);
}

/** Passed since the last time it went wrong. */
export const isSolved = (m: Mixup) => (m.ok ?? 0) >= m.ts;
/** One wrong guess can be chance: a pair counts from the second time, or at once when it is a well-known trap. */
export const isRealMixup = (key: string, m: Mixup) => m.n >= 2 || !!TRICKS[key];

/** The pairs to show, the most often mixed up first. */
export function mixupList(atlas: AtlasData, mixups: Mixups) {
  const all = Object.entries(mixups).filter(([k, m]) => isRealMixup(k, m) && pairOf(atlas, k))
    .map(([key, m]) => ({ key, ...m })).sort((a, b) => b.n - a.n || b.ts - a.ts);
  return { open: all.filter((m) => !isSolved(m)), solved: all.filter(isSolved) };
}

export const trickFor = (key: string, lang: Lang): string | null => TRICKS[key]?.[lang] ?? null;

/** Where `a` lies as seen from `b`; null for countries in different continents, where it says little. */
export function directionOf(a: Country, b: Country): Compass | null {
  return a.continent === b.continent ? compass(bearing(b.centroid, a.centroid)) : null;
}
/** Neighbours that only the first of the two has. */
export const ownNeighbours = (a: Country, b: Country) => a.borders.filter((id) => id !== b.id && !b.borders.includes(id));

// ------------------------------------------------------------------------------------ practice round
export type PairKind = 'flag' | 'which-flag' | 'capital' | 'shape' | 'map' | 'find' | 'neighbour';
export interface PairQuestion { kind: PairKind; answer: string; /** the neighbour that is asked about */ via?: string }

export const PAIR_ROUND = 8;
/** Right answers needed to pass: one slip is allowed. With two choices, guessing gets you there in 1 of 28 rounds. */
export const PAIR_PASS = 7;
export const pairXp = (correct: number) => correct * 3 + (correct >= PAIR_PASS ? 10 : 0);

const KIND_SKILL: Record<PairKind, Skill> = { flag: 'flag', 'which-flag': 'flag', capital: 'cap', shape: 'shape', map: 'loc', find: 'loc', neighbour: 'nb' };
/** The learning item a question trains; a neighbour question asks about one border, not all of them, so it trains none. */
export const pairItem = (q: PairQuestion) => (q.kind === 'neighbour' ? null : itemKey(KIND_SKILL[q.kind], q.answer));

/**
 * Eight questions about two countries, four about each, never the same question twice. It opens with the skill
 * that went wrong.
 */
export function pairRound(atlas: AtlasData, key: string, rng: RNG, skill?: MixupSkill): PairQuestion[] {
  const pair = pairOf(atlas, key);
  if (!pair) return [];
  const about = (c: Country, other: Country): PairQuestion[] => {
    const own = ownNeighbours(c, other).filter((id) => atlas.byId.get(id)?.sovereign);
    const kinds: PairKind[] = ['map', 'find', 'shape'];
    if (!SAME_FLAG.has(key)) kinds.push('flag', 'which-flag');
    if (c.capitals.length) kinds.push('capital');
    const list = kinds.map((kind): PairQuestion => ({ kind, answer: c.id }));
    if (own.length) list.push({ kind: 'neighbour', answer: c.id, via: shuffle(own, rng)[0] });
    // the skill that went wrong is always in the round
    const order = shuffle(list, rng).sort((x, y) => Number(KIND_SKILL[y.kind] === skill) - Number(KIND_SKILL[x.kind] === skill));
    return order.slice(0, PAIR_ROUND / 2);
  };
  const all = shuffle([...about(pair[0], pair[1]), ...about(pair[1], pair[0])], rng);
  const first = all.findIndex((q) => KIND_SKILL[q.kind] === skill);
  return first > 0 ? [all[first], ...all.slice(0, first), ...all.slice(first + 1)] : all;
}
