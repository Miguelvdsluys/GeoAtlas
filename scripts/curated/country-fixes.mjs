/**
 * Corrections on top of the source data, for facts that changed or that the source has wrong (checked January 2027).
 * Sources: UN member states, ISO 4217, mledoze/countries master, and the English Wikipedia lists of circulating
 * currencies, official languages, national capitals, countries by area and countries by population.
 *
 * build-data.mjs applies them at the end. To change only these facts without the raw files, run
 * `node scripts/apply-country-fixes.mjs`. Applying them twice gives the same result.
 *
 * Note: other currencies or languages give the trivia levels other questions. Everything else should leave the levels
 * (friends' scores) and the daily puzzles as they are.
 */
const USD = { code: 'USD', name: 'United States dollar', symbol: '$' };
const EUR = { code: 'EUR', name: 'Euro', symbol: '€' };
const GBP = { code: 'GBP', name: 'British pound', symbol: '£' };
const ZAR = { code: 'ZAR', name: 'South African rand', symbol: 'R' };
const XCG = { code: 'XCG', name: 'Caribbean guilder', symbol: 'Cg' };

export const CURRENCIES = {
  BGR: [EUR], // since 1 January 2026
  CUB: [{ code: 'CUP', name: 'Cuban peso', symbol: '$' }], // the convertible peso was withdrawn in 2021
  CUW: [XCG], SXM: [XCG], // replaced the Netherlands Antillean guilder in 2025
  FSM: [USD],
  SGS: [GBP],
  SLE: [{ code: 'SLE', name: 'Sierra Leonean leone', symbol: 'Le' }], // new leone, the old SLL is withdrawn
  ZWE: [{ code: 'ZWG', name: 'Zimbabwe Gold', symbol: 'ZiG' }, USD, ZAR], // ZiG since April 2024, next to foreign money
};

const L = {
  aar: 'Afar', amh: 'Amharic', ara: 'Arabic', aze: 'Azerbaijani', ber: 'Berber', bam: 'Bambara', bib: 'Bissa', ces: 'Czech', ckb: 'Kurdish',
  deu: 'German', dyu: 'Dyula', eng: 'English', fra: 'French', ful: 'Fula', hau: 'Hausa', heb: 'Hebrew', hin: 'Hindi', ita: 'Italian',
  kin: 'Kinyarwanda', kur: 'Kurdish', mkd: 'Macedonian', mos: 'Mooré', nld: 'Dutch', orm: 'Oromo', prs: 'Dari', pus: 'Pashto', roh: 'Romansh',
  ron: 'Romanian', run: 'Kirundi', som: 'Somali', sot: 'Sotho', spa: 'Spanish', sqi: 'Albanian', swa: 'Swahili', tgk: 'Tajik', tir: 'Tigrinya',
  tuk: 'Turkmen', uzb: 'Uzbek', xho: 'Xhosa', phu: 'Phuthi', bwq: 'Bobo', boz: 'Bozo', dog: 'Dogon', mey: 'Hassaniya', kao: 'Kassonke',
  mwk: 'Maninke', myk: 'Minyanka', sef: 'Senufo', son: 'Songhay', snk: 'Soninke', taq: 'Tamasheq',
};
/** Official languages only, as the app calls them that. Regional, national and working languages are left out. */
export const LANGUAGES = {
  AFG: ['prs', 'pus'], ARG: ['spa'], AUT: ['deu'], AZE: ['aze'], BDI: ['run', 'fra', 'eng'],
  BFA: ['mos', 'bib', 'dyu', 'ful'], // since January 2024, French is a working language
  BLZ: ['eng'], CHE: ['deu', 'fra', 'ita', 'roh'], COD: ['fra'], COG: ['fra'], CZE: ['ces'], DZA: ['ara', 'ber'],
  ESH: ['ara', 'spa'],
  ETH: ['aar', 'amh', 'orm', 'som', 'tir'], GNB: ['por'], IND: ['hin', 'eng'], IRQ: ['ara', 'kur'],
  ISR: ['heb'], // Arabic has a special status since the law of 2018
  JAM: ['eng'], LBN: ['ara'], LSO: ['sot', 'eng', 'xho', 'phu'], MDA: ['ron'],
  MKD: ['mkd', 'sqi'],
  MLI: ['bam', 'bwq', 'boz', 'dog', 'ful', 'mey', 'kao', 'mwk', 'myk', 'sef', 'son', 'snk', 'taq'], // constitution of 2023
  MUS: ['eng', 'fra'], MWI: ['eng'], NAM: ['eng'],
  NER: ['hau'], // since 2025, French and English are working languages
  RWA: ['kin', 'eng', 'fra', 'swa'], SXM: ['nld', 'eng'], TJK: ['tgk'], TKM: ['tuk'], UZB: ['uzb'],
};
L.por = 'Portuguese';

