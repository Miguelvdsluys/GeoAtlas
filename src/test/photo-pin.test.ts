import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PHOTO_SPOTS } from '@/data/photoSpots';
import { PHOTO_CORRECT, PHOTO_CORRECT_KM, fameRange, inCountry, photoScore, spotPhoto } from '@/lib/photoPin';
import { levelConfig, levelsFor } from '@/lib/levels';
import { levelPrior, levelQuestions, nextQuestion, type GenContext } from '@/lib/quiz/engine';
import type { MapPointQ, QuizConfig } from '@/lib/quiz/types';
import { distanceToGeometry } from '@/lib/geo';
import { seeded } from '@/lib/random';
import { makeT } from '@/i18n';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const ctxOf = (cfg: QuizConfig, lang: 'nl' | 'en' = 'nl'): GenContext => ({ atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT(lang), rng: seeded(cfg.seed ?? 'x'), cfg, used: new Set(), index: 0 });
const free = (extra: Partial<QuizConfig> = {}): QuizConfig => ({ mode: 'photo-pin', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 8, timeLimit: 0, input: 'auto', ...extra });
const spotOf = (q: unknown) => PHOTO_SPOTS.find((s) => `pin:photo:${s.id}` === (q as MapPointQ).items[0])!;

describe('photo spots', () => {
  it('have a photo that exists, a unique id and texts in both languages', () => {
    expect(PHOTO_SPOTS.length).toBeGreaterThanOrEqual(500);
    expect(new Set(PHOTO_SPOTS.map((s) => s.id)).size).toBe(PHOTO_SPOTS.length);
    const files = PHOTO_SPOTS.map((s) => {
      const p = spotPhoto(s);
      expect(p, s.id).toBeTruthy();
      expect(fs.existsSync(path.resolve(__dirname, '../../public', p!.file)), p!.file).toBe(true);
      for (const x of [s.name.nl, s.name.en, s.fact.nl, s.fact.en]) expect(x.length, s.id).toBeGreaterThan(1);
      for (const x of [s.fact.nl, s.fact.en]) expect(x.length, s.id).toBeLessThanOrEqual(130);
      return p!.file;
    });
    expect(new Set(files).size).toBe(files.length);
  });
  it('lie in their country, or just off its coast', () => {
    for (const s of PHOTO_SPOTS) {
      expect(atlas.byId.has(s.c), s.id).toBe(true);
      const km = distanceToGeometry([s.lng, s.lat], atlas.shapeById.get(s.c)!.geometry);
      // a reef and an island that really are far out at sea
      const max = ({ 'fernando-de-noronha': 400, 'great-barrier-reef': 200 } as Record<string, number>)[s.id] ?? 60;
      expect(km, `${s.id} ${s.c}`).toBeLessThan(max);
    }
  });
});

describe('photo score', () => {
  it('gives full marks nearby and never less for a closer pin', () => {
    expect(photoScore(0, false)).toBe(1);
    expect(photoScore(50, false)).toBe(1);
    let last = 1;
    for (let km = 0; km <= 20000; km += 100) { const s = photoScore(km, false); expect(s).toBeLessThanOrEqual(last); last = s; }
    expect(last).toBeLessThan(0.01);
  });
  it('counts a pin as correct within 500 km or in the right country', () => {
    expect(photoScore(PHOTO_CORRECT_KM, false)).toBeGreaterThanOrEqual(PHOTO_CORRECT);
    expect(photoScore(PHOTO_CORRECT_KM + 20, false)).toBeLessThan(PHOTO_CORRECT);
    expect(photoScore(4000, true)).toBe(PHOTO_CORRECT);
    expect(inCountry(atlas, 'USA', [-100, 40])).toBe(true);
    expect(inCountry(atlas, 'USA', [2, 47])).toBe(false);
  });
});

describe('photo levels', () => {
  it('get harder step by step and never ask the same photo twice', () => {
    const seen = new Map<string, string>();
    for (const d of levelsFor('photo-pin')) {
      const cfg = levelConfig(d);
      const ctx = ctxOf(cfg);
      ctx.prior = levelPrior(ctx, d);
      ctx.prior.forEach((k) => ctx.used.add(k));
      const qs = levelQuestions(ctx, cfg.count, seeded('o'));
      expect(qs.length, d.id).toBe(cfg.count);
      const [from, to] = fameRange(cfg);
      for (const q of qs) {
        const s = spotOf(q);
        expect(seen.get(s.id), `${s.id} in ${d.id}`).toBeUndefined();
        seen.set(s.id, d.id);
        expect(s.fame).toBeGreaterThanOrEqual(from);
        expect(s.fame).toBeLessThanOrEqual(to);
        if (d.region !== 'world') expect(atlas.byId.get(s.c)!.continent).toBe(d.region);
        if (d.variant !== 'mixed') expect(s.kind).toBe(d.variant === 'cities' ? 'city' : d.variant);
      }
    }
  });
});

describe('free play', () => {
  it('does not give the place away in the question', () => {
    const ctx = ctxOf(free());
    const q = nextQuestion(ctx) as MapPointQ;
    const s = spotOf(q);
    expect(q.title).toBe('Waar is deze foto gemaakt?');
    expect(q.title).not.toContain(s.name.nl);
    expect(q.target.name).toContain(s.name.nl);
    expect(q.photo!.fact).toBe(s.fact.nl);
    expect((nextQuestion(ctxOf(free(), 'en')) as MapPointQ).title).toBe('Where was this photo taken?');
  });
  it('has 20 different photos for every region and theme', () => {
    for (const region of ['world', 'europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'] as const) for (const difficulty of ['beginner', 'expert'] as const) {
      const ctx = ctxOf(free({ region, difficulty }));
      const ids = Array.from({ length: 20 }, () => spotOf(nextQuestion(ctx)).id);
      expect(new Set(ids).size, `${region} ${difficulty}`).toBe(20);
    }
    for (const [variant, kind] of [['nature', 'nature'], ['cities', 'city'], ['landmark', 'landmark']]) {
      const ctx = ctxOf(free({ variant }));
      for (let i = 0; i < 20; i++) expect(spotOf(nextQuestion(ctx)).kind).toBe(kind);
    }
  });
  it('goes on forever in a marathon', () => {
    const ctx = ctxOf(free({ gameMode: 'marathon', region: 'oceania', variant: 'landmark' }));
    for (let i = 0; i < 40; i++) expect(nextQuestion(ctx)).toBeTruthy();
  });
  it('asks missed photos again', () => {
    const cfg = free({ gameMode: 'mistakes' });
    const ctx = { ...ctxOf(cfg), mistakes: [{ key: 'pin:photo:petra', ts: 1 }] };
    expect(spotOf(nextQuestion(ctx)).id).toBe('petra');
  });
});
