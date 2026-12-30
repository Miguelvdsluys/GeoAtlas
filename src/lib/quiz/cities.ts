/**
 * The city quiz: recognise a city by a fact, say which country it is in, estimate a number about it, or how far
 * apart two cities are. Names are typed and numbers go on the slider; after the answer comes another fact.
 */
import type { Country } from '@/data/types';
import type { T } from '@/i18n';
import { CITY_FACTS, type CityFacts, type CityNumber } from '@/data/cityFacts';
import { distanceKm } from '@/lib/geo';
import { hasPhoto } from '@/lib/photos';
import { itemKey } from '@/lib/srs';
import { hashString, pick, shuffle, weightedPick } from '@/lib/random';
import { normalize } from '@/lib/fuzzy';
import type { Difficulty } from '@/lib/xp';
import type { EstimateSpec } from '@/lib/estimate';
import { newCountries, type GenContext } from './engine';
import type { EstimateQ, Question, TypeQ } from './types';

type Topic = 'city-guess' | 'city-country' | 'city-numbers' | 'city-distance';
const TOPICS: { id: Topic; weight: number }[] = [
  { id: 'city-guess', weight: 5 }, { id: 'city-numbers', weight: 3.5 }, { id: 'city-country', weight: 1.5 }, { id: 'city-distance', weight: 1 },
];

export const cityName = (tx: Pick<T, 'lang'>, c: CityFacts) => (tx.lang === 'nl' ? c.nl : c.en);
const say = (tx: Pick<T, 'lang'>, p: { nl: string; en: string }) => (tx.lang === 'nl' ? p.nl : p.en);

/** Something to ask about a city; `key` is remembered so nothing comes back within a quiz. */
interface Entry { key: string; city: CityFacts }

/** Well-known cities in the quiz's countries first, then lesser-known ones, then the rest of those continents. */
function choose<E extends Entry>(ctx: GenContext, pool: Country[], list: E[]): E | null {
  const { atlas, cfg, rng, used } = ctx;
  const maxFame = cfg.difficulty === 'beginner' ? 1 : cfg.difficulty === 'medium' ? 2 : 3;
  const ids = new Set(pool.map((c) => c.id));
  const conts = new Set(pool.map((c) => c.continent));
  const near = (e: E) => conts.has(atlas.byId.get(e.city.c)!.continent);
  const all = list.filter((e) => atlas.byId.has(e.city.c) && !used.has(e.key));
  const close = all.filter((e) => near(e) && e.city.fame <= maxFame + 1);
  const other = newCountries(ctx, close, (e) => e.city.c);
  const known = other.length < close.length ? other : all;
  for (const tier of [
    known.filter((e) => ids.has(e.city.c) && e.city.fame <= maxFame),
    known.filter((e) => ids.has(e.city.c)),
    known.filter((e) => near(e) && e.city.fame <= maxFame),
    known.filter(near),
  ]) {
    if (!tier.length) continue;
    const fresh = tier.filter((e) => !used.has(`city:${e.city.id}`));
    const e = pick(fresh.length ? fresh : tier, rng);
    used.add(e.key);
    used.add(`city:${e.city.id}`);
    return e;
  }
  return null;
}

/** Ends of a slider for a height, length or count: a fixed place for each question, so the answer is not always in the middle. */
export function numberRange(n: Pick<CityNumber, 'value' | 'source' | 'kind'>): { min: number; max: number } {
  const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000];
  const h = hashString(`${n.source}:${n.value}`);
  const below = [3, 6, 12][h % 3], above = [3, 5, 9][Math.floor(h / 3) % 3];
  return { min: nice.filter((x) => x <= n.value / below).pop() ?? 1, max: nice.find((x) => x >= n.value * above) ?? n.value * 10 };
}

const YEARS: Record<Difficulty, number> = { beginner: 20, medium: 15, adaptive: 15, advanced: 12, expert: 8 };
const SHARE: Record<Difficulty, number> = { beginner: 0.35, medium: 0.3, adaptive: 0.3, advanced: 0.25, expert: 0.2 };
/** The slider for a number: years by the year (wider for long ago), everything else by proportion. */
export function numberSpec(n: Pick<CityNumber, 'value' | 'source' | 'kind'>, difficulty: Difficulty): EstimateSpec {
  if (n.kind === 'year') {
    const [min, max, times] = n.value < 0 ? [-1000, 500, 6] : n.value < 1100 ? [-500, 1500, 4] : n.value < 1750 ? [1000, 1900, 3] : [1700, 2030, 1];
    return { answer: n.value, min, max, scale: 'linear', margin: YEARS[difficulty] * times, format: 'year' };
  }
  return { answer: n.value, ...numberRange(n), scale: 'log', margin: SHARE[difficulty], format: n.kind === 'count' ? 'number' : n.kind };
}

