/**
 * Spaced-repetition + mastery model.
 * Every learnable fact is an "item" (e.g. `cap:NLD` = capital of the Netherlands).
 * Scheduling follows SM-2 (SuperMemo 2) with quality derived from correctness, speed and hints.
 */
export interface ItemStat {
  n: number; // attempts
  c: number; // correct
  w: number; // wrong
  h: number; // hints used
  ms: number; // summed answer time
  last: number; // last practised (epoch ms)
  hist: number[]; // most recent scores 0..1 (newest last), max 12
  ef: number; // ease factor
  iv: number; // interval in days
  due: number; // next due (epoch ms)
  reps: number; // consecutive successful reviews
}

export interface AnswerInput { score: number; ms: number; hints: number }

export const DAY = 86400000;

export function newItem(): ItemStat {
  return { n: 0, c: 0, w: 0, h: 0, ms: 0, last: 0, hist: [], ef: 2.5, iv: 0, due: 0, reps: 0 };
}

/** Map an answer to SM-2 quality 0..5. */
export function quality({ score, ms, hints }: AnswerInput): number {
  if (score >= 0.999) {
    if (hints > 0) return 3;
    if (ms < 5000) return 5;
    if (ms < 15000) return 4;
    return 3;
  }
  if (score >= 0.5) return hints > 0 ? 2 : 3;
  return 1;
}

export function review(stat: ItemStat | undefined, a: AnswerInput, now = Date.now()): ItemStat {
  const s: ItemStat = stat ? { ...stat, hist: stat.hist.slice() } : newItem();
  const q = quality(a);
  s.n += 1;
  if (a.score >= 0.999) s.c += 1;
  else if (a.score < 0.5) s.w += 1;
  s.h += a.hints;
  s.ms += Math.min(a.ms, 120000);
  s.last = now;
  s.hist.push(Math.max(0, Math.min(1, a.score)));
  if (s.hist.length > 12) s.hist.shift();
  s.ef = Math.max(1.3, s.ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (q < 3) {
    s.reps = 0;
    s.iv = 10 / 1440; // ten minutes: comes back within the same session
  } else {
    s.reps += 1;
    s.iv = s.reps === 1 ? 1 : s.reps === 2 ? 3 : Math.round(s.iv * s.ef * 10) / 10;
  }
  s.due = now + s.iv * DAY;
  return s;
}

/**
 * Knowledge strength 0..1 — a recency-weighted Bayesian average of recent scores with a pessimistic prior,
 * so one correct answer is never enough to count as "mastered". Decays when long overdue.
 */
export function strength(s: ItemStat | undefined, now = Date.now()): number {
  if (!s || s.n === 0) return 0;
  const PRIOR_W = 1.5, PRIOR = 0.2;
  let num = PRIOR * PRIOR_W, den = PRIOR_W;
  const L = s.hist.length;
  for (let i = 0; i < L; i++) {
    const w = Math.pow(0.85, L - 1 - i);
    num += s.hist[i] * w;
    den += w;
  }
  let v = num / den;
  if (s.due && now > s.due && s.iv > 0) {
    const overdue = (now - s.due) / DAY;
    v *= Math.max(0.65, 1 - (0.08 * overdue) / Math.max(1, s.iv));
  }
  return v;
}

export type MasteryLevel = 0 | 1 | 2 | 3 | 4;
/** 0 grey (not practised), 1 red, 2 orange, 3 light green, 4 dark green */
export function levelOf(strengthValue: number, attempts: number): MasteryLevel {
  if (attempts === 0) return 0;
  if (strengthValue >= 0.76 && attempts >= 5) return 4;
  if (strengthValue >= 0.6) return 3;
  if (strengthValue >= 0.42) return 2;
  return 1;
}

export const COUNTRY_SKILLS = ['loc', 'cap', 'flag', 'shape', 'nb', 'fact'] as const;
export type CountrySkill = (typeof COUNTRY_SKILLS)[number];
export type Skill = CountrySkill | 'phys' | 'pin';

export const itemKey = (skill: Skill, id: string) => `${skill}:${id}`;

/** Aggregate mastery for a country across all its skills. */
export function countryMastery(items: Record<string, ItemStat>, id: string, now = Date.now()) {
  let sum = 0, wsum = 0, attempts = 0;
  for (const sk of COUNTRY_SKILLS) {
    const s = items[itemKey(sk, id)];
    if (!s || !s.n) continue;
    const w = sk === 'loc' ? 1.5 : sk === 'fact' ? 0.5 : 1;
    sum += strength(s, now) * w;
    wsum += w;
    attempts += s.n;
  }
  const value = wsum ? sum / wsum : 0;
  return { value, attempts, level: levelOf(value, attempts) };
}

/** Priority for picking the next item in learn mode: due/overdue and weak items first, new items mixed in. */
export function priority(s: ItemStat | undefined, now = Date.now()): number {
  if (!s || !s.n) return 1.2; // new items
  const st = strength(s, now);
  const overdue = s.due ? (now - s.due) / DAY : 0;
  return (1 - st) * 2 + (overdue > 0 ? Math.min(2, 0.5 + overdue / Math.max(1, s.iv)) : -0.5);
}
