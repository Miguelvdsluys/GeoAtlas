import { describe, expect, it } from 'vitest';
import { loadTestAtlas } from './fixtures';
import { addDays, seeded } from '@/lib/random';
import { HOP_SPARE, hopColor, hopGraph, hopPuzzle, hopRoute, hopState, hopXp } from '@/lib/hop';
import { DRAWABLE, LAYOUTS, flagRound, flagScore, slotAt } from '@/lib/flagDraw';
import { GEO_LINES, LINE_COUNTRIES, computeLineCountries, lineScore, lineXp } from '@/lib/lines';
import { betterTrail, decodeTrail, encodeTrail, ghostAt, raceOutcome } from '@/lib/ghost';
import { mergeLevels, nextLevelResult } from '@/lib/levels';
import { socialLevels } from '@/lib/social';
import { buildTournament, myMatch, myResult, type TPlayer } from '@/lib/tournament';
import { clockQuiz, fmtClock, localMinutes, sunPhase } from '@/lib/clock';
import { antipode, antipodeInfo, countryAt, oceanAt } from '@/lib/antipode';
import { computeWrapped, dayOptions, wrappedYear } from '@/lib/wrapped';
import { emptyProgress, mergeProgress } from '@/state/progress';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { levelById, levelConfig } from '@/lib/levels';

const atlas = loadTestAtlas();

describe('border hop', () => {
  const g = hopGraph(atlas);
  it('picks a solvable puzzle every day with two to five countries in between', () => {
    let day = '2026-12-21';
    for (let i = 0; i < 60; i++, day = addDays(day, 1)) {
      const p = hopPuzzle(atlas, day);
      expect(p.route.length).toBeGreaterThanOrEqual(2);
      expect(p.route.length).toBeLessThanOrEqual(5);
      expect(p.max).toBe(p.route.length + HOP_SPARE);
      expect(hopRoute(g, p.start.id, p.end.id)!.length).toBe(p.route.length);
      expect(hopState(g, p, p.route).solved).toBe(true);
    }
  });
  it('is the same puzzle for everyone on a day', () => {
    expect(hopPuzzle(atlas, '2026-12-24').start.id).toBe(hopPuzzle(atlas, '2026-12-24').start.id);
  });
  it('colours guesses by how close they are to a shortest route', () => {
    const p = hopPuzzle(atlas, '2026-12-24');
    for (const id of p.route) expect(hopColor(g, p, id)).toBe('best');
    expect(hopColor(g, p, 'AUS')).toBe('off'); // an island is never on a land route
  });
  it('is solved only when the guesses connect start and end, and gives more XP for fewer guesses', () => {
    const p = hopPuzzle(atlas, '2026-12-24');
    expect(hopState(g, p, p.route.slice(0, -1)).solved).toBe(false);
    const st = hopState(g, p, ['AUS', 'JPN', 'NZL', 'FJI']);
    expect(st.solved).toBe(false);
    expect(hopXp(p, p.route.length)).toBeGreaterThan(hopXp(p, p.max));
  });
  it('keeps border-hop guesses when progress from two devices is merged', () => {
    const a = { ...emptyProgress(), hops: { '2026-12-24': ['FRA'] } };
    const b = { ...emptyProgress(), hops: { '2026-12-24': ['FRA', 'DEU'], '2026-12-23': ['ITA'] } };
    expect(mergeProgress(a, b).hops).toEqual({ '2026-12-24': ['FRA', 'DEU'], '2026-12-23': ['ITA'] });
  });
});

