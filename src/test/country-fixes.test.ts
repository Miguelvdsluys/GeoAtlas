import { describe, expect, it } from 'vitest';
// @ts-expect-error a build script without types
import { applyCountryFixes } from '../../scripts/curated/country-fixes.mjs';
import { EURO_CASH } from '@/data/trivia';
import { makeT } from '@/i18n';
import { capitalSpellings } from '@/lib/quiz/engine';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas(), nl = makeT('nl');
const at = (id: string) => atlas.byId.get(id)!;
const money = (id: string) => at(id).currencies.map((c) => c.code);

describe('country facts that changed', () => {
  it('has the money of today', () => {
    expect([money('BGR'), money('CUB'), money('CUW'), money('SXM'), money('SLE'), money('FSM')]).toEqual([['EUR'], ['CUP'], ['XCG'], ['XCG'], ['SLE'], ['USD']]);
    expect(nl.currency('XCG', 'x')).toBe('Caribische gulden');
    for (const c of atlas.countries) for (const code of ['BGN', 'ANG', 'CUC', 'SLL', 'ZWB', 'HRK']) expect(c.currencies.map((x) => x.code), c.id).not.toContain(code);
  });
  it('knows every euro country for the question about its first euro', () => {
    for (const id of Object.keys(EURO_CASH)) expect(money(id), id).toEqual(['EUR']);
  });
  it('has the capitals and names of today, and still takes the old spelling', () => {
    expect(at('GNQ').capitals[0].nl).toBe('Ciudad de la Paz');
    expect(at('SWZ').capitals.map((c) => c.nl)).toEqual(['Mbabane', 'Lobamba']);
    expect(at('NRU').name.nl).toBe('Naoero');
    expect(at('NRU').alt).toContain('Nauru');
    expect(at('HUN').capitals[0].nl).toBe('Boedapest');
    for (const [id, old] of [['HUN', 'Budapest'], ['AFG', 'Kabul'], ['BOL', 'La Paz'], ['MNG', 'Ulan Bator']]) expect(capitalSpellings(at(id)), id).toContain(old);
  });
  it('gives every official language a name in Dutch', () => {
    expect(at('ISR').languages.map((l) => nl.language(l.code, l.en))).toEqual(['Hebreeuws']);
    // what Chrome on Android knows is much less than what the test machine knows: it answers "rn" for Kirundi
    const real = Intl.DisplayNames.prototype.of;
    Intl.DisplayNames.prototype.of = (code: string) => code.slice(0, 2);
    try { for (const c of atlas.countries) for (const l of c.languages) expect(nl.language(l.code, l.en).length, l.code).toBeGreaterThan(2); } finally { Intl.DisplayNames.prototype.of = real; }
    expect(nl.language('cnr', 'x')).toBe('Montenegrijns');
  });
  it('is what the data file holds: applying the corrections again changes nothing', () => {
    const copy = JSON.parse(JSON.stringify(atlas.countries));
    expect(applyCountryFixes(JSON.parse(JSON.stringify(copy)))).toEqual(copy);
  });
});
