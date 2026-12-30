import type { City, Country, PhysFeature } from '@/data/types';
import { CULTURE, type CultureCat } from '@/data/culture';
import { LARGEST_CITY } from '@/data/trivia';
import { distanceKm, distanceToGeometry } from '@/lib/geo';
import { itemKey } from '@/lib/srs';
import { pick, sample, shuffle } from '@/lib/random';
import { GENERATORS, distractors, featureName, nid, type GenContext } from './engine';
import { FAMOUS_FEATURES, featureKindLabel, goodFeatureName } from './features';
import type { ChoiceQ, Option, Question, QuizModeId } from './types';

/**
 * Questions about one country for "Verover de wereld" (lib/conquest). The player knows which country it is, so every
 * question names the country and asks something about it: never "which country is this?". Half of the questions are
 * about what only this country has (its rivers, dishes, cities …), so an attack differs from country to country.
 */
type Ask = (ctx: GenContext, land: Country) => Question | null;
interface Topic {
  id: string;
  /** about something particular to this country, instead of a question that exists for every country */
  own?: boolean;
  asks: Ask[];
}

// ------------------------------------------------------------------------------------ helpers
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Does this text give the country away, like "Nederlandse kaas" or "Golf van Thailand"? */
function tellsCountry(label: string, land: Country): boolean {
  const stems = [land.name.nl, land.name.en].map((n) => plain(n).slice(0, 4));
  return plain(label).split(/[^\p{L}]+/u).some((w) => stems.some((s) => w.startsWith(s)));
}
/** Six answers, or four when there is not enough to choose from: always an even number. Null with fewer than four. */
function options(ctx: GenContext, right: Option, wrong: Iterable<Option>): Option[] | null {
  const out = [right];
  const seen = new Set([plain(right.label)]);
  for (const o of wrong) {
    if (out.length === 6) break;
    if (seen.has(plain(o.label))) continue;
    seen.add(plain(o.label));
    out.push(o);
  }
  return out.length < 4 ? null : shuffle(out.slice(0, out.length < 6 ? 4 : 6), ctx.rng);
}
const choice = (land: Country, id: string, title: string, answer: string, opts: Option[] | null, explain: string): ChoiceQ | null =>
  opts && { id: nid(`land-${id}`), kind: 'choice', skill: 'fact', items: [itemKey('fact', land.id)], prompt: { type: 'text' }, title, options: opts, answer, optionStyle: 'text', explain };
const nearFirst = (ctx: GenContext, land: Country, list: Country[]) => {
  const rest = shuffle(list, ctx.rng);
  return [...rest.filter((c) => c.subregion === land.subregion), ...rest.filter((c) => c.subregion !== land.subregion && c.continent === land.continent), ...rest.filter((c) => c.continent !== land.continent)];
};

/** A question type that already exists, with this country as its subject. */
const existing = (mode: QuizModeId, variant: string, cfg: Partial<GenContext['cfg']> = {}): Ask => (ctx, land) => {
  const q = GENERATORS[mode]!({ ...ctx, cfg: { ...ctx.cfg, mode, variant, ...cfg } }, [land]);
  // the flag above another question would give away the flag question
  return q?.kind === 'choice' && q.prompt.type === 'flag' ? { ...q, prompt: { type: 'text' } } : q;
};

/** Only when the answer does not give itself away: not "Surinaamse dollar" for Suriname or "Tunis" for Tunisia. */
const fair = (how: Ask): Ask => (ctx, land) => {
  const q = how(ctx, land);
  return q?.kind === 'choice' && tellsCountry(q.options.find((o) => o.id === q.answer)!.label, land) ? null : q;
};

