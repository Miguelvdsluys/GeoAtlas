import type { Country, Lang, LocalName } from '@/data/types';
import { seeded, shuffle } from '@/lib/random';

export type MatchMode = 'capitals' | 'flags' | 'neighbors' | 'mixed';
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
        ? (['capitals', 'flags', 'neighbors'] as const)[questions.length % 3]
        : mode;
    let candidates: Country[];
    let answer: Country;
    let prompt: LocalName;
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
