import type { Country, Lang, LocalName } from '@/data/types';
import { seeded, shuffle } from '@/lib/random';

export type MatchMode =
  | 'capitals'
  | 'flags'
  | 'neighbors'
  | 'continents'
  | 'population'
  | 'area'
  | 'mixed';
export interface MatchQuestion {
  kind: Exclude<MatchMode, 'mixed'>;
  country: string;
  flag: string;
  prompt: LocalName;
  options: LocalName[];
  correct: number;
}
export interface ServerTime {
  toMillis(): number;
}
export interface MatchRoom {
  host: string;
  mode: MatchMode;
  totalRounds: number;
  seconds: number;
  playerCount: number;
  status: 'lobby' | 'playing' | 'finished' | 'closed';
  phase: 'lobby' | 'question' | 'review' | 'finished' | 'closed';
  round: number;
  createdAt: ServerTime | null;
  updatedAt: ServerTime | null;
}
export interface MatchPlayer {
  uid: string;
  name: string;
  ready: boolean;
  active: boolean;
  lastAnswer: number;
  joinedAt: ServerTime | null;
}
export interface MatchRound extends Omit<MatchQuestion, 'correct'> {
  index: number;
  correct: number | null;
  startedAt: ServerTime | null;
  revealedAt: ServerTime | null;
}
export interface MatchAnswer {
  uid: string;
  choice: number;
  submittedAt: ServerTime | null;
}
export interface MatchScore {
  uid: string;
  name: string;
  active: boolean;
  score: number;
  correct: number;
  answered: number;
  elapsed: number;
  rank: number;
}
export const MAX_PLAYERS = 8;
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function roomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join(
    '',
  );
}
/** Room code for a rematch of `code`: every player can work it out, so nobody has to share a new code. */
export function rematchCode(code: string, attempt: number): string {
  const rng = seeded(`rematch:${code}:${attempt}`);
  return Array.from({ length: 6 }, () => ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length)]).join('');
}
export const REMATCH_ATTEMPTS = 4;
export function parseRoomCode(code: string): string {
  const parsed = code.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(parsed)) throw new Error('invalid-room-code');
  return parsed;
}
export function makeMatchQuestions(
  countries: Country[],
  mode: MatchMode,
  count: number,
  seed: string,
): MatchQuestion[] {
  const rng = seeded(seed);
  const shuffled = shuffle(
    countries.filter((c) => c.capitals.length && c.flag),
    rng,
  );
  const byId = new Map(countries.map((c) => [c.id, c]));
  const questions: MatchQuestion[] = [];
  for (const country of shuffled) {
    const kind =
      mode === 'mixed'
        ? (
            [
              'capitals',
              'flags',
              'neighbors',
              'continents',
              'population',
              'area',
            ] as const
          )[questions.length % 6]
        : mode;
    let candidates: Country[];
    let answer: Country;
    let prompt: LocalName;
    if (kind === 'continents') {
      const continents: Record<string, LocalName> = {
        europe: { nl: 'Europa', en: 'Europe' },
        asia: { nl: 'Azië', en: 'Asia' },
        africa: { nl: 'Afrika', en: 'Africa' },
        'north-america': { nl: 'Noord-Amerika', en: 'North America' },
        'south-america': { nl: 'Zuid-Amerika', en: 'South America' },
        oceania: { nl: 'Oceanië', en: 'Oceania' },
      };
      if (!continents[country.continent]) continue;
      const keys = shuffle(
        [
          country.continent,
          ...shuffle(
            Object.keys(continents).filter((k) => k !== country.continent),
            rng,
          ).slice(0, 3),
        ],
        rng,
      );
      questions.push({
        kind,
        country: country.id,
        flag: '',
        prompt: {
          nl: `Op welk continent ligt ${country.name.nl}?`,
          en: `On which continent is ${country.name.en}?`,
        },
        options: keys.map((k) => continents[k]),
        correct: keys.indexOf(country.continent),
      });
      if (questions.length === count) return questions;
      continue;
    }
    if (kind === 'population' || kind === 'area') {
      const value = (c: Country) =>
        kind === 'population' ? c.population?.value || 0 : c.area || 0;
      const seen = new Set<number>();
      const choices = shuffle(
        countries.filter((c) => value(c) > 0),
        rng,
      )
        .filter((c) => {
          const v = value(c);
          if (seen.has(v)) return false;
          seen.add(v);
          return true;
        })
        .slice(0, 4);
      if (choices.length < 4) continue;
      const best = choices.reduce((a, b) => (value(a) > value(b) ? a : b));
      questions.push({
        kind,
        country: best.id,
        flag: '',
        prompt:
          kind === 'area'
            ? {
                nl: 'Welk land heeft de grootste oppervlakte?',
                en: 'Which country has the largest area?',
              }
            : {
                nl: 'Welk land heeft de meeste inwoners?',
                en: 'Which country has the largest population?',
              },
        options: choices.map((c) => c.name),
        correct: choices.indexOf(best),
      });
      if (questions.length === count) return questions;
      continue;
    }
    if (kind === 'neighbors') {
      const neighbors = country.borders
        .map((id) => byId.get(id))
        .filter((c): c is Country => !!c);
      if (!neighbors.length) continue;
      answer = shuffle(neighbors, rng)[0];
      candidates = countries.filter(
        (c) => c.id !== country.id && !country.borders.includes(c.id),
      );
      prompt = {
        nl: `Welk land grenst aan ${country.name.nl}?`,
        en: `Which country borders ${country.name.en}?`,
      };
    } else {
      answer = country;
      candidates = countries.filter(
        (c) =>
          c.id !== country.id &&
          (kind === 'flags' ||
            (c.capitals.length &&
              c.capitals[0].nl !== country.capitals[0].nl &&
              c.capitals[0].en !== country.capitals[0].en)),
      );
      prompt =
        kind === 'flags'
          ? {
              nl: 'Van welk land is deze vlag?',
              en: 'Which country has this flag?',
            }
          : {
              nl: `Wat is de hoofdstad van ${country.name.nl}?`,
              en: `What is the capital of ${country.name.en}?`,
            };
    }
    const options = shuffle(
      [answer, ...shuffle(candidates, rng).slice(0, 3)],
      rng,
    );
    if (options.length !== 4) continue;
    questions.push({
      kind,
      country: country.id,
      flag: kind === 'flags' ? country.flag : '',
      prompt,
      options: options.map((c) =>
        kind === 'capitals'
          ? { nl: c.capitals[0].nl, en: c.capitals[0].en }
          : c.name,
      ),
      correct: options.findIndex((c) => c.id === answer.id),
    });
    if (questions.length === count) return questions;
  }
  throw new Error('not-enough-questions');
}
export function roundPoints(
  round: MatchRound,
  answer: MatchAnswer,
  seconds: number,
): number {
  if (
    round.correct === null ||
    answer.choice !== round.correct ||
    !round.startedAt ||
    !answer.submittedAt
  )
    return 0;
  const elapsed =
    Math.floor(answer.submittedAt.toMillis()) -
    Math.floor(round.startedAt.toMillis());
  if (elapsed < 0 || elapsed > seconds * 1000) return 0;
  return 1000 + Math.floor(500 * (1 - elapsed / (seconds * 1000)));
}
export function matchScoreboard(
  players: MatchPlayer[],
  rounds: MatchRound[],
  answers: Record<number, MatchAnswer[]>,
  seconds: number,
  livePoints: Record<number, Record<string, number>> = {},
): MatchScore[] {
  const rows = players
    .map((p) => {
      let score = 0,
        correct = 0,
        answered = 0,
        elapsed = 0;
      for (const round of rounds) {
        const live = livePoints[round.index]?.[p.uid];
        if (live !== undefined) {
          score += live;
          answered++;
          if (live > 0) correct++;
          continue;
        }
        if (round.correct === null) continue;
        const answer = answers[round.index]?.find((a) => a.uid === p.uid);
        if (!answer?.submittedAt || !round.startedAt) continue;
        const points = roundPoints(round, answer, seconds);
        score += points;
        answered++;
        if (points > 0) correct++;
        elapsed += Math.max(
          0,
          Math.min(
            seconds * 1000,
            Math.floor(answer.submittedAt.toMillis()) -
              Math.floor(round.startedAt.toMillis()),
          ),
        );
      }
      return {
        uid: p.uid,
        name: p.name,
        active: p.active,
        score,
        correct,
        answered,
        elapsed,
        rank: 0,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.correct - a.correct ||
        a.uid.localeCompare(b.uid),
    );
  let rank = 0;
  return rows.map((r, i) => {
    if (
      !i ||
      r.score !== rows[i - 1].score ||
      r.correct !== rows[i - 1].correct
    )
      rank = i + 1;
    return { ...r, rank };
  });
}
export function remainingSeconds(
  round: MatchRound | undefined,
  seconds: number,
  now = Date.now(),
): number {
  if (!round?.startedAt) return seconds;
  return Math.max(
    0,
    Math.min(
      seconds,
      Math.ceil((round.startedAt.toMillis() + seconds * 1000 - now) / 1000),
    ),
  );
}
export const questionText = (
  question: MatchQuestion | MatchRound,
  lang: Lang,
) => question.prompt[lang];
