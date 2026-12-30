/**
 * Jaaroverzicht: your GeoAtlas year in numbers (like a "Wrapped"), computed from the progress on the device.
 * Only what is kept per day or with a date counts for a year; a few totals (countries you know) are "at the end".
 */
import type { AtlasData, Continent } from '@/data/types';
import type { ProgressData } from '@/state/progress';
import { countryMastery } from '@/lib/srs';
import { puzzleTarget } from '@/lib/hotcold';
import { travelIds } from '@/lib/travel';

export type Persona = 'flags' | 'capitals' | 'maps' | 'shapes' | 'speed' | 'night' | 'early' | 'traveller' | 'steady' | 'social' | 'allround' | `cont:${Continent}`;

export interface Wrapped {
  year: number;
  days: number;
  xp: number;
  answers: number;
  correct: number;
  minutes: number;
  quizzes: number;
  longestRun: number;
  bestDay: { day: string; xp: number } | null;
  bestMonth: { month: number; xp: number } | null;
  /** XP per month (January first). */
  months: number[];
  /** Active days of the year (for the year grid). */
  activeDays: string[];
  /** The three quiz types you played most. */
  topModes: { mode: string; n: number }[];
  /** Countries you know well (mastery level 3 or more). */
  knownIds: string[];
  topMode: { mode: string; n: number } | null;
  hardest: { id: string; n: number } | null;
  daily: { n: number; avg: number };
  hotcold: number;
  badges: number;
  known: number;
  topContinent: Continent | null;
  travelNew: number;
  travelTotal: number;
  matches: number;
  persona: Persona;
}

const MODE_PERSONA: Record<string, Persona> = {
  flags: 'flags', capitals: 'capitals', 'find-country': 'maps', 'name-country': 'maps', pinpoint: 'maps', 'photo-pin': 'maps', silhouettes: 'shapes', blitz: 'speed',
};
const CONTS: Continent[] = ['europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'];

/** The year to show: the current one from December on (and all year), the previous one in January. */
export function wrappedYear(now = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}
/** Whether the dashboard shows the year overview banner (1 December to 31 January). */
export const wrappedSeason = (now = new Date()) => now.getMonth() === 11 || now.getMonth() === 0;

/** Years with any activity, newest first. */
export function wrappedYears(p: ProgressData): number[] {
  return [...new Set(Object.keys(p.activity).map((d) => Number(d.slice(0, 4))))].filter((y) => y > 2000).sort((a, b) => b - a);
}

