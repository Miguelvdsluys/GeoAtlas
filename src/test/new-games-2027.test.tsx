import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTestAtlas } from './fixtures';
import { LOST_STATES, OLD_CITIES, OLD_NAMES } from '@/data/history';
import { historyRound, historyView, stateScore, subject, yearOptions } from '@/lib/history';
import { DRAW_LEVELS, countryOutline, decodeDrawing, drawPool, drawRound, drawScore, encodeDrawing, simplifyRing, type Pt } from '@/lib/drawCountry';
import { REGION_COUNTRIES, REGION_GAMES, SHORT_ROUND, askCapital, askable, hasGame, regionRound, regionStars, spellings, type RegionMapData } from '@/lib/regions';
import { bestMatch } from '@/lib/fuzzy';
import { seeded } from '@/lib/random';

const atlas = loadTestAtlas();

describe('Provincies en staten', () => {
  const maps = REGION_COUNTRIES.map((c) => ({ c, d: JSON.parse(fs.readFileSync(path.join('public/data/regions', `${c.id}.json`), 'utf8')) as RegionMapData }));
  it('every country has its map, with a shape, a name and a place on the drawing for every region', () => {
    for (const { c, d } of maps) {
      expect(atlas.byId.has(c.id)).toBe(true);
      expect(d.regions).toHaveLength(c.n);
      expect(new Set(d.regions.map((r) => r.id)).size).toBe(c.n);
      for (const lang of ['nl', 'en'] as const) expect(new Set(d.regions.map((r) => r[lang])).size, c.id).toBe(c.n);
      for (const r of d.regions) {
        expect(r.d.length, `${c.id} ${r.nl}`).toBeGreaterThan(20);
        expect(r.b[0]).toBeGreaterThanOrEqual(0); expect(r.b[1]).toBeGreaterThanOrEqual(0);
        expect(r.b[2]).toBeLessThanOrEqual(d.w); expect(r.b[3]).toBeLessThanOrEqual(d.h);
        if (r.cap) expect(r.at, `${c.id} ${r.cap.nl}`).toHaveLength(2);
      }
      expect(d.regions.filter(askCapital)).toHaveLength(c.caps);
    }
  });
  it('the Netherlands is drawn in detail: far more points than on the world map', () => {
    const nl = maps.find((m) => m.c.id === 'NLD')!.d;
    const points = nl.regions.reduce((n, r) => n + r.d.split('L').length, 0);
    expect(nl.regions).toHaveLength(12);
    expect(points).toBeGreaterThan(2000);
  });
  it('typing a full name always gives that region, and no two capitals are the same', () => {
    for (const { c, d } of maps) {
      for (const r of d.regions) for (const s of spellings(r)) expect(bestMatch(s, d.regions, spellings)?.item.id, `${c.id} ${s}`).toBe(r.id);
      const caps = d.regions.filter(askCapital).map((r) => r.cap!.nl);
      expect(new Set(caps).size).toBe(caps.length);
    }
  });
  it('a round asks everything once; a short one 15', () => {
    for (const { c, d } of maps) for (const g of REGION_GAMES.filter((x) => hasGame(c, x))) {
      const all = regionRound(d.regions, g, false, seeded('x'));
      expect(new Set(all).size).toBe(askable(d.regions, g).length);
      expect(regionRound(d.regions, g, true, seeded('x')).length).toBe(Math.min(SHORT_ROUND, all.length));
    }
    expect([undefined, 50, 60, 85, 99, 100].map(regionStars)).toEqual([0, 0, 1, 2, 2, 3]);
  });
});

