/**
 * What a quiz has already had: the countries, cities and answers of its questions, and the countries it showed as
 * answer options. Kept in the same set as the subjects of the generators (GenContext.used), so a quiz that is
 * continued later still knows it.
 */
import type { AtlasData } from '@/data/types';
import type { Question } from './types';

const PREFIX = 'had:';
export function countHad(used: Set<string>, what: string): number {
  let n = 0;
  while (used.has(`${PREFIX}${what}#${n + 1}`)) n++;
  return n;
}
export const markHad = (used: Set<string>, what: string): void => { used.add(`${PREFIX}${what}#${countHad(used, what) + 1}`); };
/** Only the subjects of the generators: a next level may show the same countries again. */
export const forgetHad = (used: Set<string>): string[] => [...used].filter((k) => !k.startsWith(PREFIX));

/** The countries a question is about, plus its answer when that is something else (a year, a currency, a city). */
export function questionSubjects(q: Question, atlas: AtlasData): string[] {
  const out = new Set<string>();
  for (const key of q.items) for (const part of key.split(':')) if (atlas.byId.has(part)) out.add(part);
  if (q.story) out.add(`=${q.story.name}`);
  if (q.kind === 'choice') {
    if (atlas.byId.has(q.answer)) out.add(q.answer);
    if (q.optionStyle === 'text') out.add(`=${q.options.find((o) => o.id === q.answer)?.label}`);
  }
  if (q.kind === 'type') out.add(q.answerCountry ?? `=${q.display}`);
  if (q.kind === 'map-point' && q.photo) out.add(q.photo.country);
  return [...out];
}
/** How much of this question the quiz already had (0: all new); the same country again is worse than the same year. `later`: countries that are still to come. */
export const repeats = (used: Set<string>, q: Question, atlas: AtlasData, later: string[] = []): number =>
  questionSubjects(q, atlas).reduce((n, s) => n + (countHad(used, s) + (later.includes(s) ? 1 : 0)) * (s.startsWith('=') ? 1 : 3), 0);
