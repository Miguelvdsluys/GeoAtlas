import { describe, expect, it } from 'vitest';
import { loadTestAtlas } from './fixtures';
import { makeT } from '@/i18n';
import { addDays, seeded } from '@/lib/random';
import { PUZZLE_REGIONS, isSnap, pieceAnchor, pieceOrder, puzzlePieces, puzzleProjection, puzzleStars, puzzleXp, snapTolerance } from '@/lib/puzzle';
import { BOSSES, bossConfig, bossDamage, bossPhase, bossUnlocked, bossesDefeated, bossWinXp } from '@/lib/bosses';
import { MAX_WRONG, START_CLUES, STOPS, caseFor, genericCurrency, caseNumber, caseRank, caseScore, caseWeek, clueText, currentStop, mergeCases, stopPoints, stopStatus } from '@/lib/detective';
import { geoArea } from 'd3-geo';
import { OVERSEAS, travelAreas, travelPlaceById, travelPlaces } from '@/lib/overseas';
import { mergeTravel, setTravel, socialTravel, travelQuizIds, travelIds, travelOverlap, travelState, travelStats } from '@/lib/travel';
import { PARTY_MODES, PER_TURN, addAnswer, partyNames, partyPoints, partyQuestions, partyScores } from '@/lib/party';
import { coopResult, coopTip, makeMatchQuestions, withCoopTips, type MatchScore } from '@/lib/multiplayer';
import { distanceKm } from '@/lib/geo';
import { emptyProgress, mergeProgress } from '@/state/progress';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { challengeable } from '@/lib/challenge';

const atlas = loadTestAtlas();

describe('world puzzle', () => {
  it('has enough pieces on every continent and leaves out the tiny countries', () => {
    for (const r of PUZZLE_REGIONS) expect(puzzlePieces(atlas, r).length).toBeGreaterThanOrEqual(7);
    const europe = puzzlePieces(atlas, 'europe').map((c) => c.id);
    expect(europe).toContain('NLD');
    expect(europe).toContain('LUX');
    expect(europe).not.toContain('VAT');
    expect(europe).not.toContain('MCO');
  });
  it('shuffles the pieces but keeps well-known countries first', () => {
    const pieces = puzzlePieces(atlas, 'south-america');
    const a = pieceOrder(pieces, seeded('a')).map((c) => c.id);
    expect(a.slice().sort()).toEqual(pieces.map((c) => c.id).sort());
    expect(a.slice(0, 6)).toContain('BRA');
  });
  it('projects every piece inside the board', () => {
    const proj = puzzleProjection('africa', 1000, 1050);
    const [x, y] = proj(atlas.byId.get('KEN')!.centroid)!;
    expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1000);
    expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(1050);
  });
  it('anchors a piece on the part that lies on the board', () => {
    expect(pieceAnchor([[600, 100], [1400, 500]], 1000, 800)).toEqual([800, 300]);
    expect(pieceAnchor([[10, 20], [30, 40]], 1000, 800)).toEqual([20, 30]);
  });
  it('snaps within a fingertip and scores stars and XP', () => {
    const tol = snapTolerance(10, 10, 0.5); // a tiny piece on a phone: 22 px = 44 units
    expect(tol).toBe(44);
    expect(isSnap(30, 30, tol)).toBe(true);
    expect(isSnap(40, 40, tol)).toBe(false);
    expect(puzzleStars(40, 3)).toBe(3);
    expect(puzzleStars(40, 10)).toBe(2);
    expect(puzzleStars(40, 20)).toBe(1);
    expect(puzzleXp(10, 0, false)).toBeGreaterThan(puzzleXp(10, 0, true));
  });
});