describe('Teken het land', () => {
  const circle: Pt[] = Array.from({ length: 40 }, (_, i) => [Math.cos(i / 6.366) * 50, Math.sin(i / 6.366) * 50]);
  it('the real shape scores 100%, wherever and however big it is drawn', () => {
    for (const l of DRAW_LEVELS) for (const c of drawPool(atlas, l)) {
      const real = countryOutline(atlas, c.id);
      expect(drawScore(real.map((r) => r.map(([x, y]): Pt => [x * 3 + 70, y * 3 - 20])), real), c.id).toBeGreaterThan(0.99);
    }
  });
  it('a rough sketch does well, a circle does not, and an upside-down Italy fails', () => {
    for (const id of ['ITA', 'NLD', 'USA', 'BRA', 'THA', 'IND']) {
      const real = countryOutline(atlas, id);
      expect(drawScore([simplifyRing(real[0], 14)], real), id).toBeGreaterThan(0.7);
      expect(drawScore([circle], real), id).toBeLessThan(0.65);
    }
    const italy = countryOutline(atlas, 'ITA');
    expect(drawScore(italy.map((r) => r.map(([x, y]): Pt => [-x, y])), italy)).toBeLessThan(0.3);
    expect(drawScore([], italy)).toBe(0);
    expect(drawScore([[[1, 1], [2, 2], [3, 3]]], italy)).toBe(0);
  });
  it('rounds have five different countries and skip the last ones', () => {
    for (const l of DRAW_LEVELS) {
      const a = drawRound(atlas, 's', l);
      expect(new Set(a).size).toBe(5);
      expect(drawRound(atlas, 't', l, a).some((x) => a.includes(x))).toBe(false);
    }
  });
  it('a drawing survives the trip through a link, and a broken link is refused', () => {
    const real = countryOutline(atlas, 'NZL');
    const code = encodeDrawing('NZL', real);
    expect(code.length).toBeLessThan(700);
    expect(code).not.toContain('NZL');
    const back = decodeDrawing(atlas, code)!;
    expect(back.id).toBe('NZL');
    expect(drawScore(back.drawing, real)).toBeGreaterThan(0.85);
    for (const bad of [null, '', '1', 'x', code.slice(0, 6), `1ZZZ${code.slice(4)}`, '<script>']) expect(decodeDrawing(atlas, bad)).toBeNull();
  });
});

describe('Tijdreis', () => {
  it('all countries exist in the atlas and can be tapped, and nothing is both in and partly in', () => {
    const ok = new Set(atlas.playable.map((c) => c.id));
    for (const s of LOST_STATES) {
      expect(s.to).toBeGreaterThan(s.from);
      expect(s.now.length).toBeGreaterThanOrEqual(2);
      for (const id of [...s.now, ...(s.partly ?? [])]) expect(ok.has(id), `${s.id} ${id}`).toBe(true);
      expect(s.now.some((id) => s.partly?.includes(id))).toBe(false);
      expect(historyView(atlas, s).every((id) => ok.has(id))).toBe(true);
    }
    for (const n of [...OLD_NAMES, ...OLD_CITIES]) expect(ok.has(n.c), n.c).toBe(true);
    expect(new Set(OLD_NAMES.map((n) => n.c)).size).toBe(OLD_NAMES.length);
  });
  it('scores the tapped countries; partly is neutral', () => {
    const s = LOST_STATES.find((x) => x.id === 'czechoslovakia')!;
    expect(stateScore(s, ['CZE', 'SVK'])).toBe(1);
    expect(stateScore(s, ['CZE', 'SVK', 'UKR'])).toBe(1);
    expect(stateScore(s, ['CZE', 'POL'])).toBe(0);
    expect(stateScore(s, ['CZE'])).toBe(0.5);
  });
  it('rounds have no double subjects, and questions have four different answers', () => {
    for (let i = 0; i < 60; i++) {
      const r = historyRound('mix', seeded(`m${i}`));
      expect(r).toHaveLength(10);
      expect(new Set(r.map(subject)).size).toBe(10);
      for (const q of r) {
        if (q.k === 'year') { expect(new Set(q.options).size).toBe(4); expect(q.options).toContain(q.state.to); expect(Math.max(...q.options)).toBeLessThan(2060); }
        if (q.k === 'city') { expect(new Set(q.options.map((c) => c.now.nl)).size).toBe(4); expect(q.options).toContain(q.city); }
      }
    }
    expect(yearOptions(1991, seeded('a'))).toContain(1991);
  });
});
