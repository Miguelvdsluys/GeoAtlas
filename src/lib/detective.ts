/**
 * Detective case of the week: a thief travels through five countries and you follow the trail. Every stop gives
 * clues about the country (where the trail leads, food or customs, language, money, the flag); fewer clues and
 * fewer wrong guesses earn more points. Everyone gets the same case in the same week.
 */
import type { AtlasData, Country } from '@/data/types';
import type { T } from '@/i18n';
import { CULTURE } from '@/data/culture';
import { fame } from '@/lib/quiz/engine';
import { bearing, compass, distanceKm, mainClimateGroup, type Compass } from '@/lib/geo';
import { daysBetween, seeded, pick, type RNG } from '@/lib/random';
import { mondayOf } from '@/lib/league';

export const STOPS = 5;
export const START_CLUES = 2;
export const MAX_WRONG = 3;
export const VILLAINS = 6;
export const LOOT = 6;
const POOL = 150;
/** The Monday of the first case. */
const FIRST_WEEK = '2026-01-05';

export type ClueKind = 'region' | 'travel' | 'culture' | 'climate' | 'language' | 'currency' | 'flag' | 'letter';
export type CaseClue =
  | { kind: 'region'; sub: string; continent: string }
  | { kind: 'travel'; km: number; dir: Compass }
  | { kind: 'culture'; id: string }
  | { kind: 'climate'; group: string }
  | { kind: 'language'; code: string; name: string }
  | { kind: 'currency'; code: string; name: string }
  | { kind: 'flag'; colors: string[] }
  | { kind: 'letter' };

export interface CaseStop { country: string; clues: CaseClue[] }
export interface DetectiveCase { week: string; number: number; villain: number; loot: number; stops: CaseStop[] }

/** What you did at one stop: how many clues you opened and which countries you guessed. */
export interface StopProgress { clues: number; guesses: string[] }
export interface CaseProgress { stops: StopProgress[] }

export const caseWeek = (day: string) => mondayOf(day);
export const caseNumber = (week: string) => Math.max(1, Math.floor(daysBetween(FIRST_WEEK, week) / 7) + 1);

function cluesFor(c: Country, prev: Country | null, rng: RNG): CaseClue[] {
  const out: CaseClue[] = [];
  if (prev) {
    out.push({ kind: 'travel', km: Math.round(distanceKm(prev.centroid, c.centroid) / 50) * 50, dir: compass(bearing(prev.centroid, c.centroid)) });
  } else {
    // a subregion such as "Australia and New Zealand" would give the answer away: then only the continent
    const sub = c.subregion && !c.subregion.includes(c.name.en) ? c.subregion : '';
    out.push({ kind: 'region', sub, continent: c.continent });
  }
  const culture = CULTURE.filter((k) => k.c === c.id && k.fame <= 2);
  if (culture.length) out.push({ kind: 'culture', id: pick(culture, rng).id });
  else {
    const g = mainClimateGroup(c);
    if (g) out.push({ kind: 'climate', group: g });
  }
  if (c.flagColors.length) out.push({ kind: 'flag', colors: c.flagColors });
  const cur = c.currencies[0];
  if (cur) out.push({ kind: 'currency', code: cur.code, name: cur.name });
  // the language often gives the country away, so it comes late
  const lang = c.languages.find((l) => !/sign/i.test(l.en));
  if (lang) out.push({ kind: 'language', code: lang.code, name: lang.en });
  out.push({ kind: 'letter' }); // the first letter of the capital, in the language you play in
  return out;
}

/** The case of a week (same for everybody). */
export function caseFor(atlas: AtlasData, week: string): DetectiveCase {
  const rng = seeded(`case:${week}`);
  const pool = atlas.playable.filter((c) => c.capitals.length).sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id)).slice(0, POOL);
  const trail: Country[] = [pick(pool, rng)];
  while (trail.length < STOPS) {
    const cur = trail[trail.length - 1];
    const free = pool.filter((c) => !trail.includes(c));
    const near = free.filter((c) => { const km = distanceKm(cur.centroid, c.centroid); return km >= 600 && km <= 4500; });
    trail.push(pick(near.length ? near : free, rng));
  }
  return {
    week, number: caseNumber(week), villain: Math.floor(rng() * VILLAINS), loot: Math.floor(rng() * LOOT),
    stops: trail.map((c, i) => ({ country: c.id, clues: cluesFor(c, i ? trail[i - 1] : null, rng) })),
  };
}

/**
 * The currency without the country in its name: "Indiase roepie" → "roepie", "US Dollar" → "dollar". Names that
 * are all proper nouns (e.g. "CFA-frank BCEAO") stay as they are.
 */
