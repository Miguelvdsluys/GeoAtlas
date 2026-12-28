import { describe, expect, it } from 'vitest';
import { DAGPRIK_PLACES } from '@/data/dagprik';
import PHOTOS from '@/data/photos.json';
import { DAGPRIK_FROM, DAGPRIK_MAX, PINS, dagprikLine, dagprikPlaces, dagprikPoints, pinScore } from '@/lib/dagprik';
import { dailyConfig, dailyCount, dailyTheme } from '@/lib/quiz/daily';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { runAccuracy } from '@/lib/quiz/grade';
import { resultText } from '@/lib/share';
import { nearestPointToGeometry } from '@/lib/geo';
import { addDays, seeded } from '@/lib/random';
import { makeT } from '@/i18n';
import type { Question } from '@/lib/quiz/types';
import { loadPhysGeoms, loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const days = Array.from({ length: 120 }, (_, i) => addDays(DAGPRIK_FROM, i));

function play(day: string): Question[] {
  const cfg = dailyConfig(day);
  const ctx: GenContext = { atlas, physGeoms: loadPhysGeoms(), items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(cfg.seed!), cfg, used: new Set(), index: 0 };
  const out: Question[] = [];
  for (let i = 0; i < cfg.count; i++) { const q = nextQuestion(ctx); ctx.index += 1; if (q) out.push(q); }
  return out;
}

describe('dagprik places', () => {
  const all = DAGPRIK_PLACES.flat();
  it('has as many places in every level, all different and complete', () => {
    expect(DAGPRIK_PLACES).toHaveLength(PINS);
    expect(new Set(DAGPRIK_PLACES.map((l) => l.length)).size).toBe(1);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const p of all) {
      for (const text of [p.name, p.clue, p.story]) { expect(text.nl.trim(), p.id).not.toBe(''); expect(text.en.trim(), p.id).not.toBe(''); }
      if (p.wiki) expect(PHOTOS, p.id).toHaveProperty([p.wiki]);
      // the clue must not give the place away
      expect(p.clue.nl.includes(p.name.nl), p.id).toBe(false);
    }
  });
  it('puts every pin in its country (or just off its simplified coast)', () => {
    const off = all.flatMap((p) => {
      const g = atlas.shapeById.get(p.c)?.geometry;
      const km = g ? nearestPointToGeometry([p.lng, p.lat], g).km : Infinity;
      return km > 25 ? [`${p.id} ${p.c} ${Math.round(km)}`] : [];
    });
    expect(off).toEqual([]);
  });
});

describe('dagprik in the daily challenge', () => {
  it('starts on a fixed day; earlier days keep their challenge', () => {
    const before = addDays(DAGPRIK_FROM, -1);
    expect(dailyCount(before)).toBe(dailyTheme(before).modes.length);
    expect(play(before).some((q) => q.kind === 'map-point' && q.dagprik)).toBe(false);
  });
  it('asks five theme questions and then five pins, the same for everyone', () => {
    for (const day of days.slice(0, 12)) {
      const qs = play(day);
      expect(qs).toHaveLength(10);
      expect(qs.map((q) => q.kind === 'map-point' && !!q.dagprik)).toEqual([...Array(5).fill(false), ...Array(5).fill(true)]);
      expect(play(day).map((q) => q.title)).toEqual(qs.map((q) => q.title));
    }
  });
  it('does not repeat a place within 25 days, nor the same five together', () => {
    const last = new Map<string, number>();
    days.forEach((day, i) => dagprikPlaces(day).forEach((p) => {
      if (last.has(p.id)) expect(i - last.get(p.id)!, p.id).toBeGreaterThanOrEqual(25);
      last.set(p.id, i);
    }));
    expect(new Set(days.map((d) => dagprikPlaces(d).map((p) => p.id).join())).size).toBe(days.length);
  });
  it('scores by distance; the last pin counts most and the pins are half of the day', () => {
    expect(pinScore(10)).toBe(1);
    expect(pinScore(500)).toBeGreaterThan(pinScore(1500));
    expect(pinScore(1500)).toBeGreaterThan(0.3);
    const run = (hit: (i: number) => boolean) => play(DAGPRIK_FROM).map((q, i) => ({ q, r: { score: hit(i) ? 1 : 0 } }));
    expect(runAccuracy(run(() => true))).toBe(1);
    expect(runAccuracy(run((i) => i >= 5))).toBe(0.5);
    expect(runAccuracy(run((i) => i === 9))).toBeGreaterThan(runAccuracy(run((i) => i === 5)));
    expect(dagprikPoints(run(() => true)).reduce((a, b) => a + b, 0)).toBe(DAGPRIK_MAX);
    // a quiz without weights keeps its plain average
    expect(runAccuracy([1, 0.5, 0].map((score) => ({ q: {}, r: { score } })))).toBe(0.5);
  });
  it('shares the points on their own line', () => {
    const text = resultText({ title: 'x', scores: [1, 0], correct: 1, total: 2, accuracy: 0.5, footer: dagprikLine([100, 120, 90, 20, 300], 'Dagprik') });
    expect(text.split('\n').at(-1)).toBe('📍 Dagprik 630/1000 🎯🟢🟡🔴🎯');
  });
});
