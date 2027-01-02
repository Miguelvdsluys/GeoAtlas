/**
 * A game with a page of its own (Provincies en staten, Teken het land, Tijdreis, Oude vlaggen) that is left halfway is
 * kept on the device, like the quizzes in lib/quiz/resume. Opening the same level or the same free game again continues
 * at the next question. Only answers that were given are kept; XP, stars and records are for the end of a round.
 */
import { LEVEL_GAMES, gameLevelById, type GameLevel, type LevelGame } from './gameLevels';
import { RESUME_DAYS } from './quiz/resume';

export const GAME_RESUME_STORE = 'geoatlas-game-resume';
const MAX_AGE = RESUME_DAYS * 86400000;

export interface GameSnapshot {
  /** the id of the level (`regions:3`), or `free:<game>:<what you chose>` */
  key: string;
  ts: number;
  /** the questions of the round in their order, each as a line of text */
  round: string[];
  /** what was answered so far; always less than the whole round */
  given: unknown[];
  /** what was already drawn or tapped for the question on screen */
  draft?: unknown;
}

export const freeKey = (game: LevelGame, what: string) => `free:${game}:${what}`;

const alive = (s: GameSnapshot | undefined, now: number): s is GameSnapshot =>
  !!s && now - s.ts < MAX_AGE && Array.isArray(s.round) && Array.isArray(s.given) && s.given.length > 0 && s.given.length < s.round.length;
function readAll(): Record<string, GameSnapshot> {
  try {
    const all = JSON.parse(localStorage.getItem(GAME_RESUME_STORE) || '{}') as Record<string, GameSnapshot>;
    return all && typeof all === 'object' ? all : {};
  } catch { return {}; }
}
function writeAll(all: Record<string, GameSnapshot>) {
  try {
    if (Object.keys(all).length) localStorage.setItem(GAME_RESUME_STORE, JSON.stringify(all));
    else localStorage.removeItem(GAME_RESUME_STORE);
  } catch { /* storage full or unavailable: the game just can't be continued */ }
}

export function loadGame(key: string, now = Date.now()): GameSnapshot | null {
  const s = readAll()[key];
  return alive(s, now) ? s : null;
}
/** Every game that can still be continued. */
export const listGames = (now = Date.now()): GameSnapshot[] => Object.values(readAll()).filter((s) => alive(s, now));
export function saveGame(s: GameSnapshot) {
  const all = readAll();
  for (const [k, v] of Object.entries(all)) if (!alive(v, s.ts)) delete all[k];
  all[s.key] = s;
  writeAll(all);
}
export function clearGame(key: string) {
  const all = readAll();
  if (!(key in all)) return;
  delete all[key];
  writeAll(all);
}

/** Which game a key belongs to, and the link that continues it. Null for something this version doesn't know. */
export function openGame(key: string): { game: (typeof LEVEL_GAMES)[number]; level?: GameLevel; /** free play: the parts of what you chose */ free: string[]; to: string } | null {
  const [a, b, ...free] = key.split(':');
  const game = LEVEL_GAMES.find((g) => g.game === (a === 'free' ? b : a));
  if (!game) return null;
  if (a === 'free') return { game, free, to: game.game === 'regions' ? `${game.to}?c=${free[0]}&go=${free.slice(1).join(':')}` : `${game.to}?view=free&go=${free.join(':')}` };
  const level = gameLevelById(game.game, key);
  return level ? { game, level, free: [], to: `${game.to}?go=${key}` } : null;
}
