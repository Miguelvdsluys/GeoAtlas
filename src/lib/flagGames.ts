/** The flag games under the "Vlaggen" heading on the Quizzen page. */
import FILLS from '@/data/flagFills.json';
import { SAME_FLAG } from '@/data/tricks';
import type { AnswerResult, Question, QuizConfig, QuizModeId } from '@/lib/quiz/types';
import type { ProgressData } from '@/state/progress';

/** Quizzes against the clock: always timed, so without levels, challenges or continuing later. */
export const isMinuteMode = (mode: QuizModeId) => mode === 'blitz' || mode === 'flag-minute';

/** Countries whose flag is practically the same as this one (Chad and Romania): either name is right. */
export function sameFlags(id: string): string[] {
  return [...SAME_FLAG].map((k) => k.split('~')).filter((p) => p.includes(id)).map(([a, b]) => (a === id ? b : a));
}

// ------------------------------------------------------------------------------- Kleur de vlag
export type FillName = 'red' | 'white' | 'blue' | 'lightblue' | 'green' | 'yellow' | 'orange' | 'black';
/** A colour that can be left out of a flag: its name, its shade, and the fills in the flag's SVG that paint it. */
export interface FlagFill { name: FillName; hex: string; fills: string[] }
const RAW = FILLS as unknown as Record<string, [FillName, string, string[]][] | undefined>;
export const flagFills = (id: string): FlagFill[] => (RAW[id] ?? []).map(([name, hex, fills]) => ({ name, hex, fills }));

/** Shades for the wrong answers. */
export const FILL_SHADES: Record<FillName, string> = {
  red: '#d52b1e', white: '#ffffff', blue: '#1f3f8f', lightblue: '#6cb4e4', green: '#128a3e', yellow: '#fcd116', orange: '#f77f00', black: '#111111',
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const shadeGap = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
/** The colours that can stand next to the right one as a wrong answer: never one you can hardly tell from it. */
export const wrongFills = (right: FlagFill): FillName[] =>
  (Object.keys(FILL_SHADES) as FillName[]).filter((n) => n !== right.name && shadeGap(FILL_SHADES[n], right.hex) >= 80);

/** The flag's SVG with the given fills replaced by a checkerboard, as in a picture editor where nothing is painted. */
export function withoutFills(svg: string, fills: string[]): string {
  const gone = new Set(fills);
  const pattern = '<defs><pattern id="ga-gone" width="60" height="60" patternUnits="userSpaceOnUse"><path fill="#eef1f4" d="M0 0h60v60H0z"/><path fill="#b4bcc6" d="M0 0h30v30H0zM30 30h30v30H30z"/></pattern></defs>';
  return svg
    .replace(/((?:fill|stroke|stop-color)=")([^"]+)(")/g, (m, a: string, token: string, b: string) => (gone.has(token) ? `${a}url(#ga-gone)${b}` : m))
    .replace(/<svg[^>]*>/, (m) => m + pattern);
}

// ------------------------------------------------------------------------------- badges
/** What a finished flag game adds to the counters behind its badges. Practice rounds (with hints) don't count. */
export function flagGameCounters(cfg: Pick<QuizConfig, 'mode' | 'gameMode'>, list: { q: Question; r: Pick<AnswerResult, 'correct'> }[]): Record<string, number> {
  if (cfg.gameMode === 'practice') return {};
  const right = list.filter((d) => d.r.correct).length;
  switch (cfg.mode) {
    case 'flag-type': return { 'flagtype:correct': right };
    case 'flag-match': return { 'flagmatch:perfect': right };
    case 'flag-color': return { 'flagcolor:correct': right };
    case 'flag-map': return { 'flagmap:correct': right };
    default: return {};
  }
}
/** Best minute with flags from the whole world (a handful of countries you picked yourself would be too easy). */
export const flagMinuteBest = (p: Pick<ProgressData, 'records'>) =>
  Math.max(0, ...Object.entries(p.records).filter(([k]) => k.startsWith('quiz:flag-minute:world:')).map(([, v]) => v.value));
