import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { indexRows, searchPlaces, shardOf, type PlaceRow } from '@/lib/placeSearch';
import { csvPlaces, csvSummary, looksLikeCsv, parseCsv } from '@/lib/csvImport';
import { townCountry } from '@/lib/timeline/places';
import type { CityRow } from '@/lib/timeline/geocode';
import { travelPlaces } from '@/lib/overseas';
import { mergeProgress, emptyProgress } from '@/state/progress';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const shard = (k: string) => indexRows(JSON.parse(readFileSync(`public/data/places/${k}.json`, 'utf8')) as PlaceRow[]);
const names = (cc: string) => ({ US: ['United States', 'Verenigde Staten'], FR: ['France', 'Frankrijk'] })[cc] ?? [];

describe('town search', () => {
  it('has (almost) every town of the world', () => {
    const all = 'abcdefghijklmnopqrstuvwxyz_'.split('').flatMap((k) => shard(k).map((r) => r.row[0]));
    expect(new Set(all).size).toBeGreaterThan(120_000);
  });

  it('finds towns by name, Dutch name, later word and country', () => {
    expect(shardOf('  Den Haag')).toBe('d');
    expect(shardOf('Ürümqi')).toBe('u');
    expect(searchPlaces(shard('p'), 'paris', names)[0][2]).toBe('FR');
    expect(searchPlaces(shard('p'), 'parijs', names)[0][1]).toBe('Paris');
    expect(searchPlaces(shard('d'), 'den haag', names)[0][1]).toBe('The Hague');
    expect(searchPlaces(shard('h'), 'haag', names).some((r) => r[1] === 'The Hague')).toBe(true);
    expect(searchPlaces(shard('p'), 'paris verenigde', names).every((r) => r[2] === 'US')).toBe(true);
    // English names of towns GeoNames lists under their local name, and towns we added ourselves
    expect(searchPlaces(shard('b'), 'bruges', names)[0].slice(1, 3)).toEqual(['Brugge', 'BE']);
    expect(searchPlaces(shard('k'), 'keulen', names)[0][1]).toBe('Köln');
    expect(searchPlaces(shard('g'), 'galway', names)[0][2]).toBe('IE');
    // small towns too
    expect(searchPlaces(shard('g'), 'giethoorn', names)[0]?.[2]).toBe('NL');
  });

  it('assigns a town to its country or territory', () => {
    const paris = searchPlaces(shard('p'), 'paris', names)[0];
    expect(townCountry(atlas, paris.slice(0, 6) as CityRow)).toBe('FRA');
  });
});

describe('CSV import', () => {
  it('parses quotes, separators and headers', () => {
    expect(parseCsv('a;b\n"x;1";"say ""hi"""\r\n')).toEqual([['a', 'b'], ['x;1', 'say "hi"']]);
    const items = csvPlaces(parseCsv('Country,City,Date,Status\nFrance,Paris,2019-05-01,visited\nJapan,,,Want to go\n'));
    expect(items).toEqual([
      { country: 'France', code: undefined, city: 'Paris', name: undefined, year: 2019, wish: false },
      { country: 'Japan', code: undefined, city: undefined, name: undefined, wish: true },
    ]);
    expect(csvPlaces(parseCsv('Nederland\nBelgium\n')).map((i) => i.country)).toEqual(['Nederland', 'Belgium']);
    expect(csvPlaces(parseCsv('Country,Visited\nFrance,TRUE\nJapan,FALSE\n')).map((i) => i.country)).toEqual(['France']);
    expect(looksLikeCsv('\uFEFFcountry;city\nNL;Utrecht')).toBe(true);
    expect(looksLikeCsv('{"semanticSegments": []}')).toBe(false);
    expect(looksLikeCsv('PK\u0003\u0004')).toBe(false);
  });

  it('turns rows into countries, towns and wishes', async () => {
    const items = csvPlaces(parseCsv('Country code,Place,Year\nFR,Paris,2019\nNL,Den Haag,2021\nDE,,2020\nXX,,\nJP,,\n'));
    items[4].wish = true;
    const s = await csvSummary(travelPlaces(atlas), items, {
      townCountry: (r) => townCountry(atlas, r.slice(0, 6) as CityRow),
      findTowns: async (n) => searchPlaces(shard(shardOf(n)!), n, undefined, 30),
    });
    expect(s.countries.map((c) => c.id).sort()).toEqual(['DEU', 'FRA', 'NLD']);
    expect(s.cities.map((c) => c.name).sort()).toEqual(['Paris', 'The Hague']);
    expect(s.cities.find((c) => c.name === 'Paris')?.country).toBe('FRA');
    expect(s.wish).toEqual(['JPN']);
    expect(s.unknown).toBe(1);
    expect(s.y0).toBe(2019);
  });
});

describe('sharing travels with friends', () => {
  it('keeps the latest choice across devices', () => {
    const a = { ...emptyProgress(), travelShare: { on: false, ts: 20 } };
    const b = { ...emptyProgress(), travelShare: { on: true, ts: 10 } };
    expect(mergeProgress(a, b).travelShare).toEqual({ on: false, ts: 20 });
    expect(mergeProgress(b, a).travelShare).toEqual({ on: false, ts: 20 });
  });
});

describe('travel facts and comparing', () => {
  it('counts facts and distances from the countries', async () => {
    const { travelFacts, travelCompare } = await import('@/lib/travelFacts');
    const f = travelFacts(atlas, ['NLD', 'AUS', 'BRA', 'JPN']);
    expect(f.countries).toBe(4);
    expect(f.continents).toBe(4);
    expect(f.hemispheres).toEqual({ n: true, s: true, e: true, w: true });
    expect(f.north?.id).toBe('NLD');
    expect(f.south?.id).toBe('AUS');
    expect(f.farthest!.km).toBeGreaterThan(15000);
    expect(f.popShare).toBeGreaterThan(0.03);
    const c = travelCompare(['NLD', 'FRA'], ['FRA', 'DEU'], atlas);
    expect(c).toEqual({ both: ['FRA'], onlyMe: ['NLD'], onlyThem: ['DEU'], match: 1 / 3 });
  });
});
