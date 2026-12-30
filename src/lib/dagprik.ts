/**
 * Dagprik: a daily game of its own, next to Warmer of kouder. Five places to pin on the map, the same for everyone,
 * from easy to hard; the later ones are worth more (1000 points in total). After every pin follows a short story.
 * On its first two days (29 and 30 December 2026) it was the second half of the daily challenge.
 */
import type { AtlasData } from '@/data/types';
import type { T } from '@/i18n';
import type { AnswerResult, MapPointQ, Question, QuizConfig } from '@/lib/quiz/types';
import type { ProgressData } from '@/state/progress';
import { DAGPRIK_PLACES, type DagprikPlace } from '@/data/dagprik';
import { daysBetween, seeded, shuffle } from '@/lib/random';
import { hasPhoto } from '@/lib/photos';

/** First day with a Dagprik; the order of the places is counted from here. */
export const DAGPRIK_FROM = '2026-12-29';
/** What each pin is worth. */
export const PIN_POINTS = [100, 150, 200, 250, 300];
export const PINS = PIN_POINTS.length;
export const DAGPRIK_MAX = PIN_POINTS.reduce((a, b) => a + b, 0);
/** Average worth of a pin: the weight of a pin in the score of the run is relative to this. */
const POINTS_PER_QUESTION = DAGPRIK_MAX / PINS;

/** The run of one day, played in the quiz runner. */
export const dagprikConfig = (day: string): QuizConfig => ({
  mode: 'pinpoint', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: PINS,
  timeLimit: 0, input: 'choice', seed: `dagprik:${day}`, dagprik: day,
});

/** Points per pin for every day you played, also from when the pins were part of the daily challenge. */
export function dagprikRuns(p: Pick<ProgressData, 'daily' | 'dagprik'>): Record<string, number[]> {
  const old = Object.entries(p.daily).flatMap(([day, r]) => (r.pins?.length ? [[day, r.pins] as const] : []));
  return { ...Object.fromEntries(old), ...Object.fromEntries(Object.entries(p.dagprik ?? {}).map(([day, r]) => [day, r.pins])) };
}

// one fixed order per level, so the days follow each other without repeats
const ORDER = DAGPRIK_PLACES.map((list, i) => shuffle(list, seeded(`dagprik:${i}`)));

/**
 * The five places of a day. Every place comes back after about a month; each time round the levels shift against each
 * other, so the same five don't return together.
 */
export function dagprikPlaces(day: string): DagprikPlace[] {
  const d = Math.max(0, daysBetween(DAGPRIK_FROM, day));
  return ORDER.map((list, level) => list[(d + Math.floor(d / list.length) * level) % list.length]);
}

/** Score 0..1 for a pin: full marks within 50 km, then falling off gently, so a good guess always earns something. */
export function pinScore(km: number): number {
  return km <= 50 ? 1 : Math.round(Math.exp(-(km - 50) / 1500) * 100) / 100;
}

export function dagprikQuestion(day: string, n: number, atlas: AtlasData, tx: T): MapPointQ {
  const p = dagprikPlaces(day)[n];
  const lang = tx.lang === 'nl' ? 'nl' : 'en';
  const max = PIN_POINTS[n];
  return {
    id: `dagprik-${day}-${n}`, kind: 'map-point', skill: 'pin', items: [`pin:city:${p.c}:${p.name.en}`],
    title: p.name[lang], target: { lng: p.lng, lat: p.lat, name: `${p.name[lang]} (${tx.name(atlas.byId.get(p.c))})` },
    tolerance: 50, pointScore: true, weight: max / POINTS_PER_QUESTION,
    dagprik: { n: n + 1, max, clue: p.clue[lang], story: p.story[lang], ...(p.wiki && hasPhoto(p.wiki) ? { wiki: p.wiki } : {}) },
  };
}

export const pinPoints = (score: number, max: number) => Math.round(score * max);

/** Points per pin of a finished run (empty when the run had no Dagprik). */
export function dagprikPoints(done: { q: Question; r: Pick<AnswerResult, 'score'> }[]): number[] {
  return done.flatMap(({ q, r }) => (q.kind === 'map-point' && q.dagprik ? [pinPoints(r.score, q.dagprik.max)] : []));
}

export const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** A Dagprik to share: "📍 GeoAtlas · Dagprik 2026-12-31", then "742/1000 🎯🟢🟡🟢🔴". */
export function dagprikShare(points: number[], title: string, day: string): string {
  const dots = points.map((p, i) => { const s = p / PIN_POINTS[i]; return s >= 0.95 ? '🎯' : s >= 0.7 ? '🟢' : s >= 0.35 ? '🟡' : '🔴'; });
  return `📍 GeoAtlas · ${title} ${day}\n${sum(points)}/${DAGPRIK_MAX} ${dots.join('')}`;
}
