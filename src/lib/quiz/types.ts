import type { Continent } from '@/data/types';
import type { Difficulty } from '@/lib/xp';
import type { Skill } from '@/lib/srs';
import type { EstimateSpec } from '@/lib/estimate';

export type QuizModeId =
  | 'hot-cold' | 'hop' | 'find-country' | 'name-country' | 'capitals' | 'flags' | 'silhouettes' | 'neighbors' | 'pinpoint' | 'higher-lower'
  | 'landscape' | 'physical' | 'border' | 'mystery' | 'ranking' | 'master' | 'all-countries' | 'trivia' | 'blitz' | 'learn' | 'culture' | 'skylines' | 'estimate' | 'cities' | 'photo-pin'
  | 'flag-type' | 'flag-match' | 'flag-color' | 'flag-map' | 'flag-minute';
export type GameMode = 'normal' | 'untimed' | 'time-attack' | 'survival' | 'marathon' | 'practice' | 'record' | 'mistakes' | 'review';
export type RegionId = 'world' | Exclude<Continent, 'antarctica' | 'other'> | 'weak' | 'custom';
export type InputMode = 'auto' | 'choice' | 'type';

export interface QuizConfig {
  mode: QuizModeId;
  variant: string;
  region: RegionId;
  customIds?: string[];
  difficulty: Difficulty;
  gameMode: GameMode;
  count: number;
  timeLimit: number; // seconds (time attack / all-countries)
  input: InputMode;
  seed?: string;
  daily?: string; // day key when this is a daily challenge
  /** The questions, laid down beforehand so they are the same in every version of the app (daily challenge, see dailyPlan). */
  plan?: string[];
  dagprik?: string; // day key when this is the Dagprik (lib/dagprik)
  journey?: string; // learning journey stage id
  level?: string; // level id, see lib/levels
  /** id of the friend challenge this quiz answers (lib/challenge) */
  challenge?: string;
  /** theme event this quiz belongs to (`${id}:${year}`, lib/events) */
  event?: string;
  /** boss fight (lib/bosses): the boss's id */
  boss?: string;
  /** An attack in "Verover de wereld" (lib/conquest): all questions are about the country in `focusIds`. */
  conquest?: string;
  /** Spookrace: uid of the friend whose best attempt at this level you race (lib/ghost). */
  ghost?: string;
  /** Only the N best-known countries of the region (used by levels to grow from easy to hard). */
  poolSize?: number;
  /** Countries not to ask about: flags you had in earlier rounds (lib/flagRecent). Part of a challenge, so a friend gets the same questions. */
  avoid?: string[];
  /** preset item ids for "practise these" flows */
  focusIds?: string[];
}

export interface Option { id: string; label: string; flag?: string | null; sub?: string; /** shade of a colour answer */ color?: string }

export type Prompt =
  | { type: 'text' }
  | { type: 'flag'; code: string }
  /** a flag with these fills of its SVG left out (lib/flagGames) */
  | { type: 'flag-gap'; code: string; fills: string[] }
  | { type: 'silhouette'; id: string; rotate: number }
  | { type: 'map'; countryId: string }
  | { type: 'feature'; featureId: string; lng: number; lat: number; /** countries to zoom in on (the whole world without them) */ focus?: string[] }
  | { type: 'image'; wiki: string; caption?: string }
  /** a fact to recognise a place by, and where it lies (a country, or only the continent on the hard levels) */
  | { type: 'clue'; text: string; place: string; flag?: string }
  /** an illustration only: the question also works when the photo cannot be loaded */
  | { type: 'photo'; wiki: string };

interface Base {
  id: string;
  skill: Skill;
  /** item keys this question trains (mastery); for multi-country questions several. */
  items: string[];
  title: string; // main question line
  hint?: string;
  explain?: string;
  focus?: string[]; // country ids the map should frame
  /** A place with a fact (and photo) shown after the answer. */
  story?: { name: string; place: string; text: string; wiki?: string };
  /** How much this question counts in the score of the run (default 1), see runAccuracy in lib/quiz/grade. */
  weight?: number;
}

