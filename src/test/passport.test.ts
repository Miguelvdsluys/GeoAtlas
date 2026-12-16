import { describe, expect, it } from 'vitest';
import { loadTestAtlas, loadPhysGeoms } from './fixtures';
import { makeT } from '@/i18n';
import { CONTINENTS } from '@/lib/stats';
import { PER_PAGE, passportPages, stampStyle } from '@/components/passport/PassportBook';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { seeded } from '@/lib/random';
import type { Continent, Country } from '@/data/types';

const atlas = loadTestAtlas();

describe('world passport', () => {
  it('has an identity page and every country on exactly one stamp page', () => {
    const by = {} as Record<Continent, Country[]>;
    for (const c of CONTINENTS) by[c] = atlas.playable.filter((x) => x.continent === c);
    const pages = passportPages(by);
    expect(pages[0].kind).toBe('id');
    const ids = pages.flatMap((p) => (p.kind === 'stamps' ? p.countries.map((c) => c.id) : []));
    expect(ids.length).toBe(atlas.playable.length);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of pages) if (p.kind === 'stamps') expect(p.countries.length).toBeLessThanOrEqual(PER_PAGE);
  });
  it('gives every country a fixed stamp look', () => {
    for (const c of atlas.playable) {
      const s = stampStyle(c.id);
      expect(s).toEqual(stampStyle(c.id));
      expect(s.ink).toBeTruthy();
      expect(s.shape).toBeTruthy();
      expect(Math.abs(s.rot)).toBeLessThanOrEqual(15);
    }
  });
  it('can practise a single country from a link', () => {
    const url = quizUrl({ mode: 'learn', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'practice', count: 6, timeLimit: 0, input: 'choice', focusIds: ['NLD'] });
    const cfg = configFromParams(new URL(`http://x${url}`).searchParams)!;
    expect(cfg.mode).toBe('learn');
    const ctx: GenContext = { atlas, physGeoms: loadPhysGeoms(), items: {}, mistakes: [], tx: makeT('nl'), rng: seeded('p'), cfg, used: new Set(), index: 0 };
    for (let i = 0; i < cfg.count; i++) { const q = nextQuestion(ctx); ctx.index++; expect(q).toBeTruthy(); expect(q!.items.some((k) => k.endsWith(':NLD'))).toBe(true); }
  });
});
