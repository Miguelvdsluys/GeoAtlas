/**
 * Spookrace: race a level against the "ghost" of a friend's best attempt. The best attempt of every level keeps a
 * trail (per answer: right or wrong, and the time since the start), shared with friends in the levels document.
 */
export interface GhostStep { ok: boolean; at: number }

/** Trail as a short string: per answer `1` or `0`, a dot and the tenths of a second since the start, e.g. "1.42,0.97". */
export function encodeTrail(steps: GhostStep[]): string {
  return steps.map((s) => `${s.ok ? 1 : 0}.${Math.max(0, Math.round(s.at / 100))}`).join(',');
}
export function decodeTrail(s: string | undefined | null): GhostStep[] {
  if (!s || typeof s !== 'string') return [];
  const out: GhostStep[] = [];
  for (const part of s.split(',').slice(0, 200)) {
    const [ok, t] = part.split('.');
    const at = Number(t) * 100;
    if ((ok !== '0' && ok !== '1') || !Number.isFinite(at)) return [];
    out.push({ ok: ok === '1', at });
  }
  return out;
}

export const trailCorrect = (t: GhostStep[]) => t.filter((s) => s.ok).length;
export const trailTime = (t: GhostStep[]) => (t.length ? t[t.length - 1].at : Infinity);

/** Whether trail `a` is a better attempt than `b`: more right answers, then faster. */
export function betterTrail(a: GhostStep[], b: GhostStep[]): boolean {
  if (!b.length) return a.length > 0;
  const ca = trailCorrect(a), cb = trailCorrect(b);
  return ca !== cb ? ca > cb : trailTime(a) < trailTime(b);
}

/** Where the ghost is after `ms`: answers given and right answers so far. */
export function ghostAt(t: GhostStep[], ms: number): { answered: number; correct: number } {
  let answered = 0, correct = 0;
  for (const s of t) { if (s.at > ms) break; answered++; if (s.ok) correct++; }
  return { answered, correct };
}

export type RaceOutcome = 'won' | 'lost' | 'tie';
/** You beat the ghost with more right answers, or as many but faster. */
export function raceOutcome(mine: GhostStep[], ghost: GhostStep[]): RaceOutcome {
  const a = trailCorrect(mine), b = trailCorrect(ghost);
  if (a !== b) return a > b ? 'won' : 'lost';
  const ta = trailTime(mine), tb = trailTime(ghost);
  if (Math.abs(ta - tb) < 100) return 'tie';
  return ta < tb ? 'won' : 'lost';
}

/** Key of a ghost in the shared levels document (next to the plain scores, which old app versions read). */
export const ghostKey = (level: string) => `ghost:${level}`;
/** At most this many ghosts are shared (the levels document holds at most 250 entries). */
export const MAX_SHARED_GHOSTS = 50;
