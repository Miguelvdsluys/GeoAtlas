/**
 * Which flags each level of the flag games asks about. Drawing them per level at random gave every game the same
 * well-known flags; here they are dealt out: on the same level no two flag games share a flag (nor with the
 * Vlaggenquiz), and within a game a flag only returns when the others have had their turn.
 */
import type { Country } from '@/data/types';
import { flagFills, sameFlags } from '@/lib/flagGames';
import { levelsByStep, type LevelDef } from '@/lib/levels';
import type { Difficulty } from '@/lib/xp';
import { seeded } from '@/lib/random';

export const DEALT_MODES = ['flag-type', 'flag-match', 'flag-color', 'flag-map'] as const;
export type DealtMode = (typeof DEALT_MODES)[number];
export const isDealtMode = (m: string): m is DealtMode => (DEALT_MODES as readonly string[]).includes(m);

/** Pairs in one question of Vlaggen koppelen. */
export const matchPairs = (d: Difficulty) => (d === 'beginner' ? 5 : 6);
/** Flags one question uses. */
export const flagsPerQuestion = (mode: string, d: Difficulty) => (mode === 'flag-match' ? matchPairs(d) : 1);
/** Can this game ask about this country? Tiny countries have no shape to recognise, a few flags no colour to leave out. */
export function flagFits(mode: string, c: Country, d: Difficulty): boolean {
  if (!c.cca2) return false;
  if (mode === 'flag-color') return flagFills(c.id).length > 0;
  if (mode === 'flag-map') return (c.area ?? 0) > 300 || d === 'expert';
  return true;
}

/** Levels back in which a game does not repeat a flag, as long as there are others. */
const GAP = 3;
/** Level id -> the countries it asks about. `quizFlags`: what the Vlaggenquiz asks on the level at step n. */
export function dealFlags(poolOf: (d: LevelDef) => Country[], quizFlags: (n: number) => Set<string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const count = new Map<string, number>();
  const last = new Map<string, number>();
  const places = levelsByStep('flag-type').length;
  for (let n = 1; n <= places; n++) {
    const taken = new Set<string>();
    const quiz = quizFlags(n);
    // games about one part of the world choose first, the ones with the whole world have plenty left
    const defs = DEALT_MODES.map((m) => levelsByStep(m)[n - 1]).sort((a, b) => Number(a.region === 'world') - Number(b.region === 'world'));
    for (const d of defs) {
      const rng = seeded(`deal:${d.id}`);
      const need = d.count * flagsPerQuestion(d.mode, d.difficulty);
      const cost = (c: Country) => {
        const k = `${d.mode}:${c.id}`;
        return (quiz.has(c.id) ? 1000 : 0) + Math.max(0, GAP + 1 - (n - (last.get(k) ?? -99))) * 100 + (count.get(k) ?? 0) * 10 + rng() * 9;
      };
      const list = poolOf(d).filter((c) => !taken.has(c.id) && flagFits(d.mode, c, d.difficulty)).map((c) => ({ id: c.id, cost: cost(c) })).sort((a, b) => a.cost - b.cost);
      const chosen: string[] = [];
      for (const { id } of list) {
        if (chosen.length === need) break;
        if (!sameFlags(id).some((s) => taken.has(s))) { chosen.push(id); taken.add(id); }
      }
      for (const id of chosen) { const k = `${d.mode}:${id}`; count.set(k, (count.get(k) ?? 0) + 1); last.set(k, n); }
      out.set(d.id, chosen);
    }
  }
  return out;
}