export interface ChoiceQ extends Base {
  kind: 'choice';
  prompt: Prompt;
  options: Option[];
  answer: string;
  optionStyle?: 'text' | 'flag' | 'country' | 'color';
  compare?: { metric: string; values: Record<string, number>; unit: string };
}
export interface TypeQ extends Base {
  kind: 'type';
  prompt: Prompt;
  /** If set, the answer must resolve to this country id (via names). Otherwise compared to `accepted`. */
  answerCountry?: string;
  /** Other countries that are right too (their flag is practically the same). */
  alsoRight?: string[];
  accepted: string[];
  display: string;
  suggestFrom?: 'countries' | 'capitals' | 'cities';
}
export interface MapClickQ extends Base { kind: 'map-click'; target: string }
export interface HotColdQ extends Base { kind: 'hot-cold'; target: string; maxGuesses: number }
/** Grenshoppen: name countries in any order until start and end connect over land (lib/hop). */
export interface HopQ extends Base { kind: 'hop'; start: string; end: string; /** borders crossed on a shortest route */ steps: number; /** countries in between on one shortest route */ route: string[]; maxGuesses: number }
export interface MapPointQ extends Base {
  kind: 'map-point';
  target: { lng: number; lat: number; featureId?: string; name: string };
  tolerance: number; // km counted as fully correct
  pointScore: boolean; // pinpoint-style distance scoring
  /** Dagprik (lib/dagprik): which pin it is, what it is worth and the story */
  dagprik?: { n: number; max: number; clue: string; story: string; wiki?: string };
  /** "Waar is deze foto?" (lib/photoPin): the photo to place, the country it was taken in and a fact for afterwards */
  photo?: { file: string; page: string; country: string; fact: string };
}
export interface NeighborsQ extends Base { kind: 'neighbors'; country: string; answer: string[] }
export interface BorderQ extends Base { kind: 'border'; from: string; to: string; shortest: string[] }
export interface MysteryQ extends Base { kind: 'mystery'; country: string; clues: { label: string; value: string }[] }
export interface OrderQ extends Base { kind: 'order'; ids: string[]; correct: string[]; metric: string; values: Record<string, number>; unit: string; asc: boolean }
export interface MatchQ extends Base { kind: 'match'; pairs: { left: string; right: string; id: string; /** shown as the left side instead of its text */ flag?: string }[] }
/** Schat het maar: a number to estimate with a slider or by typing; all numbers are in EstimateSpec (lib/estimate). */
export interface EstimateQ extends Base, EstimateSpec { kind: 'estimate'; prompt?: Prompt }

export type Question = ChoiceQ | TypeQ | MapClickQ | MapPointQ | NeighborsQ | BorderQ | MysteryQ | OrderQ | MatchQ | HotColdQ | HopQ | EstimateQ;

export interface AnswerResult {
  countries?: { guesses: string[]; target: string };
  pin?: { from: [number, number]; to: [number, number]; km: number };
  score: number; // 0..1
  correct: boolean;
  given: string;
  /** id of the option or country that was chosen, when the answer was one (lib/mixups) */
  picked?: string;
  expected: string;
  ms: number;
  hints: number;
  points?: number; // mode specific (pinpoint points)
  detail?: string;
  /** per-item scores for multi-item questions (key -> score) */
  itemScores?: Record<string, number>;
}