describe('bosses', () => {
  it('unlocks bosses one by one', () => {
    expect(bossUnlocked({}, BOSSES[0].id)).toBe(true);
    expect(bossUnlocked({}, BOSSES[1].id)).toBe(false);
    expect(bossUnlocked({ [`boss:${BOSSES[0].id}`]: 1 }, BOSSES[1].id)).toBe(true);
    expect(bossesDefeated({ [`boss:${BOSSES[0].id}`]: 2, [`boss:${BOSSES[1].id}`]: 1 })).toBe(2);
  });
  it('deals double damage for quick answers and gets harder in later phases', () => {
    expect(bossDamage(false, 1000)).toBe(0);
    expect(bossDamage(true, 3000)).toBe(2);
    expect(bossDamage(true, 9000)).toBe(1);
    expect(bossPhase(12, 12)).toBe(1);
    expect(bossPhase(7, 12)).toBe(2);
    expect(bossPhase(3, 12)).toBe(3);
    expect(bossWinXp(true, 3)).toBeGreaterThan(bossWinXp(false, 3));
  });
  it('starts a boss fight from a link and never as a friend challenge', () => {
    const cfg = bossConfig(BOSSES[2]);
    const back = configFromParams(new URL(`http://x${quizUrl(cfg)}`).searchParams)!;
    expect(back.boss).toBe(BOSSES[2].id);
    expect(back.region).toBe('africa');
    expect(challengeable(cfg)).toBe(false);
  });
});

describe('detective case', () => {
  const week = caseWeek('2026-12-16');
  const dc = caseFor(atlas, week);
  it('is the same for everybody in a week and follows a trail of nearby countries', () => {
    expect(week).toBe('2026-12-14');
    expect(caseFor(atlas, week)).toEqual(dc);
    expect(dc.stops).toHaveLength(STOPS);
    expect(new Set(dc.stops.map((s) => s.country)).size).toBe(STOPS);
    expect(caseNumber(week)).toBe(50);
    for (let i = 1; i < STOPS; i++) {
      const km = distanceKm(atlas.byId.get(dc.stops[i - 1].country)!.centroid, atlas.byId.get(dc.stops[i].country)!.centroid);
      expect(km).toBeLessThan(8000);
      expect(dc.stops[i].clues[0].kind).toBe('travel');
    }
    expect(dc.stops[0].clues[0].kind).toBe('region');
    expect(caseFor(atlas, '2026-12-21').stops[0]).not.toEqual(dc.stops[0]);
  });
  it('writes every clue as a sentence and never names the country (the language comes last)', () => {
    for (const lang of ['nl', 'en'] as const) {
      const tx = makeT(lang);
      for (let w = 0; w < 60; w++) {
        for (const s of caseFor(atlas, addDays(week, w * 7)).stops) {
          const c = atlas.byId.get(s.country)!;
          for (const clue of s.clues) {
            const text = clueText(tx, atlas, s, clue);
            expect(text.length).toBeGreaterThan(10);
            expect(text).not.toContain('{');
            expect(text).not.toMatch(/\b(sub|koppenGroup|color|dir|detective)\./);
            if (!['culture', 'language'].includes(clue.kind)) expect(text, text).not.toContain(c.name[lang]);
          }
          const kinds = s.clues.map((k) => k.kind);
          expect(kinds[kinds.length - 1]).toBe('letter');
        }
      }
    }
    expect(genericCurrency('Indiase roepie', 'nl')).toBe('roepie');
    expect(genericCurrency('US Dollar', 'en')).toBe('dollar');
    expect(genericCurrency('euro', 'nl')).toBe('euro');
  });
  it('scores stops: fewer clues and wrong guesses earn more', () => {
    const s = dc.stops[0];
    const wrong = atlas.playable.find((c) => c.id !== s.country)!.id;
    expect(stopStatus(s, undefined)).toBe('open');
    expect(stopPoints(s, { clues: START_CLUES, guesses: [s.country] })).toBe(100);
    expect(stopPoints(s, { clues: START_CLUES + 2, guesses: [wrong, s.country] })).toBe(45);
    const failed = { clues: 2, guesses: atlas.playable.filter((c) => c.id !== s.country).slice(0, MAX_WRONG).map((c) => c.id) };
    expect(stopStatus(s, failed)).toBe('failed');
    const p = { stops: [{ clues: 2, guesses: [s.country] }, failed] };
    expect(currentStop(dc, p)).toBe(2);
    expect(caseScore(dc, p)).toBe(100);
    expect(caseRank(420)).toBe('master');
    expect(caseRank(100)).toBe('rookie');
  });
  it('merges two devices per stop by the most actions', () => {
    const a = { [week]: { stops: [{ clues: 3, guesses: [] }] } };
    const b = { [week]: { stops: [{ clues: 2, guesses: ['FRA'] }, { clues: 2, guesses: [] }] } };
    const m = mergeCases(a, b)[week];
    expect(m.stops[0].guesses).toEqual(['FRA']);
    expect(m.stops).toHaveLength(2);
  });
});