export function computeWrapped(p: ProgressData, atlas: AtlasData, year: number): Wrapped {
  const y = String(year);
  const days = Object.entries(p.activity).filter(([d, a]) => d.startsWith(y) && (a.answers > 0 || a.xp > 0)).sort(([a], [b]) => a.localeCompare(b));
  let xp = 0, answers = 0, correct = 0, minutes = 0, quizzes = 0;
  const months = new Array(12).fill(0);
  let bestDay: Wrapped['bestDay'] = null;
  for (const [d, a] of days) {
    xp += a.xp; answers += a.answers; correct += a.correct; minutes += a.minutes || a.ms / 60000; quizzes += a.quizzes;
    months[Number(d.slice(5, 7)) - 1] += a.xp;
    if (!bestDay || a.xp > bestDay.xp) bestDay = { day: d, xp: a.xp };
  }
  // the longest run of consecutive active days within the year
  let longestRun = 0, run = 0, prev = 0;
  for (const [d] of days) {
    const t = Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
    run = prev && t - prev === 86400000 ? run + 1 : 1;
    longestRun = Math.max(longestRun, run);
    prev = t;
  }
  const bm = months.reduce((best, v, i) => (v > (best?.xp ?? 0) ? { month: i + 1, xp: v } : best), null as Wrapped['bestMonth']);
  const yq = p.quizzes.filter((q) => q.day.startsWith(y));
  const modeCount = new Map<string, number>();
  for (const q of yq) if (q.mode !== 'daily' && q.mode !== 'dagprik' && q.mode !== 'boss' && q.mode !== 'conquest') modeCount.set(q.mode, (modeCount.get(q.mode) ?? 0) + 1);
  const modesSorted = [...modeCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const topModeE = modesSorted[0];
  const miss = new Map<string, number>();
  for (const q of yq) for (const m of q.mistakes) { const id = m.key.split(':').slice(1).join(':'); if (atlas.byId.get(id)?.sovereign) miss.set(id, (miss.get(id) ?? 0) + 1); }
  const hardestE = [...miss].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const dailies = Object.entries(p.daily).filter(([d]) => d.startsWith(y)).map(([, r]) => r.score);
  const hotcold = Object.entries(p.puzzles ?? {}).filter(([d, g]) => d.startsWith(y) && g.includes(puzzleTarget(atlas, d).id)).length;
  const badges = Object.values(p.achievements).filter((ts) => new Date(ts).getFullYear() === year).length;
  const known = atlas.playable.filter((c) => countryMastery(p.items, c.id).level >= 3);
  const byCont = CONTS.map((c) => ({ c, share: known.filter((k) => k.continent === c).length / Math.max(1, atlas.playable.filter((k) => k.continent === c).length) })).sort((a, b) => b.share - a.share);
  const topContinent = byCont[0]?.share > 0 ? byCont[0].c : null;
  const been = travelIds(p.travel, 'been');
  const travelNew = been.filter((id) => new Date(p.travel![id].ts).getFullYear() === year).length;
  const matches = (p.matches ?? []).filter((m) => new Date(m.ts).getFullYear() === year).length;
  const w: Omit<Wrapped, 'persona'> = {
    year, days: days.length, xp, answers, correct, minutes: Math.round(minutes), quizzes, longestRun, bestDay, bestMonth: bm,
    months, activeDays: days.map(([d]) => d), topModes: modesSorted.slice(0, 3).map(([mode, n]) => ({ mode, n })), knownIds: known.map((c) => c.id),
    topMode: topModeE ? { mode: topModeE[0], n: topModeE[1] } : null, hardest: hardestE ? { id: hardestE[0], n: hardestE[1] } : null,
    daily: { n: dailies.length, avg: dailies.length ? dailies.reduce((a, b) => a + b, 0) / dailies.length : 0 }, hotcold, badges,
    known: known.length, topContinent, travelNew, travelTotal: been.length, matches,
  };
  return { ...w, persona: personaFor(w, p, yq.map((q) => q.ts)) };
}

function personaFor(w: Omit<Wrapped, 'persona'>, p: ProgressData, stamps: number[]): Persona {
  const hours = stamps.map((ts) => new Date(ts).getHours());
  const night = hours.filter((h) => h >= 23 || h < 4).length, early = hours.filter((h) => h >= 5 && h < 7).length;
  if (stamps.length >= 10 && night / stamps.length >= 0.3) return 'night';
  if (stamps.length >= 10 && early / stamps.length >= 0.25) return 'early';
  if (w.travelNew >= 5) return 'traveller';
  if (w.longestRun >= 30) return 'steady';
  if (w.matches >= 15) return 'social';
  const share = w.topMode && w.quizzes ? w.topMode.n / Math.max(1, stamps.length) : 0;
  if (w.topMode && share >= 0.35 && MODE_PERSONA[w.topMode.mode]) return MODE_PERSONA[w.topMode.mode];
  if (w.topContinent) return `cont:${w.topContinent}`;
  void p;
  return 'allround';
}

/** Four answers for "how many days did you play?": the real number and three others, in order. */
export function dayOptions(days: number, rng: () => number): number[] {
  const out = new Set([days]);
  const spread = Math.max(3, Math.round(days * 0.35));
  for (let i = 0; out.size < 4 && i < 20; i++) {
    const v = Math.max(1, Math.min(366, days + Math.round((rng() < 0.5 ? -1 : 1) * spread * (0.6 + rng()))));
    out.add(v);
  }
  for (let v = days + 1; out.size < 4; v++) out.add(v);
  return [...out].sort((a, b) => a - b);
}

/** Four countries for "which country did you get wrong most?": the real one and three others you also played. */
export function hardestOptions(atlas: AtlasData, hardest: string, rng: () => number): string[] {
  const c = atlas.byId.get(hardest);
  const same = atlas.playable.filter((x) => x.id !== hardest && x.continent === c?.continent);
  const pool = same.length >= 3 ? same : atlas.playable.filter((x) => x.id !== hardest);
  const picks = new Set<string>();
  while (picks.size < 3) picks.add(pool[Math.floor(rng() * pool.length)].id);
  const out = [hardest, ...picks];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Playful comparisons for the time you spent. */
export function timeFacts(minutes: number): { key: 'film' | 'flight' | 'coffee' | 'walk'; n: number }[] {
  return [
    { key: 'film' as const, n: Math.round(minutes / 120) },
    { key: 'flight' as const, n: Math.round((minutes / 60 / 8) * 10) / 10 },
    { key: 'walk' as const, n: Math.round((minutes / 60) * 5) },
    { key: 'coffee' as const, n: Math.round(minutes / 5) },
  ].filter((f) => f.n >= 1);
}

/** Counter that marks the overview of a year as opened (then it moves from the dashboard to the profile). */
export const wrappedSeenKey = (year: number) => `wrapped:seen:${year}`;
