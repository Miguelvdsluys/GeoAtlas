import { isMinuteMode } from '@/lib/flagGames';
import type { AnswerResult, Question, QuizConfig } from './types';

/**
 * A quiz that is left halfway (close button, another tab, app closed) is kept on the device,
 * so opening the same quiz again continues at the same question instead of counting a half score.
 */
export const RESUME_STORE = 'geoatlas-quiz-resume';
/** How long a quiz that was left halfway is kept. */
export const RESUME_DAYS = 7;
const MAX_AGE = RESUME_DAYS * 86400000;

export interface ResumeSnapshot {
  key: string;
  ts: number;
  /** the config the run started with (incl. a generated challenge seed) */
  cfg: QuizConfig;
  /** the generator's config now (bosses raise the difficulty during the fight) */
  genCfg: QuizConfig;
  done: { q: Question; r: AnswerResult; xp: number }[];
  /** question on screen; null when the last one was answered */
  current: Question | null;
  rng: number;
  used: string[];
  prior?: string[];
  index: number;
  levelQueue: Question[] | null;
  streak: number;
  bestStreak: number;
  lives: number;
  bossHp: number;
  elapsedMs: number;
}

const ENDLESS = new Set(['survival', 'marathon', 'time-attack']);

/** Key that identifies "the same quiz", or null when a quiz is not continued later (endless and timed runs). */
export function resumeKey(cfg: QuizConfig): string | null {
  if (ENDLESS.has(cfg.gameMode) || cfg.mode === 'all-countries' || isMinuteMode(cfg.mode)) return null;
  // a run from before the questions were laid down had other questions: that one is not continued
  if (cfg.daily) return `daily:${cfg.daily}${cfg.plan ? ':plan' : ''}`;
  if (cfg.dagprik) return `dagprik:${cfg.dagprik}`;
  if (cfg.challenge) return `challenge:${cfg.challenge}`;
  if (cfg.level) return `level:${cfg.level}`;
  if (cfg.conquest) return `conquest:${cfg.conquest}`;
  if (cfg.boss) return `boss:${cfg.boss}`;
  if (cfg.journey) return `journey:${cfg.journey}`;
  // any other quiz: the same settings (without the per-run seed)
  const { seed: _seed, ...rest } = cfg;
  void _seed;
  return `quiz:${JSON.stringify(rest, Object.keys(rest).sort())}`;
}

function readAll(): Record<string, ResumeSnapshot> {
  try {
    const all = JSON.parse(localStorage.getItem(RESUME_STORE) || '{}') as Record<string, ResumeSnapshot>;
    return all && typeof all === 'object' ? all : {};
  } catch { return {}; }
}
function writeAll(all: Record<string, ResumeSnapshot>) {
  try {
    if (Object.keys(all).length) localStorage.setItem(RESUME_STORE, JSON.stringify(all));
    else localStorage.removeItem(RESUME_STORE);
  } catch { /* storage full or unavailable: the quiz just can't be continued */ }
}

export function loadResume(key: string | null, now = Date.now()): ResumeSnapshot | null {
  if (!key) return null;
  const s = readAll()[key];
  return s && now - s.ts < MAX_AGE && Array.isArray(s.done) ? s : null;
}

/** Every quiz that can still be continued, the most recent first. */
export function listResumes(now = Date.now()): ResumeSnapshot[] {
  return Object.values(readAll()).filter((s) => s && now - s.ts < MAX_AGE && Array.isArray(s.done) && !!s.cfg).sort((a, b) => b.ts - a.ts);
}

export function saveResume(s: ResumeSnapshot) {
  const all = readAll();
  for (const [k, v] of Object.entries(all)) if (s.ts - v.ts >= MAX_AGE) delete all[k];
  all[s.key] = s;
  writeAll(all);
}

export function clearResume(key: string | null) {
  if (!key) return;
  const all = readAll();
  if (!(key in all)) return;
  delete all[key];
  writeAll(all);
}

/** How far a saved quiz got, for a "continue" button: answered questions and the total. */
export function resumeInfo(cfg: QuizConfig): { answered: number; total: number } | null {
  const s = loadResume(resumeKey(cfg));
  return s ? { answered: s.done.length, total: s.cfg.count } : null;
}
