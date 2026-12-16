import { describe, expect, it } from 'vitest';
import { loadTestAtlas } from './fixtures';
import {
  mapDistance,
  mapPoints,
  makeMatchQuestions,
  matchScoreboard,
  parseRoomCode,
  remainingSeconds,
  roomCode,
  roundPoints,
  type MatchMode,
  type MatchRound,
  type MatchPlayer,
} from '@/lib/multiplayer';
const atlas = loadTestAtlas();
const stamp = (ms: number) => ({ toMillis: () => ms });
const round: MatchRound = {
  index: 0,
  kind: 'capitals',
  country: 'NLD',
  flag: '',
  prompt: { nl: 'Vraag', en: 'Question' },
  options: [
    { nl: 'a', en: 'a' },
    { nl: 'b', en: 'b' },
    { nl: 'c', en: 'c' },
    { nl: 'd', en: 'd' },
  ],
  correct: 1,
  startedAt: stamp(1000),
  revealedAt: null,
};
const player = (uid: string): MatchPlayer => ({
  uid,
  name: uid,
  ready: true,
  active: true,
  lastAnswer: -1,
  joinedAt: stamp(1),
});
describe('live geography matches', () => {
  it('shares tied ranks regardless of speed and prioritizes solved countries over guesses', () => {
    const qs = makeMatchQuestions(atlas.playable, 'hot-cold', 2, 'duel');
    const rounds = qs.map((q, index) => ({ ...round, ...q, index }));
    const attempt = (uid: string, guesses: number[], time: number) => ({ uid, guesses, submittedAt: stamp(time) });
    const rows = matchScoreboard(['a','b','c','d'].map(player), rounds, {
      0: [attempt('a', [qs[0].correct], 2000), attempt('b', [42, qs[0].correct], 80000),
        attempt('c', [42, qs[0].correct], 3000), attempt('d', [42, 43, qs[0].correct], 2500)],
      1: ['b','c','d'].map(uid => attempt(uid, [qs[1].correct], 90000)),
    }, 90);
    expect(rows.map(s => [s.uid, s.rank])).toEqual([['b', 1], ['c', 1], ['d', 3], ['a', 4]]);
    expect(roundPoints(rounds[0], attempt('a', [qs[0].correct], 91001), 90)).toBe(0);
  });
  it.each<MatchMode>([
    'capitals',
    'flags',
    'neighbors',
    'continents',
    'population',
    'area',
    'shapes',
    'flag-pick',
    'capital-country',
    'currencies',
    'domains',
    'odd-one-out',
    'landlocked',
    'highest',
    'map',
    'mixed',
  ])('generates deterministic valid %s matches', (mode) => {
    const qs = makeMatchQuestions(atlas.playable, mode, 15, 'ABC234');
    expect(qs).toHaveLength(15);
    if (mode !== 'mixed') expect(qs.every((q) => q.kind === mode)).toBe(true);
    else expect(new Set(qs.map((q) => q.kind)).size).toBe(15);
    expect(qs).toEqual(makeMatchQuestions(atlas.playable, mode, 15, 'ABC234'));
    expect(qs).toEqual(makeMatchQuestions(atlas.playable, mode, 15, 'ABC234'));
    for (const q of qs) {
      if (q.kind === 'map') {
        expect(q.options).toEqual([]);
        expect(q.target!.cos).toBeCloseTo(Math.cos((q.target!.lat * Math.PI) / 180), 3);
        expect(mapPoints(mapDistance(q.target!, q.target!.lat, q.target!.lng))).toBe(1500);
        continue;
      }
      expect(q.options).toHaveLength(4);
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(4);
      expect(new Set(q.options.map((o) => o.nl)).size).toBe(4);
      const country = atlas.byId.get(q.country)!;
      if (q.kind === 'capitals')
        expect(q.options[q.correct].nl).toBe(country.capitals[0].nl);
      if (q.kind === 'flags')
        expect(q.options[q.correct].nl).toBe(country.name.nl);
      if (q.kind === 'area' || q.kind === 'population') {
        const values = q.options
          .map((o) => atlas.playable.find((c) => c.name.nl === o.nl)!)
          .map((c) => (q.kind === 'area' ? c.area! : c.population!.value));
        expect(values[q.correct]).toBe(Math.max(...values));
      }
      const byName = (o: { nl: string }) => atlas.playable.find((c) => c.name.nl === o.nl)!;
      if (q.kind === 'shapes' || q.kind === 'capital-country' || q.kind === 'currencies' || q.kind === 'domains' || q.kind === 'landlocked')
        expect(q.options[q.correct].nl).toBe(country.name.nl);
      if (q.kind === 'flag-pick') expect(q.options[q.correct].nl).toBe(country.cca2.toLowerCase());
      if (q.kind === 'capital-country') expect(q.prompt.nl).toContain(country.capitals[0].nl);
      if (q.kind === 'domains') expect(q.prompt.nl).toContain(country.tld[0]);
      if (q.kind === 'landlocked') expect(q.options.filter((o) => byName(o).landlocked)).toHaveLength(1);
      if (q.kind === 'odd-one-out') {
        const conts = q.options.map((o) => byName(o).continent);
        expect(conts.filter((c) => c === conts[q.correct])).toHaveLength(1);
        expect(new Set(conts.filter((_, i) => i !== q.correct)).size).toBe(1);
      }
      if (q.kind === 'highest') {
        const values = q.options.map((o) => byName(o).highest!.elevation);
        expect(values[q.correct]).toBe(Math.max(...values));
        expect(new Set(values).size).toBe(4);
      }
      if (q.kind === 'continents')
        expect(q.options[q.correct].en).toBe(
          (
            {
              europe: 'Europe',
              asia: 'Asia',
              africa: 'Africa',
              'north-america': 'North America',
              'south-america': 'South America',
              oceania: 'Oceania',
            } as Record<string, string>
          )[country.continent],
        );
      if (q.kind === 'neighbors') {
        expect(
          country.borders.some(
            (id) => atlas.byId.get(id)?.name.nl === q.options[q.correct].nl,
          ),
        ).toBe(true);
        expect(
          q.options.filter((o) =>
            country.borders.some((id) => atlas.byId.get(id)?.name.nl === o.nl),
          ),
        ).toHaveLength(1);
      }
    }
  });
  it('awards speed points using server timestamps and rejects wrong, missing or late answers', () => {
    const answer = { uid: 'a', choice: 1, submittedAt: stamp(6000) };
    expect(roundPoints(round, answer, 20)).toBe(1375);
    expect(roundPoints(round, { ...answer, choice: 0 }, 20)).toBe(0);
    expect(
      roundPoints(round, { ...answer, submittedAt: stamp(21001) }, 20),
    ).toBe(0);
    expect(roundPoints({ ...round, correct: null }, answer, 20)).toBe(0);
    expect(roundPoints(round, { ...answer, submittedAt: null }, 20)).toBe(0);
  });
  it('shows live points before reveal and does not double-count them afterwards', () => {
    const answer = { uid: 'alice', choice: 1, submittedAt: stamp(6000) };
    const live = { 0: { alice: 1375, bob: 0 } };
    expect(
      matchScoreboard(
        [player('alice'), player('bob')],
        [{ ...round, correct: null }],
        {},
        20,
        live,
      ).map((p) => p.score),
    ).toEqual([1375, 0]);
    expect(
      matchScoreboard(
        [player('alice'), player('bob')],
        [round],
        { 0: [answer] },
        20,
        live,
      )[0].score,
    ).toBe(1375);
  });
  it('handles ties, players who leave, no answer, and final score ordering', () => {
    const rows = matchScoreboard(
      [player('a'), { ...player('b'), active: false }, player('c')],
      [round],
      {
        0: [
          { uid: 'a', choice: 1, submittedAt: stamp(6000) },
          { uid: 'b', choice: 1, submittedAt: stamp(6000) },
        ],
      },
      20,
    );
    expect(rows.map((p) => [p.uid, p.rank, p.score])).toEqual([
      ['a', 1, 1375],
      ['b', 1, 1375],
      ['c', 3, 0],
    ]);
    expect(rows[1].active).toBe(false);
  });
  it('uses shared deadlines and normalizes safe six-character room codes', () => {
    expect(remainingSeconds(round, 20, 6000)).toBe(15);
    expect(remainingSeconds(round, 20, 22000)).toBe(0);
    expect(parseRoomCode(' abc234 ')).toBe('ABC234');
    expect(roomCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(() => parseRoomCode('ab/cde')).toThrow('invalid-room-code');
  });
});

describe('map duel scoring', () => {
  it('scores pins by distance and wraps around the date line', () => {
    const paris = { lat: 48.86, lng: 2.35, cos: Math.cos((48.86 * Math.PI) / 180) };
    expect(mapPoints(mapDistance(paris, 48.86, 2.35))).toBe(1500);
    const london = mapDistance(paris, 51.51, -0.13);
    expect(london).toBeGreaterThan(300);
    expect(london).toBeLessThan(380);
    expect(mapPoints(mapDistance(paris, -33.9, 151.2))).toBe(0);
    const fiji = { lat: -18, lng: 179, cos: Math.cos((-18 * Math.PI) / 180) };
    expect(mapDistance(fiji, -18, -179)).toBeLessThan(250);
  });
});
