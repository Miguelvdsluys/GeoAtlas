/**
 * Party mode: 2 to 6 players share one phone. Each turn one player answers a few questions, then passes the phone
 * on. Everyone gets their own questions (so nobody can copy), all of the same kind. No account or internet needed.
 */
import type { Country } from '@/data/types';
import { MATCH_MODES, makeMatchQuestions, type MatchMode, type MatchQuestion, type MatchScore } from '@/lib/multiplayer';

export const PARTY_MODES: MatchMode[] = MATCH_MODES.filter((m) => m !== 'map' && m !== 'hot-cold');
export const MIN_PLAYERS = 2;
export const MAX_PARTY = 6;
export const PER_TURN = 5;
export const PARTY_SECONDS = 20;

export interface PartyPlayer { name: string; score: number; correct: number; answered: number; ms: number }

/** Questions per player and turn: `[turn][player]` → PER_TURN questions. */
export function partyQuestions(countries: Country[], mode: MatchMode, players: number, turns: number, seed: string): MatchQuestion[][][] {
  const need = players * turns * PER_TURN;
  const list = makeMatchQuestions(countries, mode, need + Math.ceil(need / 8) + 4, seed).filter((q) => q.kind !== 'map');
  const out: MatchQuestion[][][] = [];
  let i = 0;
  for (let t = 0; t < turns; t++) {
    const turn: MatchQuestion[][] = [];
    for (let p = 0; p < players; p++) { turn.push(list.slice(i, i + PER_TURN)); i += PER_TURN; }
    out.push(turn);
  }
  return out;
}

/** 100 points for a correct answer, plus up to 50 for speed. */
export function partyPoints(correct: boolean, ms: number, seconds = PARTY_SECONDS): number {
  if (!correct) return 0;
  const left = Math.max(0, 1 - ms / (seconds * 1000));
  return 100 + Math.floor(50 * left);
}

export function addAnswer(p: PartyPlayer, correct: boolean, ms: number): PartyPlayer {
  return { ...p, score: p.score + partyPoints(correct, ms), correct: p.correct + (correct ? 1 : 0), answered: p.answered + 1, ms: p.ms + Math.min(ms, PARTY_SECONDS * 1000) };
}

/** Scores in the shape the podium of live matches uses (ties share a rank). */
export function partyScores(players: PartyPlayer[]): MatchScore[] {
  const rows = players.map((p, i) => ({ uid: `p${i}`, name: p.name, active: true, score: p.score, correct: p.correct, answered: p.answered, elapsed: p.ms, rank: 0 }))
    .sort((a, b) => b.score - a.score || b.correct - a.correct || a.uid.localeCompare(b.uid));
  let rank = 0;
  return rows.map((r, i) => {
    if (!i || r.score !== rows[i - 1].score || r.correct !== rows[i - 1].correct) rank = i + 1;
    return { ...r, rank };
  });
}

/** Cleans up the names: trimmed, at most 20 characters, and "Speler N" for empty ones. */
export function partyNames(names: string[], fallback: (n: number) => string): string[] {
  return names.map((n, i) => n.trim().slice(0, 20) || fallback(i + 1));
}
