import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { LEVEL_GAMES, TOTAL_GAME_LEVELS, currentGameLevel, gameLevelUrl, gameLevels, gameStars, outcomeOf } from '@/lib/gameLevels';
import { isMasterLevel, mergeLevels, starsFor, unlockedIn } from '@/lib/levels';
import { socialLevels, unpackLevels } from '@/lib/social';
import { MIN_ASK, askCapital, regionCountry, type RegionMapData } from '@/lib/regions';
import { DRAW_LEVELS, drawPool } from '@/lib/drawCountry';
import { levelRound, subject } from '@/lib/history';
import { ALL_OLD, LOOKALIKES } from '@/data/oldFlags';
import { OLD_FLAG_GAMES, oldFlagLevel, oldFlagRound, type OldFlagQuestion } from '@/lib/oldFlags';
import { seeded } from '@/lib/random';
import { ideas } from '@/lib/recommend';
import { nl } from '@/i18n/nl';
import { emptyProgress, useProgress } from '@/state/progress';
import TimeTravel from '@/pages/TimeTravel';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
const atlas = loadTestAtlas();
const GAMES = LEVEL_GAMES.map((g) => g.game);
const map = (id: string) => JSON.parse(fs.readFileSync(`public/data/regions/${id}.json`, 'utf8')) as RegionMapData;
beforeEach(() => { cleanup(); useProgress.getState().replace(emptyProgress()); });