export function genericCurrency(full: string, lang: 'nl' | 'en'): string {
  // "Emiraten-dirham" → "dirham"
  const words = full.split(/\s+/).filter(Boolean).map((w) => { const tail = w.split('-').pop()!; return w.includes('-') && /^[a-zà-ÿ]/.test(tail) ? tail : w; });
  const lower = words.filter((w) => /^[a-zà-ÿ]/.test(w));
  if (lower.length) return lower.join(' ');
  if (lang === 'en' && words.length > 1) return words[words.length - 1].toLowerCase();
  return full;
}
const currencyName = (tx: T, code: string, fallback: string) => {
  let full = fallback;
  try { full = new Intl.DisplayNames([tx.locale], { type: 'currency' }).of(code) || fallback; } catch { /* fallback */ }
  return genericCurrency(full, tx.lang);
};

/** The clue as a sentence in the current language. */
export function clueText(tx: T, atlas: AtlasData, stop: CaseStop, clue: CaseClue): string {
  const { t } = tx;
  switch (clue.kind) {
    case 'region': return t('detective.clue.region', { region: clue.sub ? t(`sub.${clue.sub}` as never) : tx.continent(clue.continent) });
    case 'travel': return t('detective.clue.travel', { km: tx.num(clue.km), dir: t(`dir.${clue.dir}` as never) });
    case 'culture': {
      const k = CULTURE.find((x) => x.id === clue.id);
      return k ? t(`detective.clue.culture.${k.cat}` as never, { what: tx.lang === 'nl' ? k.nl : k.en }) : '';
    }
    case 'climate': return t('detective.clue.climate', { climate: t(`koppenGroup.${clue.group}` as never) });
    case 'language': return t('detective.clue.language', { lang: tx.language(clue.code, clue.name) });
    case 'currency': return t('detective.clue.currency', { money: currencyName(tx, clue.code, clue.name) });
    case 'flag': return t('detective.clue.flag', { colors: clue.colors.map((k) => t(`color.${k}` as never)).join(', ') });
    case 'letter': {
      const c = atlas.byId.get(stop.country);
      return t('detective.clue.letter', { letter: c?.capitals[0] ? tx.capital(c.capitals[0])[0] : '?' });
    }
  }
}

export type StopStatus = 'open' | 'solved' | 'failed';
export function stopStatus(stop: CaseStop, p: StopProgress | undefined): StopStatus {
  if (!p) return 'open';
  if (p.guesses.includes(stop.country)) return 'solved';
  return p.guesses.length >= MAX_WRONG ? 'failed' : 'open';
}

/** Points for a stop: 100, minus 15 per extra clue and 25 per wrong guess (at least 10 when solved). */
export function stopPoints(stop: CaseStop, p: StopProgress | undefined): number {
  if (stopStatus(stop, p) !== 'solved' || !p) return 0;
  const wrong = p.guesses.filter((g) => g !== stop.country).length;
  const extra = Math.max(0, p.clues - START_CLUES);
  return Math.max(10, 100 - extra * 15 - wrong * 25);
}

export const cluesShown = (stop: CaseStop, p: StopProgress | undefined) => Math.min(stop.clues.length, Math.max(START_CLUES, p?.clues ?? START_CLUES));

/** The first stop that is still open; STOPS when the case is closed. */
export function currentStop(c: DetectiveCase, p: CaseProgress | undefined): number {
  for (let i = 0; i < c.stops.length; i++) if (stopStatus(c.stops[i], p?.stops[i]) === 'open') return i;
  return c.stops.length;
}

export function caseScore(c: DetectiveCase, p: CaseProgress | undefined): number {
  return c.stops.reduce((a, s, i) => a + stopPoints(s, p?.stops[i]), 0);
}

export type CaseRank = 'master' | 'inspector' | 'agent' | 'rookie';
export function caseRank(score: number): CaseRank {
  return score >= 400 ? 'master' : score >= 280 ? 'inspector' : score >= 150 ? 'agent' : 'rookie';
}

/** XP for solving a stop. */
export const stopXp = (points: number) => Math.round(points / 4);

/** Per stop the record with the most actions (a case is played on one device at a time). */
export function mergeCases(a: Record<string, CaseProgress> = {}, b: Record<string, CaseProgress> = {}): Record<string, CaseProgress> {
  const out = { ...a };
  for (const [week, cb] of Object.entries(b)) {
    const ca = out[week];
    if (!ca) { out[week] = cb; continue; }
    const n = Math.max(ca.stops.length, cb.stops.length);
    const size = (s?: StopProgress) => (s ? s.clues + s.guesses.length * 10 : -1);
    out[week] = { stops: Array.from({ length: n }, (_, i) => (size(cb.stops[i]) > size(ca.stops[i]) ? cb.stops[i] : ca.stops[i]) ?? { clues: START_CLUES, guesses: [] }) };
  }
  return out;
}

/** The emoji line for sharing: one square per stop. */
export function caseEmoji(c: DetectiveCase, p: CaseProgress | undefined): string {
  return c.stops.map((s, i) => { const pts = stopPoints(s, p?.stops[i]); return pts >= 85 ? '🟩' : pts >= 50 ? '🟨' : pts > 0 ? '🟧' : '🟥'; }).join('');
}