describe('flag drawing', () => {
  it('gives every drawable flag a layout with the right number of colours and a flag image', () => {
    for (const f of DRAWABLE) {
      expect(LAYOUTS[f.layout].slots).toBe(f.colors.length);
      expect(atlas.byId.get(f.id)?.sovereign).toBe(true);
    }
  });
  it('scores a perfect drawing 100% and a wrong stripe lower', () => {
    const fra = DRAWABLE.find((f) => f.id === 'FRA')!;
    expect(flagScore({ layout: 'v3', colors: ['blue', 'white', 'red'] }, fra)).toBe(1);
    const off = flagScore({ layout: 'v3', colors: ['blue', 'white', 'green'] }, fra);
    expect(off).toBeGreaterThan(0.6); expect(off).toBeLessThan(0.7);
    // the Netherlands drawn as stripes the wrong way round still shares the white middle partly
    expect(flagScore({ layout: 'h3', colors: ['blue', 'white', 'red'] }, fra)).toBeLessThan(0.5);
  });
  it('finds the part of a layout under a point (shapes on top win)', () => {
    expect(slotAt('nordic', 50, 10)).toBe(1);
    expect(slotAt('nordic', 10, 10)).toBe(0);
    expect(slotAt('tri3', 5, 50)).toBe(3);
    expect(slotAt('disc', 72, 50)).toBe(1);
  });
  it('mixes layouts in a round', () => {
    const r = flagRound('x');
    expect(r).toHaveLength(5);
    expect(new Set(r.map((f) => f.layout)).size).toBe(5);
  });
});

describe('follow the line', () => {
  it('has lists that still match the map data', () => {
    for (const l of GEO_LINES) expect(computeLineCountries(atlas, l.id)).toEqual(LINE_COUNTRIES[l.id]);
  }, 30000);
  it('knows the classic countries on the lines', () => {
    expect(LINE_COUNTRIES.equator).toEqual(expect.arrayContaining(['ECU', 'BRA', 'KEN', 'IDN']));
    expect(LINE_COUNTRIES.prime).toEqual(expect.arrayContaining(['GBR', 'FRA', 'ESP', 'GHA']));
  });
  it('scores and rewards', () => {
    expect(lineScore({ found: 8, total: 8, wrong: 0 })).toBe(1);
    expect(lineScore({ found: 8, total: 8, wrong: 2 })).toBe(0.875);
    expect(lineXp({ found: 8, total: 8, wrong: 0 })).toBe(57);
  });
});

describe('ghost race', () => {
  it('encodes and decodes a trail, and rejects rubbish', () => {
    const steps = [{ ok: true, at: 4200 }, { ok: false, at: 9700 }];
    expect(decodeTrail(encodeTrail(steps))).toEqual(steps);
    expect(decodeTrail('x.1')).toEqual([]);
    expect(decodeTrail(undefined)).toEqual([]);
  });
  it('moves the ghost along in time and decides the race', () => {
    const ghost = decodeTrail('1.30,1.60,0.90');
    expect(ghostAt(ghost, 6500)).toEqual({ answered: 2, correct: 2 });
    expect(raceOutcome(decodeTrail('1.20,1.40,1.80'), ghost)).toBe('won');
    expect(raceOutcome(decodeTrail('1.20,1.40,0.95'), ghost)).toBe('lost');
    expect(raceOutcome(decodeTrail('1.20,0.40,1.80'), ghost)).toBe('won');
  });
  it('keeps the trail of the best attempt and merges devices', () => {
    const a = nextLevelResult(undefined, 0.8, 1, 50000, '1.10,1.20,0.30');
    const b = nextLevelResult(a, 0.6, 2, 30000, '1.10,0.20,0.30');
    expect(b.ghost).toBe('1.10,1.20,0.30');
    const c = nextLevelResult(b, 0.8, 3, 20000, '1.5,1.10,0.15');
    expect(c.ghost).toBe('1.5,1.10,0.15');
    expect(betterTrail(decodeTrail(c.ghost), decodeTrail(a.ghost))).toBe(true);
    expect(mergeLevels({ x: a }, { x: c }).x.ghost).toBe(c.ghost);
  });
  it('shares ghosts next to the plain scores without passing the 250 entries of the document', () => {
    const levels = Object.fromEntries(Array.from({ length: 220 }, (_, i) => [`flags:${i}`, { best: 0.9, stars: 2, plays: 1, ts: i, ghost: '1.10' }]));
    const shared = socialLevels({ ...emptyProgress(), levels }).levels;
    expect(Object.keys(shared).length).toBeLessThanOrEqual(250);
    expect(shared['flags:3']).toBe(90);
    expect(shared['ghost:flags:219']).toBe('1.10');
  });
  it('keeps the friend in the quiz link of a level only', () => {
    const cfg = { ...levelConfig(levelById('flags:2')!), ghost: 'abc' };
    expect(configFromParams(new URLSearchParams(quizUrl(cfg).split('?')[1]))?.ghost).toBe('abc');
    expect(configFromParams(new URLSearchParams('mode=flags&ghost=abc&start=1'))?.ghost).toBeUndefined();
  });
});