describe('my travels', () => {
  it('stores, lists and counts visited countries', () => {
    let t = setTravel(undefined, 'NLD', 'been', 1);
    t = setTravel(t, 'JPN', 'wish', 2);
    t = setTravel(t, 'BRA', 'been', 3);
    t = setTravel(t, 'BRA', 'none', 4);
    expect(travelState(t, 'NLD')).toBe('been');
    expect(travelIds(t, 'been')).toEqual(['NLD']);
    const s = travelStats(atlas, t);
    expect(s.been).toBe(1);
    expect(s.wish).toBe(1);
    expect(s.continentCount).toBe(1);
    expect(s.continents.find((c) => c.id === 'europe')!.been).toBe(1);
    expect(socialTravel(atlas, t)).toEqual({ been: ['NLD'], wish: ['JPN'] });
  });
  it('treats overseas parts and territories as separate places', () => {
    const areas = travelAreas(atlas);
    expect(areas.map((a) => a.id).sort()).toEqual(OVERSEAS.map((o) => o.id).sort());
    const guf = areas.find((a) => a.id === 'GUF')!;
    expect(guf.country.name.nl).toBe('Frans-Guyana');
    expect(guf.country.continent).toBe('south-america');
    // every polygon of French Guiana lies in South America, none in Europe
    for (const poly of guf.geometry.coordinates) for (const [lng] of poly[0]) expect(lng).toBeLessThan(-50);
    expect(areas.find((a) => a.id === 'BES')!.tiny).toBe(true);
    let t = setTravel(undefined, 'NLD', 'been', 1);
    t = setTravel(t, 'BES', 'been', 2);
    t = setTravel(t, 'ABW', 'wish', 3);
    const s = travelStats(atlas, t);
    expect(s.been).toBe(1);
    expect(s.places).toBe(1);
    expect(s.wish).toBe(1);
    expect(travelPlaceById(atlas).get('ABW')?.name.nl).toBe('Aruba');
    expect(socialTravel(atlas, t)).toEqual({ been: ['BES', 'NLD'], wish: ['ABW'] });
  });
  it('splits the United Kingdom into its four countries', () => {
    const areas = travelAreas(atlas).filter((a) => a.country.cca2 === 'GB');
    expect(areas.map((a) => a.id).sort()).toEqual(['ENG', 'NIR', 'SCT', 'WLS']);
    // shapes are wound for d3 (a small area, not the whole globe minus Scotland)
    for (const a of areas) expect(geoArea(a.geometry)).toBeLessThan(0.01);
    expect(travelPlaces(atlas).some((c) => c.id === 'GBR')).toBe(false);
    const t = setTravel(undefined, 'SCT', 'been', 1);
    const s = travelStats(atlas, t);
    expect(s.been).toBe(1);
    expect(s.continents.find((c) => c.id === 'europe')!.been).toBe(1);
    expect(travelQuizIds(t, 'been', atlas)).toEqual(['GBR']);
  });
  it('merges by the most recent choice, also a removal', () => {
    const a = { NLD: { s: 'been' as const, ts: 5 }, FRA: { s: 'wish' as const, ts: 1 } };
    const b = { NLD: { s: 'none' as const, ts: 9 }, FRA: { s: 'been' as const, ts: 3 }, ITA: { s: 'been' as const, ts: 2 } };
    const m = mergeTravel(a, b);
    expect(travelIds(m, 'been').sort()).toEqual(['FRA', 'ITA']);
    const p = mergeProgress({ ...emptyProgress(), travel: a }, { ...emptyProgress(), travel: b });
    expect(p.travel?.NLD.s).toBe('none');
  });
  it('finds countries you share with a friend and tips for your wish list', () => {
    const mine = { NLD: { s: 'been' as const, ts: 1 }, JPN: { s: 'wish' as const, ts: 1 } };
    expect(travelOverlap(mine, { been: ['NLD', 'JPN', 'USA'], wish: [] })).toEqual({ both: ['NLD'], tips: ['JPN'] });
  });
});