const cap = (en, nl, lat, lng, alt = []) => ({ en, nl, alt, lat, lng, approx: false });
/** Whole lists of capitals. The first one is what the quizzes ask for. */
export const CAPITALS = {
  BOL: [cap('Sucre', 'Sucre', -19.041, -65.26, []), cap('La Paz', 'La Paz', -16.5, -68.15)],
  GNQ: [cap('Ciudad de la Paz', 'Ciudad de la Paz', 1.589, 10.823, ['Djibloho', 'Oyala'])], // replaced Malabo in January 2026
  HKG: [], // a city itself; "City of Victoria" is a historical name
  LKA: [cap('Colombo', 'Colombo', 6.932, 79.858), cap('Sri Jayawardenepura Kotte', 'Sri Jayewardenepura Kotte', 6.9, 79.917, ['Kotte', 'Sri Jayawardenapura'])],
  MSR: [cap('Brades', 'Brades', 16.792, -62.211), cap('Plymouth', 'Plymouth', 16.706, -62.216)], // Plymouth was buried by the volcano in 1997
  SWZ: [cap('Mbabane', 'Mbabane', -26.317, 31.133), cap('Lobamba', 'Lobamba', -26.467, 31.2)],
};
/** Spelling of capitals: [in the source, English, Dutch]. The old spelling stays a good answer. */
export const CAPITAL_SPELLING = {
  AFG: ['Kabul', 'Kabul', 'Kaboel'], HUN: ['Budapest', 'Budapest', 'Boedapest'], ZAF: ['Cape Town', 'Cape Town', 'Kaapstad'],
  PYF: ['Papeetē', 'Papeete', 'Papeete'], SMR: ['City of San Marino', 'San Marino', 'San Marino'],
  KIR: ['South Tarawa', 'South Tarawa', 'Zuid-Tarawa'], MNG: ['Ulan Bator', 'Ulaanbaatar', 'Ulaanbaatar'],
};

/** km². Serbia without Kosovo, which the atlas shows as its own country; land won from the sea for Monaco, Singapore, Bahrain and Macao. */
export const AREA = {
  SRB: 77474, SSD: 644329, VAT: 0.49, MCO: 2.08, SGP: 736, BHR: 778, MAC: 33, GMB: 11295, BEN: 114763, URY: 176215,
  USA: 9525067, CHN: 9596961, PSE: 6020, ATA: 14200000, GIB: 6.8,
};

/** Newest official figures where the World Bank has none: [people, year]. */
export const POPULATION = {
  TWN: [23204000, 2026], VAT: [882, 2024], ESH: [610813, 2026], COK: [15040, 2021], AIA: [16010, 2024], JEY: [104540, 2024],
  GGY: [64781, 2023], WLF: [11620, 2023], BLM: [10562, 2025], SPM: [5819, 2025], SHN: [5651, 2021], MSR: [4386, 2023],
  FLK: [3662, 2021], NFK: [2188, 2021], NIU: [1681, 2022], PCN: [35, 2023],
};

/** Mount Afadja turned out to be far lower than was long thought. */
export const HIGHEST = { GHA: ['Leklata', 900] };

export const NAMES = {
  NRU: { nl: 'Naoero', en: 'Naoero' }, // the country changed its name in 2026
  SWZ: { nl: 'Eswatini', en: 'Eswatini' },
  HMD: { nl: 'Heard en McDonaldeilanden', en: 'Heard Island and McDonald Islands' },
  TCA: { nl: 'Turks- en Caicoseilanden', en: 'Turks and Caicos Islands' },
};
/** Official names: [Dutch, English]. */
export const OFFICIAL = {
  ALA: ['Åland', 'Åland'], AND: ['Vorstendom Andorra'], ATF: ['Franse Zuidelijke en Antarctische Gebieden'], BLM: ['Collectiviteit Saint-Barthélemy'],
  COK: ['Cookeilanden'], CPV: ['Republiek Kaapverdië'], ESH: ['Westelijke Sahara', 'Western Sahara'], FLK: ['Falklandeilanden'],
  FSM: ['Federale Staten van Micronesië'], GEO: ['Georgië'], HKG: ['Speciale Administratieve Regio Hongkong van de Volksrepubliek China'],
  IOT: ['Brits Indische Oceaanterritorium'], IRL: ['Ierland', 'Ireland'], KIR: ['Republiek Kiribati', 'Republic of Kiribati'],
  MDV: ['Republiek der Maldiven'], MHL: ['Republiek der Marshalleilanden'], MNP: ['Gemenebest van de Noordelijke Marianen'],
  NCL: ['Nieuw-Caledonië'], NFK: ['Territorium Norfolkeiland'], NLD: ['Koninkrijk der Nederlanden'], NRU: ['Republiek Naoero', 'Republic of Naoero'],
  NZL: ['Nieuw-Zeeland'], PCN: ['Pitcairneilanden'], PNG: ['Onafhankelijke Staat Papoea-Nieuw-Guinea'], SGS: ['Zuid-Georgia en de Zuidelijke Sandwicheilanden'],
  SLB: ['Salomonseilanden'], SMR: ['Republiek San Marino', 'Republic of San Marino'], SWZ: ['Koninkrijk Eswatini'], TCA: ['Turks- en Caicoseilanden'],
  TJK: ['Republiek Tadzjikistan'], UGA: ['Republiek Oeganda'], VGB: ['Britse Maagdeneilanden'], WLF: ['Territorium Wallis en Futuna'],
};

