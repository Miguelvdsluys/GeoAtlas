/**
 * Weektoernooi: every week a knock-out tournament with you and up to seven friends. A duel is the daily challenge of
 * one day: the higher score goes through. The final is always on Friday; with more players the rounds before it are on
 * Wednesday and Monday. Everything follows from the daily scores friends already share, so nothing extra is stored.
 */
import { addDays } from '@/lib/random';
import { hashString } from '@/lib/random';
import { mondayOf } from '@/lib/league';

export const MAX_PLAYERS = 8;
export interface TPlayer { uid: string; name: string; me?: boolean }
/** Score 0-100 of a player's daily challenge on a day, or null when not played. */
export type ScoreOf = (uid: string, day: string) => number | null;

export type MatchState = 'upcoming' | 'live' | 'done';
export interface TMatch {
  round: number;
  day: string;
  a: TPlayer | null;
  b: TPlayer | null;
  sa: number | null;
  sb: number | null;
  state: MatchState;
  /** Set once the match is decided (or a bye). */
  winner: TPlayer | null;
  /** Decided by lot because both had the same score. */
  lot?: boolean;
}
export interface Tournament { week: string; players: TPlayer[]; rounds: TMatch[][]; champion: TPlayer | null; days: string[] }

/** Days of the rounds: the final on Friday, the semi-final on Wednesday, the quarter-final on Monday. */
export function roundDays(week: string, rounds: number): string[] {
  const all = [addDays(week, 0), addDays(week, 2), addDays(week, 4)];
  return all.slice(3 - rounds);
}

/** A fixed draw for the week (the same however often you look), from the players' ids. */
export function draw(week: string, players: TPlayer[]): TPlayer[] {
  return players.slice(0, MAX_PLAYERS).map((p) => ({ p, h: hashString(`${week}:${p.uid}`) })).sort((x, y) => x.h - y.h || x.p.uid.localeCompare(y.p.uid)).map((x) => x.p);
}

export function buildTournament(day: string, players: TPlayer[], score: ScoreOf, today = day): Tournament {
  const week = mondayOf(day);
  // the players with the most XP take part when there are more than eight; the caller sorts them
  const seeded = draw(week, players);
  const size = seeded.length <= 2 ? 2 : seeded.length <= 4 ? 4 : 8;
  const nRounds = Math.log2(size);
  const days = roundDays(week, nRounds);
  // byes go to the first players of the draw: fill slots so that every bye meets an empty slot
  const slots: (TPlayer | null)[] = Array(size).fill(null);
  const byes = size - seeded.length;
  let k = 0;
  for (let m = 0; m < size / 2; m++) {
    slots[m * 2] = seeded[k++] ?? null;
    if (m >= byes) slots[m * 2 + 1] = seeded[k++] ?? null;
  }
  const rounds: TMatch[][] = [];
  // `known` is false while the earlier match that sends a player here is not decided yet
  let entrants = slots.map((p) => ({ p, known: true }));
  for (let r = 0; r < nRounds; r++) {
    const d = days[r];
    const matches: TMatch[] = [];
    for (let i = 0; i < entrants.length; i += 2) {
      const x = entrants[i], y = entrants[i + 1];
      matches.push(x.known && y.known ? playMatch(r, d, x.p, y.p, score, today, week)
        : { round: r, day: d, a: x.known ? x.p : null, b: y.known ? y.p : null, sa: null, sb: null, state: 'upcoming', winner: null });
    }
    rounds.push(matches);
    entrants = matches.map((m) => ({ p: m.winner, known: m.state === 'done' }));
  }
  const final = rounds[rounds.length - 1][0];
  return { week, players: seeded, rounds, champion: final.state === 'done' ? final.winner : null, days };
}

function playMatch(round: number, day: string, a: TPlayer | null, b: TPlayer | null, score: ScoreOf, today: string, week: string): TMatch {
  const base = { round, day, a, b, sa: null as number | null, sb: null as number | null };
  // a player without an opponent goes through (bye); an empty slot against an empty slot gives nobody
  if (!a || !b) return { ...base, state: 'done', winner: a ?? b };
  const sa = score(a.uid, day), sb = score(b.uid, day);
  const state: MatchState = day > today ? 'upcoming' : day === today && (sa === null || sb === null) ? 'live' : 'done';
  const m: TMatch = { ...base, sa: day > today ? null : sa, sb: day > today ? null : sb, state, winner: null };
  if (state !== 'done') return m;
  const va = sa ?? -1, vb = sb ?? -1;
  if (va !== vb) return { ...m, winner: va > vb ? a : b };
  // the same score: a fixed coin toss for this match
  const coin = hashString(`${week}:${round}:${a.uid}:${b.uid}`) % 2 === 0;
  return { ...m, winner: coin ? a : b, lot: true };
}

/** Your match on a day, if you still play in the tournament then. */
export function myMatch(t: Tournament, day: string): TMatch | null {
  for (const r of t.rounds) for (const m of r) if (m.day === day && (m.a?.me || m.b?.me) && m.a && m.b) return m;
  return null;
}

/** How far you got: the round you were knocked out in, or 'champion'. */
export function myResult(t: Tournament): { out: number | null; champion: boolean } {
  if (t.champion?.me) return { out: null, champion: true };
  for (const r of t.rounds) for (const m of r) if (m.state === 'done' && m.a && m.b && (m.a.me || m.b.me) && !m.winner?.me) return { out: m.round, champion: false };
  return { out: null, champion: false };
}
