/**
 * Party mode: 2 to 6 players share one phone. Each turn one player answers a few questions, then passes the phone
 * on. Everyone gets their own questions (so nobody can copy), all of the same kind. No account or internet needed.
 */
import type { AtlasData, Country } from '@/data/types';
import type { T } from '@/i18n';
import { MATCH_MODES, makeMatchQuestions, type MatchMode, type MatchQuestion, type MatchScore } from '@/lib/multiplayer';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import type { EstimateQ } from '@/lib/quiz/types';
import { seeded } from '@/lib/random';

/** The kinds of the live matches you can play on one phone, plus "Schat het maar", which only exists here. */
export type PartyMode = MatchMode | 'estimate';
export type PartyQuestion = MatchQuestion | EstimateQ;
export const PARTY_MODES: PartyMode[] = MATCH_MODES.filter((m) => m !== 'map' && m !== 'hot-cold').flatMap((m): PartyMode[] => (m === 'mixed' ? [m, 'estimate'] : [m]));
export const MIN_PLAYERS = 2;
export const MAX_PARTY = 6;
export const PER_TURN = 5;
export const PARTY_SECONDS = 20;
/** Sliding to a number takes a little longer than tapping an answer. */
export const ESTIMATE_SECONDS = 30;
export const isEstimate = (q: PartyQuestion): q is EstimateQ => q.kind === 'estimate';
export const partySeconds = (q: PartyQuestion) => (isEstimate(q) ? ESTIMATE_SECONDS : PARTY_SECONDS);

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

/** Different estimates about well-known countries and places, for the whole party. */
export function partyEstimates(atlas: AtlasData, tx: T, count: number, seed: string): EstimateQ[] {
  const cfg = { mode: 'estimate', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count, timeLimit: 0, input: 'auto', poolSize: 90 } as const;
  const ctx: GenContext = { atlas, physGeoms: null, items: {}, mistakes: [], tx, rng: seeded(seed), cfg, used: new Set(), index: 0 };
  const out: EstimateQ[] = [];
  for (let i = 0; i < count; i++) { const q = nextQuestion(ctx); if (q?.kind === 'estimate') out.push(q); }
  return out;
}

/** The questions of a party game: `[turn][player]`. In the mixed game the last question of every turn is an estimate. */
export function partyGame(atlas: AtlasData, tx: T, mode: PartyMode, players: number, turns: number, seed: string): PartyQuestion[][][] {
  const estimates = partyEstimates(atlas, tx, mode === 'estimate' ? players * turns * PER_TURN : mode === 'mixed' ? players * turns : 0, `${seed}:estimate`);
  const base: PartyQuestion[][][] = mode === 'estimate'
    ? Array.from({ length: turns }, () => Array.from({ length: players }, () => [])) : partyQuestions(atlas.playable, mode, players, turns, seed);
  if (!estimates.length) return base;
  return base.map((turn) => turn.map((qs) => {
    const own = estimates.splice(0, mode === 'estimate' ? PER_TURN : 1);
    return [...qs.slice(0, PER_TURN - own.length), ...own];
  }));
}

/** 100 points for a correct answer, plus up to 50 for speed. */
export function partyPoints(correct: boolean, ms: number, seconds = PARTY_SECONDS): number {
  if (!correct) return 0;
  const left = Math.max(0, 1 - ms / (seconds * 1000));
  return 100 + Math.floor(50 * left);
}

/** An estimate: up to 100 points for how close it is, and the speed bonus only when it is right. */
export function estimatePoints(score: number, correct: boolean, ms: number): number {
  return Math.round(100 * score) + (correct ? partyPoints(true, ms, ESTIMATE_SECONDS) - 100 : 0);
}

export function addAnswer(p: PartyPlayer, correct: boolean, ms: number, points = partyPoints(correct, ms), seconds = PARTY_SECONDS): PartyPlayer {
  return { ...p, score: p.score + points, correct: p.correct + (correct ? 1 : 0), answered: p.answered + 1, ms: p.ms + Math.min(ms, seconds * 1000) };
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