const near = (a, b) => Math.hypot(a.lat - b.lat, a.lng - b.lng) < 0.2;
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function applyCountryFixes(countries) {
  const byId = new Map(countries.map((c) => [c.id, c]));
  const each = (table, f) => { for (const [id, v] of Object.entries(table)) { const c = byId.get(id); if (!c) throw new Error(`no country ${id}`); f(c, v); } };
  const addAlt = (c, ...names) => { c.alt = [...new Set([...(c.alt || []), ...names.filter(Boolean)])]; };

  each(CURRENCIES, (c, v) => { c.currencies = v; });
  each(LANGUAGES, (c, v) => { c.languages = v.map((code) => { if (!L[code]) throw new Error(`no language ${code}`); return { code, en: L[code] }; }); });
  each(CAPITAL_SPELLING, (c, [from, en, nl]) => {
    c.capitals = c.capitals.map((x) => (x.en === from || x.en === en ? { ...x, en, nl, alt: [...new Set([...x.alt, from, en])].filter((s) => s !== nl) } : x));
    for (const city of c.cities) if (plain(city.name) === plain(from) || plain(city.name) === plain(en)) { city.name = en; if (nl !== en) city.nl = nl; else delete city.nl; }
  });
  each(CAPITALS, (c, v) => {
    c.capitals = v;
    for (const city of c.cities) city.cap = v.some((x) => near(x, city) && (plain(city.name) === plain(x.en) || plain(city.name) === plain(x.nl)));
    if (v[0] && !c.cities.some((x) => x.cap)) {
      if (c.cities.length >= 8) c.cities.pop();
      c.cities.push({ name: v[0].en, lat: v[0].lat, lng: v[0].lng, pop: 0, cap: true });
    }
  });
  each(NAMES, (c, v) => { addAlt(c, c.name.nl, c.name.en); c.name = v; addAlt(c, v.nl, v.en); });
  each(OFFICIAL, (c, [nl, en]) => { addAlt(c, c.official.nl, c.official.en); c.official = { nl, en: en ?? c.official.en }; addAlt(c, nl, c.official.en); });
  // How well known a country counts as comes from its people and size. Keep the figures from before: a new order would
  // give many levels, and daily puzzles that are drawn on the phone, other countries.
  for (const id of new Set([...Object.keys(AREA), ...Object.keys(POPULATION)])) { const c = byId.get(id); c.fameBy ??= [c.population?.value ?? 1, c.area ?? 1]; }
  each(AREA, (c, v) => { c.area = v; });
  each(POPULATION, (c, [value, year]) => { c.population = { value, year, source: 'official' }; });
  each(HIGHEST, (c, [name, elevation]) => { c.highest = { name, elevation }; });
  for (const id of [...Object.keys(AREA), ...Object.keys(POPULATION)]) {
    const c = byId.get(id);
    c.density = c.area && c.population ? Math.round((c.population.value / c.area) * 10) / 10 : null;
  }
  for (const c of countries) {
    // domains in right-to-left scripts came with the dot at the wrong end
    if (c.tld) c.tld = c.tld.map((d) => (d.endsWith('.') ? `.${d.slice(0, -1)}` : d));
    // a capital added to the list although it was already there under the same name
    if (c.cities) c.cities = c.cities.filter((x, i, all) => {
      const first = all.findIndex((y) => y.name === x.name && near(x, y));
      if (first !== i && x.cap) all[first].cap = true;
      return first === i;
    });
  }
  return countries;
}