// ------------------------------------------------------------------------------------ cities
const isCapital = (land: Country, c: City) => c.cap || land.capitals.some((x) => distanceKm([x.lng, x.lat], [c.lng, c.lat]) < 40);
/** Well-known cities of a country besides the capital and the largest one, which have questions of their own. */
function otherCities(ctx: GenContext, land: Country): City[] {
  const big = LARGEST_CITY[land.id];
  return land.cities.slice().sort((a, b) => b.pop - a.pop).slice(0, 9)
    .filter((c, i) => i > 0 && !isCapital(land, c) && c.name !== big?.en && (!big?.nl || c.nl !== big.nl) && !tellsCountry(ctx.tx.city(c), land));
}
const cityKey = (land: Country, c: City) => `landcity:${land.id}:${c.name}`;
/** Cities that were not shown in an earlier question of this attack. */
const freshCities = (ctx: GenContext, land: Country) => otherCities(ctx, land).filter((c) => !ctx.used.has(cityKey(land, c)));
const show = (ctx: GenContext, land: Country, cs: City[]) => cs.forEach((c) => ctx.used.add(cityKey(land, c)));
/** Cities of countries nearby, none with a name that this country has too. */
function* foreignCities(ctx: GenContext, land: Country): Generator<Option> {
  const own = new Set(land.cities.flatMap((c) => [plain(c.name), plain(ctx.tx.city(c))]));
  for (const x of nearFirst(ctx, land, ctx.atlas.playable.filter((c) => c.id !== land.id))) {
    const c = pick(otherCities(ctx, x).slice(0, 4), ctx.rng);
    if (c && !own.has(plain(c.name)) && !own.has(plain(ctx.tx.city(c))) && !tellsCountry(ctx.tx.city(c), land)) yield { id: `${x.id}:${c.name}`, label: ctx.tx.city(c) };
  }
}
const cityIn: Ask = (ctx, land) => {
  const c = pick(freshCities(ctx, land).slice(0, 5), ctx.rng);
  if (!c) return null;
  show(ctx, land, [c]);
  const name = ctx.tx.city(c);
  return choice(land, 'city', ctx.tx.t('q.land.city', { country: ctx.tx.name(land) }), 'right', options(ctx, { id: 'right', label: name }, foreignCities(ctx, land)),
    ctx.tx.t('q.land.cityExplain', { city: name, country: ctx.tx.name(land) }));
};
const cityNotIn: Ask = (ctx, land) => {
  const own = freshCities(ctx, land);
  const wrong = foreignCities(ctx, land).next().value as Option | undefined;
  if (own.length < 3 || !wrong) return null;
  const shown = sample(own, own.length < 5 ? 3 : 5, ctx.rng);
  show(ctx, land, shown);
  const from = ctx.atlas.byId.get(wrong.id.split(':')[0])!;
  return choice(land, 'notcity', ctx.tx.t('q.land.notCity', { country: ctx.tx.name(land) }), wrong.id, options(ctx, wrong, shown.map((c) => ({ id: c.name, label: ctx.tx.city(c) }))),
    ctx.tx.t('q.land.cityExplain', { city: wrong.label, country: ctx.tx.name(from) }));
};
/** The capital among other cities of the same country: Canberra, not Sydney. */
const capitalOwn: Ask = (ctx, land) => {
  const cap = land.capitals[0];
  const others = land.cities.slice().sort((a, b) => b.pop - a.pop).slice(0, 8).filter((c) => !isCapital(land, c));
  if (!cap || others.length < 3) return null;
  const name = ctx.tx.capital(cap);
  const opts = options(ctx, { id: 'right', label: name }, others.slice(0, 5).map((c) => ({ id: c.name, label: ctx.tx.city(c) })));
  if (opts) show(ctx, land, others.slice(0, 5));
  return choice(land, 'capital', ctx.tx.t('q.capOf', { country: ctx.tx.name(land) }), 'right', opts, ctx.tx.t('q.explain.capital', { capital: ctx.tx.capitals(land), country: ctx.tx.name(land) }));
};
const cityPin: Ask = (ctx, land) => {
  // in a small country every tap would be right
  const c = (land.area ?? 0) < 40000 ? undefined : pick(freshCities(ctx, land).filter((x) => x.pop >= 50000).slice(0, 4), ctx.rng);
  if (!c) return null;
  show(ctx, land, [c]);
  const { tx } = ctx, place = tx.city(c), country = tx.name(land);
  return {
    id: nid('land-pin'), kind: 'map-point', skill: 'pin', items: [`pin:city:${land.id}:${c.name}`], title: tx.t('q.pinCity', { place, country }),
    target: { lng: c.lng, lat: c.lat, name: `${place} (${country})` }, tolerance: 80, pointScore: true, explain: tx.t('q.land.cityExplain', { city: place, country }),
  };
};
/** The capital closest to this country's own one. */
const nearestCapital: Ask = (ctx, land) => {
  const { atlas, tx, rng } = ctx;
  const own = land.capitals[0];
  if (!own) return null;
  const list = atlas.playable.filter((c) => c.id !== land.id && c.capitals.length)
    .map((c) => ({ c, km: Math.min(...c.capitals.map((x) => distanceKm([own.lng, own.lat], [x.lng, x.lat]))) })).sort((a, b) => a.km - b.km);
  const [best, ...rest] = list;
  // clearly further away, but not absurdly far
  const wrong = rest.filter((x) => x.km > best.km * 1.25 + 30).slice(0, 9);
  const name = (c: Country) => tx.capital(c.capitals[0]);
  return choice(land, 'near', tx.t('q.land.nearCapital', { country: tx.name(land) }), best.c.id, options(ctx, { id: best.c.id, label: name(best.c) }, shuffle(wrong, rng).map(({ c }) => ({ id: c.id, label: name(c) }))),
    tx.t('q.land.nearCapitalExplain', { capital: name(best.c), other: tx.name(best.c), km: tx.num(Math.round(best.km)) }));
};