describe('levels of the games', () => {
  /** A live level never changes (friends' scores). Added new levels? Then only the hash of that game may change. */
  it('ask exactly what they asked when they went live', () => {
    const hash = (g: (typeof GAMES)[number]) => createHash('sha256').update(JSON.stringify([...gameLevels(g)].sort((a, b) => a.data.id - b.data.id).map((d) => d.data))).digest('hex').slice(0, 12);
    expect(Object.fromEntries(GAMES.map((g) => [g, hash(g)]))).toMatchInlineSnapshot(`
      {
        "draw": "e116457dea47",
        "history": "70808c1a267e",
        "old-flags": "54ff66964c23",
        "regions": "49997e748583",
      }
    `);
  });
  it('have their own number, run from easy to hard and end with the master level', () => {
    const order = ['beginner', 'medium', 'advanced', 'expert'];
    for (const g of GAMES) {
      const defs = gameLevels(g);
      expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
      expect(defs.map((d) => order.indexOf(d.tier))).toEqual(defs.map((d) => order.indexOf(d.tier)).sort());
      expect(defs.filter((d) => isMasterLevel(d.id))).toEqual([defs[defs.length - 1]]);
      for (const d of defs) expect(new Set(d.data.ask).size, d.id).toBe(d.data.ask.length);
    }
    expect(TOTAL_GAME_LEVELS).toBe(GAMES.reduce((n, g) => n + gameLevels(g).length, 0));
  });
  it('never ask what an earlier level of the same game asked, the master level included', () => {
    /** Old flags: a flag itself comes up once, however it is asked. */
    const keys = [
      ...gameLevels('regions').flatMap((d) => d.data.ask.map((x) => `${d.id} ${d.data.c}:${d.data.game}:${x}`)),
      ...gameLevels('draw').flatMap((d) => d.data.ask.map((x) => `${d.id} draw:${x}`)),
      ...gameLevels('history').flatMap((d) => d.data.ask.map((x) => `${d.id} ${x.split('|')[0].split(':').slice(0, 2).join(':')}`)),
      ...gameLevels('old-flags').flatMap((d) => d.data.ask.map((x) => `${d.id} flag:${x.split(':')[1]}`)),
    ];
    const seen = new Map<string, string>();
    for (const k of keys) { const [id, what] = [k.slice(0, k.indexOf(' ')), k.slice(k.indexOf(' ') + 1)]; expect(seen.get(what), `${id} ${what}`).toBeUndefined(); seen.set(what, id); }
  });
  it('Provincies: every region is on the map, and every capital can be asked', () => {
    for (const d of gameLevels('regions')) {
      expect(regionCountry(d.data.c), d.id).toBeTruthy();
      expect(d.count).toBeGreaterThanOrEqual(MIN_ASK);
      const m = map(d.data.c);
      for (const id of d.data.ask) {
        const r = m.regions.find((x) => x.id === id);
        expect(r, `${d.id} ${id}`).toBeTruthy();
        if (d.data.game === 'capital') expect(askCapital(r!), `${d.id} ${id}`).toBe(true);
      }
    }
  });
  it('Teken het land: every country can be drawn and comes back in one level only', () => {
    const pool = new Set(DRAW_LEVELS.flatMap((l) => drawPool(atlas, l)).map((c) => c.id));
    const all = gameLevels('draw').flatMap((d) => d.data.ask);
    expect(all.filter((id) => !pool.has(id))).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
    for (const d of gameLevels('draw')) if (d.data.region !== 'world') expect(d.data.ask.filter((id) => atlas.byId.get(id)!.continent !== d.data.region), d.id).toEqual([]);
  });
  it('Tijdreis: every question exists, with four different answers and the right one among them', () => {
    for (const d of gameLevels('history')) {
      const round = levelRound(d.data.ask, seeded('x'));
      expect(new Set(round.map(subject)).size, d.id).toBe(d.count);
      for (const q of round) {
        if (q.k === 'year') { expect(new Set(q.options).size).toBe(4); expect(q.options, d.id).toContain(q.state.to); }
        if (q.k === 'city') { expect(new Set(q.options.map((c) => c.now.nl)).size).toBe(4); expect(q.options).toContain(q.city); expect(new Set(q.options.map((c) => c.region)).size, d.id).toBe(1); }
      }
    }
    const ask = gameLevels('history')[0].data.ask;
    expect(levelRound(ask, seeded('b')).map(subject).sort()).toEqual(levelRound(ask, seeded('a')).map(subject).sort());
  });
  it('Oude vlaggen: every flag has its picture, and every question one right answer among four', () => {
    for (const x of ALL_OLD) { expect(fs.existsSync(`public/old-flags/${x.id}.webp`), x.id).toBe(true); expect(x.to).toBeGreaterThan(x.from); expect(atlas.byId.has(x.c), x.id).toBe(true); }
    expect(new Set(ALL_OLD.map((x) => x.id)).size).toBe(ALL_OLD.length);
    expect(fs.readdirSync('public/old-flags')).toHaveLength(ALL_OLD.length);
    const check = (q: OldFlagQuestion, at: string) => {
      const alike = (id: string) => id !== q.flag.id && LOOKALIKES.some((l) => l.includes(id) && l.includes(q.flag.id));
      if (q.k === 'now' && !q.options) return;
      expect(new Set<unknown>(q.options).size, at).toBe(4);
      if (q.k === 'now') expect(q.options, at).toContain(q.flag.c);
      else { expect(q.options as unknown[], at).toContain(q.flag); expect(q.options.some((x) => alike(x.id)), at).toBe(false); }
      if (q.k === 'old') expect(new Set(q.options.map((x) => x.c)).size, at).toBe(4);
    };
    for (const d of gameLevels('old-flags')) {
      const round = oldFlagLevel(d.data.ask, seeded('x'));
      expect(new Set(round.map((q) => q.flag.id)).size, d.id).toBe(d.count);
      round.forEach((q) => check(q, d.id));
    }
    for (const g of OLD_FLAG_GAMES) for (let i = 0; i < 40; i++) {
      const round = oldFlagRound(atlas, g, seeded(`${g}${i}`));
      expect(round).toHaveLength(10);
      expect(new Set(round.map((q) => q.flag.id)).size).toBe(10);
      round.forEach((q) => check(q, `${g}${i}`));
    }
  });
  it('drawings have their own steps for the stars; the other games the usual ones', () => {
    expect([0.39, 0.4, 0.65, 0.85].map((s) => starsFor(s, 'draw:1'))).toEqual([0, 1, 2, 3]);
    expect([0.59, 0.6, 0.8, 0.95].map((s) => starsFor(s, 'regions:1'))).toEqual([0, 1, 2, 3]);
    expect(outcomeOf(gameLevels('draw')[0], 0.847, undefined)).toEqual({ pct: 85, stars: 3, prevStars: 0 });
  });
  it('are saved, unlock the next one, and reach friends in the packed entry', () => {
    const st = useProgress.getState();
    const [a, b, c] = gameLevels('draw');
    expect(unlockedIn(gameLevels('draw'), {}, b)).toBe(false);
    st.setLevel(a.id, 0.45);
    st.setLevel(gameLevels('regions')[0].id, 1);
    const p = useProgress.getState();
    expect(p.levels[a.id].stars).toBe(1);
    expect(unlockedIn(gameLevels('draw'), p.levels, b)).toBe(true);
    expect(unlockedIn(gameLevels('draw'), p.levels, c)).toBe(false);
    expect(currentGameLevel(p.levels, 'draw')).toBe(b);
    expect(gameStars(p.levels, 'regions').stars).toBe(3);
    const doc = socialLevels(p);
    expect(Object.keys(doc.levels)).toEqual(['pack']);
    expect(unpackLevels(doc).levels).toMatchObject({ 'draw:1': 45, 'regions:1': 100 });
    expect(mergeLevels(p.levels, {})[a.id].stars).toBe(1);
  });
  it('the next level is suggested once you play them', () => {
    useProgress.getState().setLevel('history:1', 0.8);
    const tx = { t: (k: string) => (nl as Record<string, string>)[k] ?? k, lang: 'nl', name: () => '', continent: () => '' } as never;
    const tip = ideas(useProgress.getState(), atlas, tx, Date.now(), {}).find((r) => r.id === 'next:history:2');
    expect(tip?.to).toBe('/time-travel?level=history:2');
    expect(gameLevelUrl(gameLevels('regions')[8])).toBe('/regions?level=regions:9');
  });
  it('opens from the list, explains itself, and starts', () => {
    render(<AtlasContextProvider value={atlas}><MemoryRouter initialEntries={['/time-travel']}><TimeTravel /></MemoryRouter></AtlasContextProvider>);
    expect((screen.getByTestId('level-history:2') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('level-history:1'));
    expect(screen.getByTestId('game-level-intro').textContent).toContain('60%');
    fireEvent.click(screen.getByTestId('level-start'));
    expect(screen.getByTestId('history-play')).toBeTruthy();
  });
});