export function cityQuestion(ctx: GenContext, pool: Country[], id: string): Question | null {
  const { tx, cfg, rng, atlas, used } = ctx;
  const country = (c: CityFacts) => atlas.byId.get(c.c)!;
  const hard = cfg.difficulty === 'advanced' || cfg.difficulty === 'expert';
  const story = (c: CityFacts, fact: { nl: string; en: string }): Question['story'] => ({
    name: cityName(tx, c), place: tx.name(country(c)), text: say(tx, fact), wiki: hasPhoto(c.wiki) ? c.wiki : undefined,
  });
  const base = (c: CityFacts) => ({ id, skill: 'fact' as const, items: [itemKey('fact', c.c)] });

  const ask: Record<Topic, () => Question | null> = {
    'city-guess': () => {
      const e = choose(ctx, pool, CITY_FACTS.flatMap((city) => city.facts.map((_, i) => ({ key: `cg:${city.id}:${i}`, city, i }))));
      if (!e) return null;
      const { city, i } = e;
      const name = cityName(tx, city);
      const c = country(city);
      // the harder levels only tell the continent
      const own = tx.name(c);
      const tellCountry = !hard && !normalize(name).includes(normalize(own)) && !normalize(own).includes(normalize(name));
      const q: TypeQ = {
        ...base(city), kind: 'type', title: tx.t('q.city.guess'), suggestFrom: 'cities',
        prompt: { type: 'clue', text: say(tx, city.facts[i]), place: tellCountry ? own : tx.continent(c.continent), flag: tellCountry ? c.cca2 : undefined },
        accepted: [city.nl, city.en, ...city.alt], display: name, hint: tx.t('q.hint.letter', { letter: name[0] }),
        story: story(city, city.facts[(i + 1) % city.facts.length]),
      };
      return q;
    },
    'city-country': () => {
      // "In which country is Singapore?" or Panama City gives itself away
      const open = CITY_FACTS.filter((x) => {
        const c = atlas.byId.get(x.c);
        return !!c && x.fame > (hard ? 1 : 0) && ![x.nl, x.en].some((n) => [c.name.nl, c.name.en].some((m) => normalize(n).includes(normalize(m))));
      });
      const e = choose(ctx, pool, open.map((city) => ({ key: `cc:${city.id}`, city })));
      if (!e) return null;
      const c = country(e.city);
      const q: TypeQ = {
        ...base(e.city), kind: 'type', title: tx.t('q.city.country', { city: cityName(tx, e.city) }), prompt: { type: 'text' }, suggestFrom: 'countries',
        answerCountry: c.id, accepted: [c.name.nl, c.name.en], display: tx.name(c), hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }),
        story: story(e.city, pick(e.city.facts, rng)),
      };
      return q;
    },
    'city-numbers': () => {
      const e = choose(ctx, pool, CITY_FACTS.flatMap((city) => city.numbers.map((n, i) => ({ key: `cn:${city.id}:${i}`, city, n }))));
      if (!e) return null;
      const q: EstimateQ = { ...base(e.city), kind: 'estimate', title: say(tx, e.n), ...numberSpec(e.n, cfg.difficulty), story: story(e.city, pick(e.city.facts, rng)) };
      return q;
    },
    'city-distance': () => {
      const e = choose(ctx, pool, CITY_FACTS.map((city) => ({ key: `cd:${city.id}`, city })));
      if (!e) return null;
      const from = e.city;
      const far = newCountries(ctx, CITY_FACTS.filter((x) => atlas.byId.has(x.c) && x.fame <= (hard ? 2 : 1) && !used.has(`cd:${x.id}`)
        && distanceKm([from.lng, from.lat], [x.lng, x.lat]) >= 500 && x.c !== from.c), (x) => x.c);
      if (!far.length) return null;
      const to = pick(far, rng);
      used.add(`cd:${to.id}`);
      const km = Math.round(distanceKm([from.lng, from.lat], [to.lng, to.lat]) / 10) * 10;
      const q: EstimateQ = {
        ...base(from), items: [itemKey('fact', from.c), itemKey('fact', to.c)], kind: 'estimate', title: tx.t('q.city.distance', { from: cityName(tx, from), to: cityName(tx, to) }),
        hint: tx.t('q.city.distanceHint'), answer: km, min: 200, max: 20000, scale: 'log', margin: SHARE[cfg.difficulty], step: 10, format: 'km', story: story(from, pick(from.facts, rng)),
      };
      return q;
    },
  };

  const chosen = TOPICS.find((x) => x.id === cfg.variant);
  if (chosen) return ask[chosen.id]();
  const first = weightedPick(TOPICS, (x) => x.weight, rng);
  for (const x of [first, ...shuffle(TOPICS.filter((y) => y !== first), rng)]) {
    const q = ask[x.id]();
    if (q) return q;
  }
  return null;
}
