import { describe, it, expect } from 'vitest';
import { activeEvents, eventConfig, eventYear, EVENTS } from '@/lib/events';
import { loadTestAtlas, loadPhysGeoms } from './fixtures';
import { makeT } from '@/i18n';
import { nextQuestion } from '@/lib/quiz/engine';
import { seeded } from '@/lib/random';
import type { QuizConfig } from '@/lib/quiz/types';

const atlas = loadTestAtlas();
const physGeoms = loadPhysGeoms();
function generateQuestions(cfg: QuizConfig) {
  const ctx = { atlas, physGeoms, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(cfg.seed ?? ''), cfg, used: new Set<string>(), index: 0 };
  const out = [];
  for (let i = 0; i < cfg.count; i++) { const q = nextQuestion(ctx); ctx.index++; if (q) out.push(q); }
  return out;
}

describe('theme events', () => {
  it('finds the events of a day, also across New Year', () => {
    expect(activeEvents('2026-12-16').map((e) => e.key)).toEqual(['winter:2026']);
    expect(activeEvents('2026-12-16')[0].daysLeft).toBe(10);
    expect(activeEvents('2027-01-03').map((e) => e.key)).toEqual(['newyear:2026']);
    expect(activeEvents('2027-06-20').map((e) => e.key)).toEqual([]); // no football in odd years
    expect(activeEvents('2028-06-20').map((e) => e.key)).toEqual(['football:2028']);
    expect(eventYear(EVENTS.find((e) => e.id === 'newyear')!, '2026-12-30')).toBe(2026);
  });
  it('every event quiz can be played with existing countries', () => {
    for (const e of EVENTS) {
      for (const id of e.countries ?? []) expect(atlas.byId.get(id)?.sovereign, `${e.id} ${id}`).toBe(true);
      const qs = generateQuestions(eventConfig(e, 2026));
      expect(qs.length, e.id).toBeGreaterThanOrEqual(8);
    }
  });
});