describe('weekly tournament', () => {
  const players: TPlayer[] = [{ uid: 'me', name: 'Ik', me: true }, ...'abcdefg'.split('').map((u) => ({ uid: u, name: u.toUpperCase() }))];
  const scores: Record<string, Record<string, number>> = {};
  const score = (uid: string, day: string) => scores[uid]?.[day] ?? null;
  it('builds a bracket of eight with rounds on Monday, Wednesday and Friday', () => {
    const t = buildTournament('2026-12-21', players, score, '2026-12-20');
    expect(t.days).toEqual(['2026-12-21', '2026-12-23', '2026-12-25']);
    expect(t.rounds.map((r) => r.length)).toEqual([4, 2, 1]);
    expect(t.rounds[0].every((m) => m.state === 'upcoming')).toBe(true);
  });
  it('plays a round from the daily scores and sends the winners on', () => {
    const t0 = buildTournament('2026-12-21', players, score, '2026-12-21');
    for (const m of t0.rounds[0]) { scores[m.a!.uid] = { '2026-12-21': 90 }; scores[m.b!.uid] = { '2026-12-21': 40 }; }
    const t = buildTournament('2026-12-22', players, score, '2026-12-22');
    expect(t.rounds[0].every((m) => m.state === 'done' && m.winner === m.a)).toBe(true);
    expect(t.rounds[1].every((m) => m.a && m.b)).toBe(true);
    expect(t.champion).toBeNull();
    // after Friday with nobody playing anymore, a lot decides the remaining ties
    const end = buildTournament('2026-12-26', players, score, '2026-12-26');
    expect(end.champion).not.toBeNull();
    expect(end.rounds[2][0].lot).toBe(true);
  });
  it('gives byes with an odd number of players and finds your match', () => {
    const three = players.slice(0, 3);
    const t = buildTournament('2026-12-23', three, () => null, '2026-12-23');
    expect(t.rounds).toHaveLength(2);
    expect(t.rounds[0].filter((m) => !m.a || !m.b)).toHaveLength(1);
    const two = buildTournament('2026-12-25', players.slice(0, 2), () => null, '2026-12-25');
    expect(myMatch(two, '2026-12-25')).not.toBeNull();
    expect(myResult(two).champion).toBe(false);
  });
});

