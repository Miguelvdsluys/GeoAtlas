import { MODE_META, type QuizConfig, type QuizModeId } from './quiz/types';

/**
 * Theme events: short, seasonal quizzes around something that is going on (winter, New Year, King's Day…).
 * Everyone plays the same questions (seeded per event and year). Finishing one with 70% or more earns a stamp
 * that counts towards an event banner and title.
 */
export interface ThemeEvent {
  id: string;
  /** first and last day, as MM-DD (the range may wrap around New Year) */
  from: string;
  to: string;
  /** only in these years (all years when missing) */
  years?: number[];
  icon: string;
  mode: Exclude<QuizModeId, 'learn'>;
  variant?: string;
  countries?: string[];
  region?: QuizConfig['region'];
  count?: number;
}

export const EVENT_PASS = 0.7;

export const EVENTS: ThemeEvent[] = [
  { id: 'newyear', from: '12-26', to: '01-07', icon: 'PartyPopper', mode: 'find-country',
    countries: ['KIR', 'NZL', 'TON', 'WSM', 'FJI', 'AUS', 'JPN', 'KOR', 'CHN', 'PHL', 'IDN', 'IND', 'ARE', 'RUS', 'GBR', 'BRA', 'USA', 'CAN', 'MEX', 'CHL'] },
  { id: 'winter', from: '12-01', to: '12-25', icon: 'Snowflake', mode: 'flags',
    countries: ['NOR', 'SWE', 'FIN', 'ISL', 'DNK', 'EST', 'LVA', 'LTU', 'RUS', 'CAN', 'CHE', 'AUT', 'MNG', 'KAZ', 'KGZ', 'NPL', 'BTN', 'AND', 'LIE', 'SVK'] },
  { id: 'carnival', from: '02-10', to: '03-05', icon: 'Drama', mode: 'capitals', variant: 'capital-of',
    countries: ['BRA', 'ITA', 'TTO', 'DEU', 'BEL', 'NLD', 'ESP', 'CUB', 'DOM', 'COL', 'BOL', 'URY', 'HTI', 'FRA', 'CHE', 'PRT', 'MLT', 'HRV', 'SVN', 'PAN'] },
  { id: 'kingsday', from: '04-20', to: '04-30', icon: 'Crown', mode: 'flags',
    countries: ['NLD', 'BEL', 'GBR', 'ESP', 'SWE', 'NOR', 'DNK', 'LUX', 'LIE', 'MCO', 'JPN', 'THA', 'MAR', 'JOR', 'SAU', 'BTN', 'LSO', 'SWZ', 'KHM', 'BRN', 'MYS', 'OMN', 'KWT', 'QAT', 'BHR', 'TON'] },
  { id: 'earth', from: '04-18', to: '04-26', icon: 'Mountain', mode: 'physical', region: 'world' },
  { id: 'africa', from: '05-20', to: '05-31', icon: 'Sun', mode: 'find-country', region: 'africa' },
  { id: 'football', from: '06-10', to: '07-15', years: [2026, 2028, 2030], icon: 'Trophy', mode: 'flags',
    countries: ['ARG', 'BRA', 'FRA', 'DEU', 'ESP', 'ITA', 'GBR', 'NLD', 'PRT', 'BEL', 'HRV', 'URY', 'MEX', 'USA', 'CAN', 'JPN', 'KOR', 'MAR', 'SEN', 'COL', 'CHE', 'DNK', 'NGA', 'GHA', 'AUS'] },
  { id: 'summer', from: '07-16', to: '08-31', icon: 'Palmtree', mode: 'capitals', variant: 'capital-of',
    countries: ['ESP', 'ITA', 'GRC', 'HRV', 'PRT', 'TUR', 'FRA', 'CYP', 'MLT', 'EGY', 'THA', 'IDN', 'MEX', 'CUB', 'DOM', 'MNE', 'ALB', 'TUN', 'MAR', 'BGR'] },
  { id: 'olympics', from: '07-07', to: '07-30', years: [2028], icon: 'Medal', mode: 'find-country',
    countries: ['GRC', 'FRA', 'USA', 'GBR', 'SWE', 'BEL', 'NLD', 'DEU', 'FIN', 'AUS', 'ITA', 'JPN', 'MEX', 'CAN', 'RUS', 'KOR', 'ESP', 'CHN', 'BRA'] },
  { id: 'autumn', from: '10-15', to: '11-05', icon: 'Leaf', mode: 'find-country', region: 'north-america' },
];

const md = (day: string) => day.slice(5);

/** Whether the event runs on `day`, and the year it belongs to (the year it started in). */
export function eventYear(e: ThemeEvent, day: string): number | null {
  const y = Number(day.slice(0, 4)), m = md(day);
  const wraps = e.from > e.to;
  let year: number | null = null;
  if (!wraps) year = m >= e.from && m <= e.to ? y : null;
  else if (m >= e.from) year = y;
  else if (m <= e.to) year = y - 1;
  if (year === null || (e.years && !e.years.includes(year))) return null;
  return year;
}

export function activeEvents(day: string): { event: ThemeEvent; year: number; key: string; daysLeft: number }[] {
  const out = [];
  for (const e of EVENTS) {
    const year = eventYear(e, day);
    if (year === null) continue;
    const endYear = e.from > e.to ? year + 1 : year;
    const end = Date.UTC(endYear, Number(e.to.slice(0, 2)) - 1, Number(e.to.slice(3)));
    const now = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)));
    out.push({ event: e, year, key: `${e.id}:${year}`, daysLeft: Math.round((end - now) / 86_400_000) + 1 });
  }
  return out;
}

export function eventConfig(e: ThemeEvent, year: number): QuizConfig {
  return {
    mode: e.mode, variant: e.variant ?? MODE_META[e.mode].variants[0], region: e.countries ? 'custom' : e.region ?? 'world', customIds: e.countries,
    difficulty: 'medium', gameMode: 'normal', count: e.count ?? 10, timeLimit: 90, input: 'choice', seed: `event:${e.id}:${year}`, event: `${e.id}:${year}`,
  };
}

/** Counter key in the progress for a finished event. */
export const eventCounter = (key: string) => `event:${key}`;
export const eventsDone = (counters: Record<string, number>) => Object.keys(counters).filter((k) => k.startsWith('event:') && counters[k] > 0).length;