// ------------------------------------------------------------------------------------ nature
/** Seas that Natural Earth links to a country that does not lie on them. */
const NOT_ON_SEA = ['sea:mediterranean-sea JOR', 'gulf:gulf-of-california USA', 'gulf:gulf-of-bothnia EST', 'gulf:gulf-of-alaska CAN', 'sea:south-china-sea KHM'];
/** Side branches in a river delta. */
const DELTA_BRANCH = /protoka|bratul/i;
/** Which of these rivers (lakes, seas …) does the country have? Sometimes: point it out on the map. */
const nature = (key: 'river' | 'lake' | 'range' | 'peak' | 'desert' | 'sea' | 'island', kinds: PhysFeature['kind'][], onMap = false): Ask => (ctx, land) => {
  const { atlas, tx, rng } = ctx;
  const shape = atlas.shapeById.get(land.id)?.geometry;
  const cap = land.capitals[0];
  const water = key === 'sea';
  if (!shape || !cap || (water && land.landlocked)) return null;
  const known = (f: PhysFeature) => kinds.includes(f.kind) && goodFeatureName(f) && !DELTA_BRANCH.test(f.name.en) && (FAMOUS_FEATURES.has(f.id) || (!water && (f.rank ?? 9) <= (key === 'river' ? 5 : 7)) || f.kind === 'peak') && !tellsCountry(tx.fname(f), land);
  const mine = shuffle(atlas.features.filter((f) => known(f) && f.countries.includes(land.id) && !NOT_ON_SEA.includes(`${f.id} ${land.id}`) && tx.fname(f) !== land.highest?.name && f.name.en !== land.highest?.name && !ctx.used.has(`phys:${f.id}`)), rng)
    // Natural Earth links some features to countries that are merely nearby
    // (and a sea near faraway islands is not what people think of: the Caribbean for the Netherlands)
    .find((f) => key === 'river' || (distanceToGeometry([f.lng, f.lat], shape) < (water ? 1500 : 100) && (!water || distanceKm([f.lng, f.lat], [cap.lng, cap.lat]) < 4000)));
  if (!mine) return null;
  const name = tx.fname(mine);
  const explain = tx.t('q.explain.feature', { name, kind: tx.kind(featureKindLabel(mine)), countries: mine.countries.map((id) => atlas.byId.get(id)).filter((c): c is Country => !!c?.sovereign).map((c) => tx.name(c)).join(', ') });
  if (onMap) {
    if (mine.point || mine.kind === 'peak' || !ctx.physGeoms?.has(mine.id)) return null;
    ctx.used.add(`phys:${mine.id}`);
    return {
      id: nid('land-phys'), kind: 'map-point', skill: 'phys', items: [`phys:${mine.id}`], title: tx.t('q.physClick', { thing: featureName(tx, mine) }),
      target: { lng: mine.lng, lat: mine.lat, featureId: mine.id, name }, tolerance: 100, pointScore: false, explain,
    };
  }
  // the links are not complete, so a wrong answer never touches the country or its neighbours
  const around = new Set([land.id, ...land.borders]);
  const far = atlas.features.filter((f) => known(f) && f.countries.length > 0 && !f.countries.some((id) => around.has(id)));
  const near = far.filter((f) => f.countries.some((id) => atlas.byId.get(id)?.continent === land.continent));
  function* wrong(): Generator<Option> {
    for (const f of [...shuffle(near, rng), ...shuffle(far, rng)]) if (!water || distanceToGeometry([f.lng, f.lat], shape!) > 1200) yield { id: f.id, label: tx.fname(f) };
  }
  ctx.used.add(`phys:${mine.id}`);
  return choice(land, key, tx.t(`q.land.${key}`, { country: tx.name(land) }), mine.id, options(ctx, { id: mine.id, label: name }, wrong()), explain);
};
const highestHow: Ask = (ctx, land) => {
  const h = land.highest;
  if (!h || h.elevation < 100) return null;
  return ladder(ctx, land, 'height', h.elevation, 1.35, (n) => `${ctx.tx.num(n)} m`, ctx.tx.t('q.explain.highest', { country: ctx.tx.name(land), name: h.name, m: ctx.tx.num(h.elevation) }));
};
const landmark: Ask = (ctx, land) => {
  const { atlas, tx, rng } = ctx;
  const label = (l: { nl: string; en: string }) => (tx.lang === 'nl' ? l.nl : l.en);
  const l = pick(land.landmarks.filter((x) => !tellsCountry(label(x), land) && !ctx.used.has(`lm:${x.wiki}`)), rng);
  const shape = atlas.shapeById.get(land.id)?.geometry;
  if (!l || !shape) return null;
  ctx.used.add(`lm:${l.wiki}`);
  function* wrong(): Generator<Option> {
    for (const c of nearFirst(ctx, land, atlas.playable.filter((x) => x.id !== land.id && x.landmarks.length > 0))) {
      const x = pick(c.landmarks, rng)!;
      // a waterfall or mountain on the border belongs to both countries
      if (!tellsCountry(label(x), land) && distanceToGeometry([x.lng, x.lat], shape!) > 60) yield { id: x.wiki, label: label(x) };
    }
  }
  return choice(land, 'landmark', tx.t('q.land.landmark', { country: tx.name(land) }), l.wiki, options(ctx, { id: l.wiki, label: label(l) }, wrong()), tx.t('q.explain.landscape', { name: label(l), country: tx.name(land) }));
};

