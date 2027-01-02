import type { QuizModeId } from './types';

export type Mode = Exclude<QuizModeId, 'learn'>;
/**
 * The quiz types in groups, from the basics everyone starts with to the mixed challenges at the end. Tegen de klok and
 * Wereldmeester mix every subject, so they come after the subjects themselves; Warmer of kouder is a guessing puzzle
 * like Mystery Country, not a basic quiz.
 * Everything about flags is together (Miguel's wish); Vlag tekenen has its own page and gets a card there too.
 */
export const QUIZ_GROUPS: { id: 'basics' | 'flags' | 'map' | 'facts' | 'photos' | 'challenges'; modes: Mode[] }[] = [
  { id: 'basics', modes: ['find-country', 'name-country', 'capitals', 'silhouettes', 'neighbors'] },
  { id: 'flags', modes: ['flags', 'flag-type', 'flag-match', 'flag-color', 'flag-map', 'flag-minute'] },
  { id: 'map', modes: ['pinpoint', 'physical', 'border', 'hop'] },
  { id: 'facts', modes: ['trivia', 'cities', 'estimate', 'higher-lower', 'ranking'] },
  { id: 'photos', modes: ['photo-pin', 'culture', 'skylines', 'landscape'] },
  { id: 'challenges', modes: ['mystery', 'hot-cold', 'blitz', 'master', 'all-countries'] },
];