export const MODE_META: Record<Exclude<QuizModeId, 'learn'>, { icon: string; variants: string[]; regions: boolean; input: boolean; physical?: boolean; defaultCount: number }> = {
  'hot-cold': { icon: 'Thermometer', variants: ['default'], regions: true, input: false, defaultCount: 5 },
  hop: { icon: 'Footprints', variants: ['default'], regions: true, input: false, defaultCount: 5 },
  'find-country': { icon: 'MousePointerClick', variants: ['default'], regions: true, input: false, defaultCount: 10 },
  'name-country': { icon: 'MapPin', variants: ['default'], regions: true, input: true, defaultCount: 10 },
  capitals: { icon: 'Landmark', variants: ['capital-of', 'country-of', 'click', 'match'], regions: true, input: true, defaultCount: 10 },
  flags: { icon: 'Flag', variants: ['flag-to-country', 'country-to-flag'], regions: true, input: true, defaultCount: 10 },
  'flag-type': { icon: 'Keyboard', variants: ['default'], regions: true, input: false, defaultCount: 10 },
  'flag-match': { icon: 'Shuffle', variants: ['default'], regions: true, input: false, defaultCount: 5 },
  'flag-color': { icon: 'Palette', variants: ['default'], regions: true, input: false, defaultCount: 10 },
  'flag-map': { icon: 'Map', variants: ['default'], regions: true, input: false, defaultCount: 10 },
  'flag-minute': { icon: 'Timer', variants: ['mixed'], regions: true, input: false, defaultCount: 0 },
  silhouettes: { icon: 'Shapes', variants: ['normal', 'rotated'], regions: true, input: true, defaultCount: 10 },
  neighbors: { icon: 'Network', variants: ['default'], regions: true, input: false, defaultCount: 5 },
  pinpoint: { icon: 'Crosshair', variants: ['mixed', 'cities', 'capitals', 'peaks', 'lakes', 'rivers', 'islands'], regions: true, input: false, physical: true, defaultCount: 8 },
  'higher-lower': { icon: 'ArrowUpDown', variants: ['mixed', 'population', 'area', 'density', 'elevation', 'borders'], regions: true, input: false, defaultCount: 10 },
  landscape: { icon: 'Mountain', variants: ['default'], regions: true, input: false, defaultCount: 8 },
  physical: { icon: 'Waves', variants: ['mixed', 'rivers', 'seas', 'mountains', 'deserts', 'islands', 'lakes', 'climate', 'straits'], regions: true, input: false, physical: true, defaultCount: 10 },
  border: { icon: 'Route', variants: ['default'], regions: true, input: false, defaultCount: 3 },
  mystery: { icon: 'Search', variants: ['default'], regions: true, input: false, defaultCount: 5 },
  ranking: { icon: 'ListOrdered', variants: ['mixed', 'area', 'population', 'density', 'latitude', 'elevation'], regions: true, input: false, defaultCount: 5 },
  estimate: { icon: 'SlidersHorizontal', variants: ['mixed', 'population', 'area', 'density', 'elevation', 'distance', 'rivers', 'records', 'years'], regions: true, input: false, defaultCount: 10 },
  culture: { icon: 'Utensils', variants: ['mixed', 'food', 'festivals', 'customs'], regions: true, input: false, defaultCount: 10 },
  skylines: { icon: 'Building2', variants: ['mixed', 'city', 'country'], regions: true, input: false, defaultCount: 8 },
  cities: { icon: 'MapPinned', variants: ['mixed', 'city-guess', 'city-country', 'city-numbers', 'city-distance'], regions: true, input: false, defaultCount: 10 },
  'photo-pin': { icon: 'Camera', variants: ['mixed', 'landmark', 'cities', 'nature'], regions: true, input: false, defaultCount: 8 },
  trivia: { icon: 'Lightbulb', variants: ['mixed', 'independence', 'eu', 'euro', 'currency', 'language', 'tld', 'largest-city'], regions: true, input: false, defaultCount: 10 },
  blitz: { icon: 'Timer', variants: ['default'], regions: true, input: false, defaultCount: 0 },
  master: { icon: 'Crown', variants: ['default'], regions: true, input: false, physical: true, defaultCount: 20 },
  'all-countries': { icon: 'Globe2', variants: ['default'], regions: true, input: false, defaultCount: 0 },
};