// ------------------------------------------------------------------------------------ people
const CULTURE_KINDS: Record<string, CultureCat[]> = { food: ['food', 'drink'], festival: ['festival'], music: ['music', 'sport'], clothing: ['clothing'], greeting: ['greeting'], custom: ['custom'] };
const culture: Ask = (ctx, land) => {
  const { tx, rng, atlas } = ctx;
  const label = (e: { nl: string; en: string }) => { const s = tx.lang === 'nl' ? e.nl : e.en; return s.charAt(0).toUpperCase() + s.slice(1); };
  const e = pick(CULTURE.filter((x) => x.c === land.id && !tellsCountry(label(x), land) && !ctx.used.has(`cult:${x.id}`)), rng);
  if (!e) return null;
  ctx.used.add(`cult:${e.id}`);
  const [kind, cats] = Object.entries(CULTURE_KINDS).find(([, list]) => list.includes(e.cat))!;
  const others = CULTURE.filter((x) => cats.includes(x.cat) && x.c !== land.id && atlas.byId.has(x.c) && !x.not?.includes(land.id) && !e.not?.includes(x.c) && !tellsCountry(label(x), land));
  const near = shuffle(others.filter((x) => atlas.byId.get(x.c)!.continent === land.continent), rng);
  return choice(land, 'culture', tx.t(`q.land.${kind}` as never, { country: tx.name(land) }), e.id,
    options(ctx, { id: e.id, label: label(e) }, [...near.slice(0, 3), ...shuffle(others, rng)].map((x) => ({ id: x.id, label: label(x) }))), tx.lang === 'nl' ? e.factNl : e.factEn);
};
/** French Guiana and the Spanish towns in Morocco: borders that people may or may not count. */
const DOUBTFUL_BORDERS = ['BRA~FRA', 'FRA~SUR', 'ESP~MAR', 'FRA~NLD'];
const notNeighbor: Ask = (ctx, land) => {
  const { atlas, tx, rng } = ctx;
  const doubt = (id: string) => DOUBTFUL_BORDERS.includes([land.id, id].sort().join('~'));
  const own = land.borders.map((id) => atlas.byId.get(id)).filter((c): c is Country => !!c?.sovereign && !doubt(c.id));
  if (own.length < 3) return null;
  // a neighbour of a neighbour: close, but no shared border
  const second = [...new Set(own.flatMap((c) => c.borders))].map((id) => atlas.byId.get(id)).filter((c): c is Country => !!c?.sovereign && c.id !== land.id && !land.borders.includes(c.id) && !doubt(c.id));
  const odd = pick(second, rng);
  if (!odd) return null;
  return choice(land, 'notneighbor', tx.t('q.land.notNeighbor', { country: tx.name(land) }), odd.id, options(ctx, { id: odd.id, label: tx.name(odd) }, shuffle(own, rng).map((c) => ({ id: c.id, label: tx.name(c) }))),
    tx.t('q.explain.neighbors', { country: tx.name(land), list: land.borders.map((b) => tx.name(atlas.byId.get(b))).join(', ') }));
};
/** Pairs of flags that are (almost) the same: never both in one question. */
const TWIN_FLAGS = ['ROU~TCD', 'IDN~MCO', 'LUX~NLD'];
const flag: Ask = (ctx, land) => {
  const { atlas, tx, rng } = ctx;
  const mine = new Set(land.flagColors);
  const alike = (c: Country) => { const same = c.flagColors.filter((x) => mine.has(x)).length; return same / (mine.size + c.flagColors.length - same || 1); };
  const others = shuffle(atlas.playable.filter((c) => c.id !== land.id && c.cca2 && !TWIN_FLAGS.includes([land.id, c.id].sort().join('~'))), rng).sort((a, b) => alike(b) - alike(a)).slice(0, 12);
  const colors = land.flagColors.map((k) => tx.t(`color.${k}` as never)).join(', ');
  return {
    id: nid('land-flag'), kind: 'choice', skill: 'flag', items: [itemKey('flag', land.id)], prompt: { type: 'text' }, title: tx.t('q.whichFlag', { country: tx.name(land) }), answer: land.id, optionStyle: 'flag',
    options: shuffle([land, ...sample(others, 5, rng)], rng).map((c) => ({ id: c.id, label: tx.name(c), flag: c.cca2 })), explain: tx.t('q.explain.flag', { country: tx.name(land), colors }),
  };
};
const tld: Ask = (ctx, land) => {
  const { atlas, tx } = ctx;
  const own = land.tld[0];
  if (own?.length !== 3) return null;
  const others = nearFirst(ctx, land, atlas.playable.filter((c) => c.id !== land.id && c.tld[0]?.length === 3 && !land.tld.includes(c.tld[0])));
  // the same first letter makes you think
  const wrong = [...others.filter((c) => c.tld[0][1] === own[1]).slice(0, 4), ...others].map((c) => ({ id: c.id, label: c.tld[0] }));
  return choice(land, 'tld', tx.t('q.land.tld', { country: tx.name(land) }), land.id, options(ctx, { id: land.id, label: own }, wrong), tx.t('q.explain.tld', { country: tx.name(land), tld: own }));
};