describe('world clock', () => {
  const noon = new Date('2026-06-21T12:00:00Z');
  it('knows local times and day or night', () => {
    expect(localMinutes('Asia/Tokyo', noon)).toEqual({ min: 21 * 60, day: 0 });
    expect(localMinutes('Pacific/Auckland', new Date('2026-06-21T20:00:00Z'))).toEqual({ min: 8 * 60, day: 1 });
    expect(fmtClock(65)).toBe('01:05');
    expect(sunPhase(51.5, 0, noon)).toBe('day');
    expect(sunPhase(-33.9, 151.2, noon)).toBe('night'); // Sydney at 22:00
    expect(sunPhase(78, 15, noon)).toBe('day'); // midnight sun on Svalbard
  });
  it('makes ten answerable questions', () => {
    const qs = clockQuiz(atlas, seeded('clock'), noon);
    expect(qs).toHaveLength(10);
    for (const q of qs) {
      if (q.kind === 'time') { expect(q.options).toContain(q.answer); expect(new Set(q.options).size).toBe(4); }
      if (q.kind === 'sun') expect(q.options).toContain(q.answer);
      if (q.kind === 'latest') expect(q.places.map((p) => p.c.id)).toContain(q.answer);
    }
  });
  it('always offers day and night for the sun question, whatever the time', () => {
    for (let h = 0; h < 24; h++) for (const q of clockQuiz(atlas, seeded(`sun${h}`), new Date(Date.UTC(2026, 5, 21, h)))) {
      if (q.kind === 'sun') { expect(q.options).toEqual(['day', 'night']); expect(q.options).toContain(q.answer); }
    }
  });
  it('offers four different numbers of days in the year review', () => {
    for (const days of [1, 2, 40, 365, 366]) {
      const o = dayOptions(days, seeded(`d${days}`));
      expect(new Set(o).size).toBe(4);
      expect(o).toContain(days);
    }
  });
});

describe('antipodes', () => {
  it('finds the other side of the earth', () => {
    expect(antipode([4.9, 52.37])).toEqual([-175.1, -52.37]);
    expect(antipode([-3.7, 40.42])).toEqual([176.3, -40.42]);
    expect(countryAt(atlas, antipode([-3.7, 40.42]))?.id).toBe('NZL'); // Madrid ↔ near Wellington
    expect(countryAt(atlas, [4.9, 52.37])?.id).toBe('NLD');
    const ams = antipodeInfo(atlas, [4.9, 52.37]);
    expect(ams.country).toBeNull();
    expect(ams.ocean).toBe('pacific');
    expect(ams.near?.country.id).toBe('NZL');
    expect(oceanAt([-30, 0])).toBe('atlantic');
    expect(oceanAt([75, -20])).toBe('indian');
  });
});

describe('year in review', () => {
  it('sums up a year from the progress', () => {
    const p = emptyProgress();
    p.activity = {
      '2026-03-01': { xp: 100, answers: 10, correct: 8, ms: 60000, quizzes: 1, minutes: 5 },
      '2026-03-02': { xp: 300, answers: 20, correct: 15, ms: 60000, quizzes: 2, minutes: 10 },
      '2026-03-03': { xp: 50, answers: 5, correct: 5, ms: 60000, quizzes: 1, minutes: 2 },
      '2025-12-31': { xp: 999, answers: 99, correct: 99, ms: 1, quizzes: 9, minutes: 9 },
    };
    p.quizzes = [{ id: 'q', mode: 'flags', region: 'world', difficulty: 'medium', gameMode: 'normal', ts: new Date('2026-03-02T10:00:00').getTime(), day: '2026-03-02', questions: 10, correct: 8, score: 0.8, points: 800, xp: 100, durationMs: 1, mistakes: [{ key: 'flag:TCD', prompt: '', given: '', expected: '' }] }];
    p.daily = { '2026-03-02': { score: 0.9, correct: 9, total: 10, xp: 10, ts: 1 } };
    const w = computeWrapped(p, atlas, 2026);
    expect(w).toMatchObject({ days: 3, xp: 450, answers: 35, correct: 28, minutes: 17, quizzes: 4, longestRun: 3, bestDay: { day: '2026-03-02', xp: 300 }, bestMonth: { month: 3, xp: 450 } });
    expect(w.topMode).toEqual({ mode: 'flags', n: 1 });
    expect(w.hardest).toEqual({ id: 'TCD', n: 1 });
    expect(w.daily.n).toBe(1);
    expect(w.persona).toBe('flags');
  });
  it('shows the past year in January', () => {
    expect(wrappedYear(new Date('2027-01-10T12:00:00'))).toBe(2026);
    expect(wrappedYear(new Date('2026-12-20T12:00:00'))).toBe(2026);
  });
});