describe('party mode', () => {
  it('gives every player their own questions without map rounds', () => {
    const q = partyQuestions(atlas.playable, 'mixed', 4, 2, 'seed');
    expect(q).toHaveLength(2);
    expect(q[0]).toHaveLength(4);
    const all = q.flat(2);
    expect(all).toHaveLength(4 * 2 * PER_TURN);
    expect(all.some((x) => x.kind === 'map')).toBe(false);
    expect(new Set(all.map((x) => JSON.stringify([x.prompt, x.options]))).size).toBe(all.length);
    expect(PARTY_MODES).not.toContain('map');
  });
  it('scores answers and ranks players, ties share a place', () => {
    expect(partyPoints(false, 100)).toBe(0);
    expect(partyPoints(true, 0)).toBe(150);
    expect(partyPoints(true, 20000)).toBe(100);
    const p = { name: 'A', score: 0, correct: 0, answered: 0, ms: 0 };
    const a = addAnswer(addAnswer(p, true, 10000), false, 5000);
    expect(a).toMatchObject({ score: 125, correct: 1, answered: 2 });
    const s = partyScores([{ ...a, name: 'Ann' }, { ...a, name: 'Bo' }, { ...p, name: 'Cy' }]);
    expect(s.map((x) => x.rank)).toEqual([1, 1, 3]);
    expect(partyNames([' Lisa ', ''], (n) => `Speler ${n}`)).toEqual(['Lisa', 'Speler 2']);
  });
});

describe('co-op multiplayer', () => {
  const questions = withCoopTips(makeMatchQuestions(atlas.playable, 'mixed', 15, 'ABC234'), 'ABC234');
  it('adds the three wrong options to every choice question', () => {
    for (const q of questions) {
      if (q.kind === 'map') { expect(q.eliminate).toBeUndefined(); continue; }
      expect(q.eliminate).toHaveLength(3);
      expect(new Set(q.eliminate).size).toBe(3);
      expect(q.eliminate).not.toContain(q.correct);
    }
  });
  it('gives each player a different tip', () => {
    const players = [{ uid: 'c' }, { uid: 'a' }, { uid: 'b' }];
    const round = { eliminate: [3, 0, 2] };
    expect(['a', 'b', 'c'].map((u) => coopTip(round, players, u))).toEqual([3, 0, 2]);
    expect(coopTip(round, [...players, { uid: 'd' }], 'd')).toBe(3);
    expect(coopTip({}, players, 'a')).toBeNull();
  });
  it('turns the team score into a medal', () => {
    const row = (uid: string, score: number): MatchScore => ({ uid, name: uid, active: true, score, correct: 1, answered: 1, elapsed: 1, rank: 1 });
    const r = coopResult([row('a', 5600), row('b', 5000)], 5, { 0: { a: 1200, b: 1100 }, 1: { a: 1200, b: 0 } });
    expect(r.total).toBe(10600);
    expect(r.perAnswer).toBe(1060);
    expect(r.medal).toBe('gold');
    expect(r.perfect).toBe(1);
    expect(coopResult([row('a', 1000)], 5).medal).toBe('none');
  });
});