// ------------------------------------------------------------------------------------ numbers
const round2 = (v: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
/** The right number among others that are each `step` times as big as the one before. */
function ladder(ctx: GenContext, land: Country, key: 'height' | 'people' | 'size', value: number, step: number, show: (n: number) => string, explain: string): Question | null {
  const at = Math.floor(ctx.rng() * 6);
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: String(i), label: show(round2(value * step ** (i - at))) }));
  if (new Set(rows.map((r) => r.label)).size < 6) return null;
  return choice(land, key, ctx.tx.t(`q.land.${key}`, { country: ctx.tx.name(land) }), String(at), rows, explain);
}
/** Which country is about as big, or has about as many people? The others clearly differ. */
const twin = (key: 'twinPeople' | 'twinSize', get: (c: Country) => number | null | undefined): Ask => (ctx, land) => {
  const { atlas, tx, rng } = ctx;
  const own = get(land);
  if (!own) return null;
  const ratio = (c: Country) => { const v = get(c)!; return Math.max(v, own) / Math.min(v, own); };
  const all = atlas.playable.filter((c) => c.id !== land.id && !!get(c));
  const right = pick(all.filter((c) => ratio(c) <= 1.12), rng);
  const wrong = shuffle(all.filter((c) => ratio(c) >= 1.6), rng).sort((a, b) => Math.floor(ratio(a) / 2) - Math.floor(ratio(b) / 2)).slice(0, 14);
  if (!right) return null;
  const fmt = (c: Country) => (key === 'twinPeople' ? tx.people(get(c)!) : tx.km2(get(c)!));
  return choice(land, key, tx.t(`q.land.${key}`, { country: tx.name(land) }), right.id, options(ctx, { id: right.id, label: tx.name(right) }, shuffle(wrong, rng).map((c) => ({ id: c.id, label: tx.name(c) }))),
    tx.t('q.explain.compare', { a: tx.name(land), va: fmt(land), b: tx.name(right), vb: fmt(right) }));
};
const people: Ask = (ctx, land) => {
  const v = land.population?.value;
  return v ? ladder(ctx, land, 'people', v, 1.6, (n) => ctx.tx.people(n), ctx.tx.t('q.land.peopleExplain', { country: ctx.tx.name(land), n: ctx.tx.people(v) })) : null;
};
const size: Ask = (ctx, land) => {
  const v = land.area;
  return v && v >= 100 ? ladder(ctx, land, 'size', v, 1.6, (n) => ctx.tx.km2(n), ctx.tx.t('q.land.sizeExplain', { country: ctx.tx.name(land), n: ctx.tx.km2(v) })) : null;
};
/** Two answers only. Against a country with a fair difference. */
const higherLower = (variant: string): Ask => (ctx, land) => {
  for (const other of sample(ctx.atlas.playable.filter((c) => c.id !== land.id), 12, ctx.rng)) {
    const q = GENERATORS['higher-lower']!({ ...ctx, cfg: { ...ctx.cfg, mode: 'higher-lower', variant } }, [land, other]);
    if (q) return q;
  }
  return null;
};
const rank: Ask = (ctx, land) => {
  const variant = pick(['latitude', 'density'], ctx.rng)!;
  const q = GENERATORS.ranking!({ ...ctx, cfg: { ...ctx.cfg, mode: 'ranking', variant, difficulty: 'beginner' } }, [land, ...distractors(ctx, land, 3, (c) => c.density != null)]);
  return q;
};

