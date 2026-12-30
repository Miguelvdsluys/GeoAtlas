import type { QuizConfig } from './quiz/types';

/**
 * "Verover de wereld": a week on one world map with friends. You take a country by answering questions about it, and
 * someone else takes it over with a better result. The same limits are enforced in firestore.rules (match /conquests).
 */
export const CONQUEST_DAYS = 7;
export const CONQUEST_ATTACKS = 10; // attacks per game day
/** Questions per attack in a new game, and the correct answers needed for any country. */
export const CONQUEST_QUESTIONS = 10;
export const CONQUEST_MIN = 7;
/** Games from before there were ten questions carry no number: they finish with five questions, three of them right. */
export const OLD_QUESTIONS = 5;
export const OLD_MIN = 3;
export const CONQUEST_MAX_PLAYERS = 8;
/** How long the result of a finished game stays visible. */
export const CONQUEST_KEEP_DAYS = 14;
const DAY = 86_400_000;

export interface ConquestGame {
  id: string;
  host: string;
  hostName: string;
  /** everyone invited, including the host; the position decides a player's colour */
  members: string[];
  /** members who accepted the invitation */
  joined: string[];
  startedAt: number;
  /** questions per attack, the same for the whole week */
  questions: number;
}
export interface ConquestPlayer {
  uid: string;
  name: string;
  /** game day (0-6) of the last attack, and the attacks used on that day */
  day: number;
  used: number;
  /** country of an attack that is not finished yet, '' without one */
  land: string;
}
export interface ConquestLand {
  id: string;
  owner: string;
  /** previous owner, '' when the country was still free */
  from: string;
  correct: number;
  ms: number;
  takes: number;
  at: number;
}
export interface ConquestScore { correct: number; ms: number }
export type AttackResult = 'taken' | 'held' | 'missed' | 'over';

export const endsAt = (g: Pick<ConquestGame, 'startedAt'>) => g.startedAt + CONQUEST_DAYS * DAY;
export const isRunning = (g: Pick<ConquestGame, 'startedAt'>, now = Date.now()) => now < endsAt(g);
/** Game days count from the moment the game started, so they are the same in every time zone. */
export const gameDay = (g: Pick<ConquestGame, 'startedAt'>, now = Date.now()) => Math.max(0, Math.min(CONQUEST_DAYS - 1, Math.floor((now - g.startedAt) / DAY)));
/** When new attacks become available, or null on the last day. */
export function nextAttacksAt(g: Pick<ConquestGame, 'startedAt'>, now = Date.now()): number | null {
  const day = gameDay(g, now);
  return day >= CONQUEST_DAYS - 1 ? null : g.startedAt + (day + 1) * DAY;
}
export function attacksLeft(g: Pick<ConquestGame, 'startedAt'>, p: Pick<ConquestPlayer, 'day' | 'used'> | undefined, now = Date.now()): number {
  if (!p || !isRunning(g, now)) return 0;
  return gameDay(g, now) > p.day ? CONQUEST_ATTACKS : Math.max(0, CONQUEST_ATTACKS - p.used);
}
/** The day and number of the next attack, or null when today's attacks are used up. */
export function nextAttack(g: Pick<ConquestGame, 'startedAt'>, p: Pick<ConquestPlayer, 'day' | 'used'>, now = Date.now()): { day: number; used: number } | null {
  const day = gameDay(g, now);
  if (day > p.day) return { day, used: 1 };
  return p.used < CONQUEST_ATTACKS ? { day: p.day, used: p.used + 1 } : null;
}

export const minCorrect = (g: Pick<ConquestGame, 'questions'>) => (g.questions === OLD_QUESTIONS ? OLD_MIN : CONQUEST_MIN);

/** Enough for a free country, and better than the owner's result: more correct answers, or as many but faster. */
export function takesLand(r: ConquestScore, land: ConquestScore | undefined, min: number): boolean {
  if (r.correct < min) return false;
  return !land || r.correct > land.correct || (r.correct === land.correct && r.ms < land.ms);
}

export interface Standing { uid: string; name: string; lands: number; correct: number; rank: number }
/** Most countries first; with the same number, the most correct answers in them. Equal on both shares a place. */
export function standings(players: Pick<ConquestPlayer, 'uid' | 'name'>[], lands: ConquestLand[], valid: (id: string) => boolean = () => true): Standing[] {
  const by = new Map(players.map((p) => [p.uid, { uid: p.uid, name: p.name, lands: 0, correct: 0, rank: 1 }]));
  for (const l of lands) {
    const s = by.get(l.owner);
    if (!s || !valid(l.id)) continue;
    s.lands += 1;
    s.correct += l.correct;
  }
  const rows = [...by.values()].sort((a, b) => b.lands - a.lands || b.correct - a.correct || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { const p = rows[i - 1]; r.rank = p && p.lands === r.lands && p.correct === r.correct ? p.rank : i + 1; });
  return rows;
}

/** Counts a game once, however often you look at its result (counters are merged between devices by the highest value). */
export const conquestWinKey = (gameId: string) => `conquest:win:${gameId}`;
export const conquestWins = (counters: Record<string, number>) => Object.keys(counters).filter((k) => k.startsWith('conquest:win:') && counters[k] > 0).length;
/** First place in a game in which at least one other player attacked too: beating friends who never played is no win. */
export function isConquestWin(uid: string, players: Pick<ConquestPlayer, 'uid' | 'name' | 'used'>[], table: Standing[]): boolean {
  return players.some((p) => p.uid !== uid && p.used > 0) && table.some((r) => r.uid === uid && r.rank === 1 && r.lands > 0);
}

/** One clearly different colour per player, readable on the light and the dark map. */
export const CONQUEST_COLORS = ['#2ba881', '#e4643c', '#3f7fdc', '#d9a016', '#9460d8', '#dc5797', '#1b9fb5', '#93643f'];
export const conquestColor = (g: Pick<ConquestGame, 'members'>, uid: string) => CONQUEST_COLORS[g.members.indexOf(uid)] ?? '#8894a0';

/** The quiz of one attack. The key makes every attack different, and lets a half-finished one continue. */
export function attackConfig(g: Pick<ConquestGame, 'id' | 'questions'>, uid: string, p: Pick<ConquestPlayer, 'day' | 'used' | 'land'>): QuizConfig {
  const key = `${g.id}:${uid}:${p.day}:${p.used}:${p.land}`;
  return {
    mode: 'master', variant: 'default', region: 'world', focusIds: [p.land], difficulty: 'advanced', gameMode: 'normal',
    count: g.questions, timeLimit: 90, input: 'choice', seed: `conquest:${key}`, conquest: key,
  };
}
