import { describe, it, expect } from 'vitest';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();

describe('central geographic database', () => {
  it('contains 197 playable countries: 193 UN members, 2 observers, 2 partially recognised', () => {
    expect(atlas.playable.length).toBe(197);
    expect(atlas.playable.filter((c) => c.status === 'un').length).toBe(193);
    expect(atlas.playable.filter((c) => c.status === 'observer').map((c) => c.id).sort()).toEqual(['PSE', 'VAT']);
    expect(atlas.playable.filter((c) => c.status === 'partial').map((c) => c.id).sort()).toEqual(['TWN', 'XKX']);
  });
  it('every playable country has geometry, flag colours, capital and highest point', () => {
    for (const c of atlas.playable) {
      expect(atlas.shapeById.has(c.id), c.id).toBe(true);
      expect(c.capitals.length, c.id).toBeGreaterThan(0);
      expect(c.highest, c.id).not.toBeNull();
      expect(c.population?.value, c.id).toBeGreaterThan(0);
      expect(c.flagColors.length, c.id).toBeGreaterThan(0);
    }
  });
  it('borders between countries are symmetric and only list sovereign states', () => {
    for (const c of atlas.playable) for (const b of c.borders) {
      expect(atlas.byId.get(b)?.sovereign, `${c.id}-${b}`).toBe(true);
      expect(atlas.byId.get(b)?.borders, `${c.id}-${b}`).toContain(c.id);
    }
  });
  it('has correct reference values', () => {
    const nl = atlas.byId.get('NLD')!;
    expect(nl.name.nl).toBe('Nederland');
    expect(nl.capitals[0].nl).toBe('Amsterdam');
    expect(nl.borders.sort()).toEqual(['BEL', 'DEU']);
    expect(nl.highest?.name).toBe('Vaalserberg');
    expect(atlas.byId.get('FRA')!.capitals[0].nl).toBe('Parijs');
    expect(atlas.byId.get('CHN')!.borders.length).toBe(14);
    expect(atlas.byId.get('RUS')!.area).toBeGreaterThan(17_000_000);
    expect(atlas.byId.get('NPL')!.highest?.elevation).toBe(8849);
    expect(atlas.byId.get('BOL')!.landlocked).toBe(true);
  });
  it('population carries source and year', () => {
    const nl = atlas.byId.get('NLD')!;
    expect(nl.population?.source).toBe('wb');
    expect(nl.population?.year).toBeGreaterThanOrEqual(2023);
  });
  it('links physical features to countries', () => {
    const rhine = atlas.features.find((f) => f.id === 'river:rhine')!;
    expect(rhine.name.nl).toBe('Rijn');
    expect(rhine.countries).toEqual(expect.arrayContaining(['DEU', 'NLD', 'CHE']));
    expect(atlas.byId.get('NLD')!.seas).toContain('sea:north-sea');
    expect(atlas.byId.get('EGY')!.seas).toEqual(expect.arrayContaining(['sea:mediterranean-sea', 'sea:red-sea']));
  });
});