// ------------------------------------------------------------------------------------ the mix
/** Each topic comes up once per attack; its ways of asking are tried in random order. */
const TOPICS: Topic[] = [
  { id: 'capital', asks: [fair(existing('capitals', 'capital-of')), existing('capitals', 'click'), fair(capitalOwn)] },
  { id: 'flag', asks: [flag] },
  { id: 'highest', asks: [fair(existing('physical', 'highest')), highestHow] },
  { id: 'climate', asks: [existing('physical', 'climate')] },
  { id: 'city', asks: [fair(existing('trivia', 'largest-city'))] },
  { id: 'currency', asks: [fair(existing('trivia', 'currency'))] },
  { id: 'language', asks: [fair(existing('trivia', 'language'))] },
  { id: 'year', asks: [existing('trivia', 'independence'), existing('trivia', 'eu'), existing('trivia', 'euro')] },
  { id: 'population', asks: [people, twin('twinPeople', (c) => c.population?.value)] },
  { id: 'area', asks: [size, twin('twinSize', (c) => c.area)] },
  { id: 'tld', asks: [tld] },
  { id: 'rank', asks: [rank] },
  { id: 'near', asks: [nearestCapital] },
  { id: 'neighbors', own: true, asks: [existing('neighbors', 'default', { difficulty: 'medium' }), notNeighbor] },
  { id: 'river', own: true, asks: [nature('river', ['river']), nature('river', ['river'], true)] },
  { id: 'lake', own: true, asks: [nature('lake', ['lake']), nature('lake', ['lake'], true)] },
  { id: 'range', own: true, asks: [nature('range', ['range']), nature('range', ['range'], true)] },
  { id: 'peak', own: true, asks: [nature('peak', ['peak'])] },
  { id: 'desert', own: true, asks: [nature('desert', ['desert'])] },
  { id: 'sea', own: true, asks: [nature('sea', ['sea', 'gulf', 'bay', 'strait'])] },
  { id: 'island', own: true, asks: [nature('island', ['island', 'islands'])] },
  { id: 'landmark', own: true, asks: [landmark] },
  { id: 'culture', own: true, asks: [culture] },
  { id: 'culture2', own: true, asks: [culture] },
  { id: 'cities', own: true, asks: [cityIn, cityNotIn] },
  { id: 'pin', own: true, asks: [cityPin] },
];
/** Easier questions, for the few countries with too little to ask about. */
const SPARE: Topic[] = [
  { id: 'easy-currency', asks: [existing('trivia', 'currency')] },
  { id: 'easy-language', asks: [existing('trivia', 'language')] },
  { id: 'hl-elevation', asks: [higherLower('elevation')] },
  { id: 'hl-density', asks: [higherLower('density')] },
];
const CAPITAL = TOPICS[0];

