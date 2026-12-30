import { describe, expect, it } from 'vitest';
import { DAGPRIK_PLACES } from '@/data/dagprik';
import PHOTOS from '@/data/photos.json';
import { DAGPRIK_FROM, DAGPRIK_MAX, PINS, dagprikConfig, dagprikPlaces, dagprikPoints, dagprikRuns, dagprikShare, pinScore, sum } from '@/lib/dagprik';
import { dailyConfig, dailyTheme } from '@/lib/quiz/daily';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { runAccuracy } from '@/lib/quiz/grade';
import { resumeKey } from '@/lib/quiz/resume';
import { challengeable } from '@/lib/challenge';
import { friendDagprik, socialLevels } from '@/lib/social';
import { emptyProgress, mergeProgress, progressSnapshot, useProgress } from '@/state/progress';
import { nearestPointToGeometry } from '@/lib/geo';
import { addDays, seeded } from '@/lib/random';
import { makeT } from '@/i18n';
import type { Question, QuizConfig } from '@/lib/quiz/types';
import { loadPhysGeoms, loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const days = Array.from({ length: 120 }, (_, i) => addDays(DAGPRIK_FROM, i));

function play(cfg: QuizConfig): Question[] {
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

describe('dagprik as a daily game', () => {
  it('is no part of the daily challenge any more', () => {
    for (const day of days.slice(0, 12)) {
      const qs = play(dailyConfig(day));
      expect(qs, day).toHaveLength(dailyTheme(day).modes.length);
      expect(qs.some((q) => q.kind === 'map-point' && q.dagprik), day).toBe(false);
    }
  });
  it('asks five pins, the same for everyone', () => {
    for (const day of days.slice(0, 12)) {
      const qs = play(dagprikConfig(day));
      expect(qs.map((q) => q.title)).toEqual(dagprikPlaces(day).map((p) => p.name.nl));
    }
    expect(resumeKey(dagprikConfig(DAGPRIK_FROM))).toBe(`dagprik:${DAGPRIK_FROM}`);
    expect(challengeable(dagprikConfig(DAGPRIK_FROM))).toBe(false);
  });
  it('does not repeat a place within 25 days, nor the same five together', () => {
    const last = new Map<string, number>();
    days.forEach((day, i) => dagprikPlaces(day).forEach((p) => {
      if (last.has(p.id)) expect(i - last.get(p.id)!, p.id).toBeGreaterThanOrEqual(25);
      last.set(p.id, i);
    }));
    expect(new Set(days.map((d) => dagprikPlaces(d).map((p) => p.id).join())).size).toBe(days.length);
  });
  it('scores by distance; the last pin counts most', () => {
    expect(pinScore(10)).toBe(1);
    expect(pinScore(500)).toBeGreaterThan(pinScore(1500));
    expect(pinScore(1500)).toBeGreaterThan(0.3);
    const run = (hit: (i: number) => boolean) => play(dagprikConfig(DAGPRIK_FROM)).map((q, i) => ({ q, r: { score: hit(i) ? 1 : 0 } }));
    expect(runAccuracy(run((i) => i === 4))).toBeCloseTo(0.3);
    expect(sum(dagprikPoints(run(() => true)))).toBe(DAGPRIK_MAX);
    // a quiz without weights keeps its plain average
    expect(runAccuracy([1, 0.5, 0].map((score) => ({ q: {}, r: { score } })))).toBe(0.5);
  });
  it('shares the points', () => {
    expect(dagprikShare([100, 120, 90, 20, 300], 'Dagprik', '2026-12-31')).toBe('📍 GeoAtlas · Dagprik 2026-12-31\n630/1000 🎯🟢🟡🔴🎯');
  });
});

describe('dagprik results', () => {
  const r = (pins: number[], ts: number) => ({ pins, ts, ms: 61_234 });
  it('keeps the first result of a day, also after merging two devices, and still knows the earlier days', () => {
    useProgress.getState().replace(emptyProgress());
    useProgress.getState().setDagprik('2026-12-31', r([100, 0, 0, 0, 0], 5));
    useProgress.getState().setDagprik('2026-12-31', r([100, 150, 200, 250, 300], 9));
    expect(progressSnapshot().dagprik?.['2026-12-31'].pins).toEqual([100, 0, 0, 0, 0]);
    const other = { ...emptyProgress(), dagprik: { '2026-12-31': r([50, 0, 0, 0, 0], 3), '2027-01-01': r([1, 1, 1, 1, 1], 20) }, daily: { '2026-12-29': { score: 1, correct: 10, total: 10, xp: 0, ts: 1, pins: [9, 9, 9, 9, 9] } } };
    const m = mergeProgress(progressSnapshot(), other);
    expect(dagprikRuns(m)).toEqual({ '2026-12-29': [9, 9, 9, 9, 9], '2026-12-31': [50, 0, 0, 0, 0], '2027-01-01': [1, 1, 1, 1, 1] });
    // friends see the points of the latest day only
    const shared = socialLevels(m).levels;
    expect(friendDagprik(shared, '2027-01-01')).toEqual({ points: 5, ms: 61_200 });
    expect(friendDagprik(shared, '2026-12-31')).toBeNull();
    expect(friendDagprik({ dagprik: '2027-01-01=9999' }, '2027-01-01')).toBeNull();
  });
});
