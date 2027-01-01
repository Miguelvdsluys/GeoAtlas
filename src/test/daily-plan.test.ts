import { describe, expect, it } from 'vitest';
import PLAN from '@/data/daily-plan.json';
import { dailyConfig, dailyTheme } from '@/lib/quiz/daily';
import { plannedDaily } from '@/lib/quiz/dailyPlan';
import { nextQuestion } from '@/lib/quiz/engine';
import { parsePlanItem, planLine } from '@/lib/quiz/planItem';
import type { Question, QuizConfig } from '@/lib/quiz/types';
import { resumeKey } from '@/lib/quiz/resume';
import { addDays, hashString, seeded } from '@/lib/random';
import { makeT } from '@/i18n';
import { loadPhysGeoms, loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas(), physGeoms = loadPhysGeoms();
const days = PLAN.days.map((_, i) => addDays(PLAN.from, i));
function play(cfg: QuizConfig, lang: 'nl' | 'en' = 'nl', seed = cfg.seed!, geoms: typeof physGeoms | null = physGeoms): Question[] {
  const ctx = { atlas, physGeoms: geoms, items: {}, mistakes: [], tx: makeT(lang), rng: seeded(seed), cfg, used: new Set<string>(), index: 0 };
  const out: Question[] = [];
  for (; ctx.index < cfg.count; ctx.index++) { const q = nextQuestion(ctx); if (q) out.push(q); }
  return out;
}

describe('the daily challenge is the same for everyone', () => {
  it('asks exactly what was laid down, every day, whatever the language, the luck or the map data', () => {
    for (const day of days) {
      const cfg = plannedDaily(day);
      expect(cfg.plan, day).toHaveLength(dailyTheme(day).modes.length);
      expect(play(cfg).map(planLine), day).toEqual(cfg.plan);
      expect(play(cfg, 'en', 'another seed', null).map(planLine), day).toEqual(cfg.plan);
    }
  }, 60_000);
  it('only has complete questions', () => {
    for (const q of days.flatMap((day) => play(plannedDaily(day)))) {
      if (q.kind === 'choice') {
        expect(q.options.map((o) => o.id), q.title).toContain(q.answer);
        expect(q.options.length, q.title).toBeGreaterThanOrEqual(q.compare ? 2 : 4);
      }
      if (q.kind === 'map-point' && q.target.featureId) expect(physGeoms.has(q.target.featureId), q.title).toBe(true);
    }
  }, 60_000);
  // Changing a day gives players with another version of the app other questions. Add days at the end instead.
  it('never changes a day that was laid down', () => {
    expect(PLAN.from).toBe('2027-01-01');
    expect(hashString(JSON.stringify(PLAN.days.slice(0, 1096)))).toBe(3525116705);
  });
  it('still has questions for a day without a plan', () => {
    for (const day of ['2026-12-31', addDays(PLAN.from, PLAN.days.length)]) {
      expect(plannedDaily(day)).toEqual(dailyConfig(day));
      expect(play(plannedDaily(day))).toHaveLength(dailyTheme(day).modes.length);
    }
  });
  it('does not continue a run that had other questions', () => {
    expect(resumeKey(plannedDaily('2027-01-01'))).not.toBe(resumeKey(dailyConfig('2027-01-01')));
  });
  it('reads a line back', () => {
    expect(parsePlanItem('flags|country-to-flag|MEX|MEX,NIC')).toEqual({ mode: 'flags', variant: 'country-to-flag', ids: ['MEX'], options: ['MEX', 'NIC'] });
  });
});