export function landQuestion(ctx: GenContext): Question | null {
  const { rng, used } = ctx;
  const land = ctx.atlas.byId.get(ctx.cfg.focusIds?.[0] ?? '');
  if (!land) return null;
  const free = (x: Topic) => !used.has(`land:${x.id}`);
  const ask = (topic: Topic): Question | null => {
    used.add(`land:${topic.id}`);
    for (const how of shuffle(topic.asks, rng)) {
      const q = how(ctx, land);
      if (q) { used.add(topic.own ? `landown:${topic.id}` : `landall:${topic.id}`); return q; }
    }
    return null;
  };
  // as many questions about what is particular to this country as questions that fit every country
  const asked = (prefix: string) => [...used].filter((k) => k.startsWith(prefix)).length;
  const ownFirst = asked('landown:') === asked('landall:') ? rng() < 0.5 : asked('landown:') < asked('landall:');
  const open = shuffle(TOPICS.filter(free), rng);
  for (let topic of [...open.filter((x) => !!x.own === ownFirst), ...open.filter((x) => !!x.own !== ownFirst), ...SPARE.filter(free)]) {
    if (!free(topic)) continue;
    // the explanation of the largest city names the capital too, so the capital is asked first
    if (topic.id === 'city' && free(CAPITAL)) topic = CAPITAL;
    const q = ask(topic);
    if (q) return q;
  }
  return null;
}
