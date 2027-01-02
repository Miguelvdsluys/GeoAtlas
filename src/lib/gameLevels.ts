/**
 * Levels of the games with a page of their own (Provincies en staten, Teken het land, Tijdreis, Oude vlaggen). What a level asks is
 * written out in data/gameLevels.ts; the results are kept next to those of the quiz levels (`regions:3`), so stars,
 * badges and the comparison with friends work the same.
 */
import { DRAW_LADDER, HISTORY_LEVELS, OLD_FLAG_LEVELS, REGION_LEVELS, type DrawLevelData, type HistoryLevelData, type OldFlagLevelData, type RegionLevelData } from '@/data/gameLevels';
import { MASTER_LEVEL, currentIn, ladderStars, starsFor, type LevelResult, type Tier } from './levels';

interface LevelData { regions: RegionLevelData; draw: DrawLevelData; history: HistoryLevelData; 'old-flags': OldFlagLevelData }
export type LevelGame = keyof LevelData;
export interface GameLevel<G extends LevelGame = LevelGame> {
  /** `${game}:${number}`; the number is fixed and not the place */
  id: string;
  game: G;
  /** place in the ladder, 1-based */
  n: number;
  tier: Tier;
  master: boolean;
  count: number;
  data: LevelData[G];
}
const ladder = <G extends LevelGame>(game: G, list: LevelData[G][]): GameLevel<G>[] =>
  list.map((data, i) => ({ id: `${game}:${data.id}`, game, n: i + 1, tier: data.tier, master: data.id === MASTER_LEVEL, count: data.ask.length, data }));
const LADDERS: { [G in LevelGame]: GameLevel<G>[] } = { regions: ladder('regions', REGION_LEVELS), draw: ladder('draw', DRAW_LADDER), history: ladder('history', HISTORY_LEVELS), 'old-flags': ladder('old-flags', OLD_FLAG_LEVELS) };
/** Page and name (i18n) of every game with levels. */
export const LEVEL_GAMES: { game: LevelGame; to: string; icon: string; title: 'regions.title' | 'draw.title' | 'history.title' | 'oldflags.title' }[] = [
  { game: 'regions', to: '/regions', icon: 'MapPinned', title: 'regions.title' },
  { game: 'draw', to: '/draw-country', icon: 'PencilLine', title: 'draw.title' },
  { game: 'history', to: '/time-travel', icon: 'Hourglass', title: 'history.title' },
  { game: 'old-flags', to: '/old-flags', icon: 'Flag', title: 'oldflags.title' },
];
export const TOTAL_GAME_LEVELS = LEVEL_GAMES.reduce((n, g) => n + LADDERS[g.game].length, 0);

export const gameLevels = <G extends LevelGame>(game: G): GameLevel<G>[] => LADDERS[game];
export const gameLevelById = <G extends LevelGame>(game: G, id: string | null | undefined): GameLevel<G> | undefined => LADDERS[game].find((d) => d.id === id) as GameLevel<G> | undefined;
type Results = Record<string, LevelResult>;
export const gameStars = (levels: Results, game: LevelGame) => ladderStars(LADDERS[game], levels);
export const currentGameLevel = (levels: Results, game: LevelGame): GameLevel | undefined => currentIn<GameLevel>(LADDERS[game], levels);
/** Opens the explanation of this level. */
export const gameLevelUrl = (def: GameLevel) => `${LEVEL_GAMES.find((g) => g.game === def.game)!.to}?level=${def.id}`;

export interface GameOutcome { pct: number; stars: number; prevStars: number }
/** Scores are whole percentages, so you see exactly what counts for the stars. */
export const levelPct = (score: number) => Math.round(score * 100);
export const outcomeOf = (def: GameLevel, score: number, prev: LevelResult | undefined): GameOutcome => ({ pct: levelPct(score), stars: starsFor(levelPct(score) / 100, def.id), prevStars: prev?.stars ?? 0 });
