import { MAX_SHARED_GHOSTS, decodeTrail, ghostKey, trailCorrect, trailTime } from './ghost';
import { leagueState, mondayOf } from './league';
import { addDays, dayKey } from '@/lib/random';
import { liveStreak, type DailyResult, type ProgressData, type QuizRecord } from '@/state/progress';
import { DAGPRIK_MAX, sum } from './dagprik';
import { isPackedLevel, type LevelResult } from './levels';
import { allShareKey, decodeAllRun } from './allRun';
import type { AtlasData } from '@/data/types';
import { computeStats, lastDays } from '@/lib/stats';

export interface SocialProfile {
  name: string;
  active: boolean;
}
export interface SocialStats {
  xp: number;
  week: string;
  weekXp: number;
  division?: number;
  day: string;
  dailyScore: number;
  answers: number;
  correct: number;
  quizzes: number;
  badges: number;
  streak: number;
  lastDay: string;
}
/** Extra statistics shared with friends for comparisons (separate document, see firestore.rules). */
export interface SocialDetail {
  knowledge: number; // 0-100
  practised: number;
  mCountries: number;
  mCapitals: number;
  mFlags: number;
  mShapes: number;
  /** Knowledge per continent (0-100), in the order of CONTINENTS */
  continents: number[];
  /** Strength per skill (0-100), in the order of DETAIL_SKILLS */
  skills: number[];
  /** XP per day for the 14 days up to dayEnd (oldest first) */
  days: number[];
  dayEnd: string;
  avgMs: number;
  bestStreak: number;
  perfect: number;
  dailyCount: number;
  dailyAvg: number; // 0-100, -1 without daily challenges
}
export const DETAIL_SKILLS = ['loc', 'cap', 'flag', 'shape', 'nb', 'fact', 'phys', 'pin'] as const;
export function socialDetail(p: ProgressData, atlas: AtlasData, today = dayKey()): SocialDetail {
  const s = computeStats(p, atlas);
  const pct = (v: number) => Math.max(0, Math.min(100, Math.round(v * 100)));
  const daily = Object.values(p.daily);
  return {
    knowledge: pct(s.knowledge),
    practised: s.practised,
    mCountries: s.masteredCountries,
    mCapitals: s.masteredCapitals,
    mFlags: s.masteredFlags,
    mShapes: s.masteredShapes,
    continents: s.continents.map((c) => pct(c.value)),
    skills: DETAIL_SKILLS.map((k) => pct(s.skills.find((x) => x.skill === k)?.strength ?? 0)),
    days: lastDays(p, 14, today).map((d) => d.xp),
    dayEnd: today,
    avgMs: Math.round(s.avgMs),
    bestStreak: p.streak.best || 0,
    perfect: p.counters.perfect || 0,
    dailyCount: daily.length,
    dailyAvg: daily.length ? pct(daily.reduce((a, d) => a + d.score, 0) / daily.length) : -1,
  };
}
export interface Friendship {
  id: string;
  from: string;
  to: string;
  status: 'pending' | 'accepted';
}
export type Ranking = 'xp' | 'weekXp' | 'dailyScore';
/** Shortest name search, and the most results of one search (the Firestore rules allow no more). */
export const NAME_SEARCH_MIN = 2;
export const NAME_SEARCH_LIMIT = 20;
/** A player name as it is searched: without capitals, accents or double spaces. */
export function nameKey(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
}
/** Names are not unique: the last characters of the friend code tell players with the same name apart. */
export const codeTail = (uid: string) => uid.slice(-4);
export const friendCode = (uid: string) => `GA-${uid}`;
export function parseFriendCode(code: string): string {
  const uid = code.trim().replace(/^GA-/, '');
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) throw new Error('invalid-code');
  return uid;
}
export function weekKey(today = dayKey()): string {
  return mondayOf(today);
}
export function socialStats(p: ProgressData, today = dayKey()): SocialStats {
  const { week, weekXp, division } = leagueState(p.activity, today);
  const activities = Object.values(p.activity);
  return {
    xp: p.xp,
    week,
    weekXp,
    division,
    day: today,
    dailyScore: p.daily[today] ? Math.round(p.daily[today].score * 100) : -1,
    answers: activities.reduce((n, d) => n + d.answers, 0),
    correct: activities.reduce((n, d) => n + d.correct, 0),
    quizzes: p.counters.quizzes || 0,
    badges: Object.keys(p.achievements).length,
    streak: liveStreak(p.streak, today),
    lastDay: p.streak.lastDay || '',
  };
}
/** Daily-challenge score (0-100) per day for the last DAILY_DAYS days, so friends can compare earlier days too. */
/** `times` (milliseconds per day) lets friends see who was faster when the score is the same. */
export interface SocialDaily { days: Record<string, number>; times?: Record<string, number> }
export const DAILY_DAYS = 120;
/** Times are rounded to tenths of a second and capped at a day; nothing else about the run is shared. */
const shareMs = (ms: number | undefined) => (ms && ms > 0 && Number.isFinite(ms) ? Math.min(86_400_000, Math.round(ms / 100) * 100) : undefined);
export function socialDaily(p: ProgressData, today = dayKey()): SocialDaily {
  const from = addDays(today, -(DAILY_DAYS - 1));
  const days: Record<string, number> = {};
  const times: Record<string, number> = {};
  for (const [d, r] of Object.entries(p.daily)) {
    if (d < from || d > today) continue;
    days[d] = Math.max(0, Math.min(100, Math.round(r.score * 100)));
    const ms = dailyMs(r, p.quizzes);
    if (ms) times[d] = ms;
  }
  return Object.keys(times).length ? { days, times } : { days };
}
const PACK_KEY = 'pack';
const packLevel = (id: string, score: number, ms?: number) => `${id}=${score}${ms ? `@${ms}` : ''}`;
/** A friend's levels document with the packed levels (see socialLevels) next to the others. */
export function unpackLevels(d: SocialLevels): SocialLevels {
  const pack = d.levels?.[PACK_KEY];
  if (typeof pack !== 'string') return d;
  const { [PACK_KEY]: _, ...levels } = d.levels;
  const times = { ...d.times };
  for (const part of pack.split(';')) {
    const m = /^([a-z-]+:\d+)=(\d{1,3})(?:@(\d+))?$/.exec(part);
    if (!m || Number(m[2]) > 100) continue;
    levels[m[1]] = Number(m[2]);
    if (m[3]) times[m[1]] = Number(m[3]);
  }
  return { ...d, levels, times };
}
/** Best score (0-100) per played quiz level, shared with friends so they can compare a level after playing it. */
export interface SocialLevels { levels: Record<string, number | string>; times?: Record<string, number> }
export function socialLevels(p: ProgressData): SocialLevels {
  const levels: Record<string, number | string> = {};
  const times: Record<string, number> = {};
  const played = Object.entries(p.levels ?? {}).filter(([, r]) => r.plays > 0);
  // The document holds at most 250 entries (firestore.rules), fewer than there are levels: levels added after the first
  // ten of a quiz, and those of newer quizzes, share one entry. Older app versions skip it.
  const packed: string[] = [];
  for (const [id, r] of played) {
    if (isPackedLevel(id)) { packed.push(packLevel(id, Math.round(r.best * 100), levelMs(r))); continue; }
    levels[id] = Math.round(r.best * 100);
    const ms = levelMs(r);
    if (ms) times[id] = ms;
  }
  if (packed.length) levels[PACK_KEY] = packed.join(';');
  // "Alle landen": most countries named per region and time limit, with the time of that run (lib/allRun)
  const all = Object.entries(p.records).filter(([k]) => k.startsWith('all:'));
  for (const [k, r] of all.slice(0, 40)) {
    const [, region, limit] = k.split(':');
    const run = decodeAllRun(p.records[`allrun:${region}:${limit}`]?.value);
    const key = allShareKey(region, Number(limit));
    levels[key] = Math.max(r.value, run?.named ?? 0);
    if (run && run.named >= r.value && run.ms > 0) times[key] = shareMs(run.ms)!;
  }
  // your latest Dagprik, "day=points@time": friends compare today's (lib/dagprik)
  const [pinDay, pins] = Object.entries(p.dagprik ?? {}).sort(([x], [y]) => y.localeCompare(x))[0] ?? [];
  if (pinDay && pins) { const ms = shareMs(pins.ms); levels[DAGPRIK_KEY] = `${pinDay}=${sum(pins.pins)}${ms ? `@${ms}` : ''}`; }
  // ghosts of the most recently played levels, under their own keys (lib/ghost); the document holds at most 250 entries
  const room = Math.min(MAX_SHARED_GHOSTS, 244 - (played.length - packed.length) - Math.min(all.length, 40));
  played.filter(([, r]) => r.ghost).sort((a, b) => b[1].ts - a[1].ts).slice(0, Math.max(0, room)).forEach(([id, r]) => { levels[ghostKey(id)] = r.ghost!; });
  return Object.keys(times).length ? { levels, times } : { levels };
}
const DAGPRIK_KEY = 'dagprik';
/** A friend's Dagprik of `day` from their levels document, or null when they have not played it (or an older app). */
export function friendDagprik(levels: SocialLevels['levels'] | undefined, day: string): { points: number; ms?: number } | null {
  const m = /^(\d{4}-\d{2}-\d{2})=(\d{1,4})(?:@(\d{1,8}))?$/.exec(String(levels?.[DAGPRIK_KEY] ?? ''));
  if (!m || m[1] !== day || Number(m[2]) > DAGPRIK_MAX) return null;
  return { points: Number(m[2]), ...(m[3] ? { ms: Number(m[3]) } : {}) };
}
/** Time of a daily run; runs from before the time was kept with the result take it from the quiz history (saved at the same moment). */
export function dailyMs(r: DailyResult, quizzes: QuizRecord[]): number | undefined {
  return shareMs(r.ms ?? quizzes.find((q) => q.daily && q.durationMs > 0 && Math.abs(q.ts - r.ts) < 5000)?.durationMs);
}
/** Time of the best attempt of a level. */
export const levelMs = (r: LevelResult) => shareMs(r.bestMs ?? ghostMs(r.ghost, r.best));
/** Levels played before `bestMs` was kept: the ghost trail is the best attempt, so its time counts when its score matches. */
function ghostMs(ghost: string | undefined, best: number): number | undefined {
  const trail = decodeTrail(ghost);
  if (!trail.length || Math.round((trailCorrect(trail) / trail.length) * 100) !== Math.round(best * 100)) return undefined;
  return trailTime(trail);
}
export function rankingValue(
  stats: SocialStats,
  metric: Ranking,
  today = dayKey(),
) {
  if (metric === 'weekXp')
    return stats.week === weekKey(today) ? stats.weekXp : 0;
  if (metric === 'dailyScore')
    return stats.day === today ? stats.dailyScore : -1;
  return stats.xp;
}
export function rankFriends<T extends { uid: string; stats: SocialStats }>(
  people: T[],
  metric: Ranking,
  today = dayKey(),
) {
  const rows = people
    .filter((p) => rankingValue(p.stats, metric, today) >= 0)
    .sort(
      (a, b) =>
        rankingValue(b.stats, metric, today) -
          rankingValue(a.stats, metric, today) || a.uid.localeCompare(b.uid),
    );
  let rank = 0;
  return rows.map((p, i) => {
    if (
      !i ||
      rankingValue(p.stats, metric, today) !==
        rankingValue(rows[i - 1].stats, metric, today)
    )
      rank = i + 1;
    return { ...p, rank, value: rankingValue(p.stats, metric, today) };
  });
}
