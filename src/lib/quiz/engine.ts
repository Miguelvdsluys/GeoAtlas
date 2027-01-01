import type { AtlasData, Country, PhysFeature } from '@/data/types';
import type { T } from '@/i18n';
import type { Geometry } from 'geojson';
import { countryMastery, itemKey, priority, type ItemStat } from '@/lib/srs';
import { pick, randomRng, sample, seeded, shuffle, weightedPick, type RNG } from '@/lib/random';
import { shortestBorderPath, mainClimateGroup, distanceKm, distanceToGeometry } from '@/lib/geo';
import { dueKeys, reviewTarget } from './review';
import { landQuestion } from './land';
import { dailyTheme } from './daily';
import { parsePlanItem, type PlanItem } from './planItem';
import { isFlagMode } from '@/lib/flagRecent';
import { dealFlags, flagFits, flagsPerQuestion, isDealtMode, matchPairs } from './flagPlan';
import { FILL_SHADES, flagFills, sameFlags, wrongFills } from '@/lib/flagGames';
import { isClassicLevel, levelConfig, levelsByStep, levelsFor, type LevelDef } from '@/lib/levels';
import { PINS, dagprikQuestion } from '@/lib/dagprik';
import { HOP_LEVELS, hopDistances, hopGraphOf, hopRoute } from '@/lib/hop';
import { INDEPENDENCE, EU_JOIN, EURO_CASH, LARGEST_CITY } from '@/data/trivia';
import { ESTIMATE_RECORDS, ESTIMATE_YEARS, type EstimateFact } from '@/data/estimates';
import { localPhoto } from '@/lib/photos';
import { logRange, yearRange, type EstimateSpec } from '@/lib/estimate';
import type {
  BorderQ, ChoiceQ, EstimateQ, HopQ, MapClickQ, MapPointQ, MatchQ, MysteryQ, NeighborsQ, Option, OrderQ, Question, QuizConfig, QuizModeId, TypeQ,
} from './types';
import { CULTURE, type CultureCat } from '@/data/culture';
import { SKYLINES, type SkylineCity } from '@/data/skylines';
import { hasPhoto } from '@/lib/photos';
import { cityQuestion } from './cities';
import { countHad, forgetHad, markHad, questionSubjects, repeats } from './repeats';
import { fameRange, spotPhoto, spotsOf } from '@/lib/photoPin';
import { FAMOUS_FEATURES, featureKindLabel, featurePhrase, goodFeatureName } from './features';

export interface GenContext {
  atlas: AtlasData;
  physGeoms: Map<string, Geometry> | null;
  items: Record<string, ItemStat>;
  mistakes: { key: string; ts: number }[];
  tx: T;
  rng: RNG;
  cfg: QuizConfig;
  used: Set<string>;
  index: number;
  /** Subjects already asked in earlier levels of the same ladder: avoided while fresh ones remain. */
  prior?: Set<string>;
  /** The first draw repeated a country: only take facts and photos of countries this quiz did not have, if there are any. */
  again?: boolean;
  /** The question was laid down beforehand (daily challenge, see dailyPlan): nothing is drawn. */
  fixed?: PlanItem;
}

// ------------------------------------------------------------------------------------ pools
/**
 * Countries most people know (big economies, popular holiday destinations, frequently in the news). Size alone puts
 * Mongolia or Chad ahead of the Netherlands or Greece; this list keeps the first levels about familiar countries.
 */
const WELL_KNOWN = new Set([
  'USA', 'CAN', 'MEX', 'BRA', 'ARG', 'CHL', 'PER', 'COL', 'CUB', 'JAM', 'GBR', 'FRA', 'DEU', 'ITA', 'ESP', 'PRT', 'NLD', 'BEL',
  'CHE', 'AUT', 'SWE', 'NOR', 'DNK', 'FIN', 'ISL', 'IRL', 'POL', 'GRC', 'TUR', 'RUS', 'UKR', 'CZE', 'HUN', 'HRV', 'CHN', 'JPN',
  'KOR', 'IND', 'THA', 'IDN', 'VNM', 'PHL', 'SAU', 'ARE', 'ISR', 'IRN', 'PAK', 'AUS', 'NZL', 'EGY', 'ZAF', 'MAR', 'KEN', 'NGA',
  'ETH', 'TZA', 'GHA', 'SEN', 'TUN', 'MDG',
]);
/** The countries nearly everyone can place: the first level is about these. */
const ICONIC = new Set([
  'USA', 'CAN', 'MEX', 'BRA', 'ARG', 'GBR', 'FRA', 'DEU', 'ITA', 'ESP', 'NLD', 'RUS', 'CHN', 'JPN', 'IND', 'AUS', 'EGY', 'ZAF',
  'TUR', 'GRC',
]);
export function fame(c: Country): number {
  return 0.55 * Math.log10(Math.max(1, c.population?.value ?? 1)) + 0.45 * Math.log10(Math.max(1, c.area ?? 1))
    + (WELL_KNOWN.has(c.id) ? 3 : 0) + (ICONIC.has(c.id) ? 3 : 0);
}

export function regionPool(atlas: AtlasData, cfg: Pick<QuizConfig, 'region' | 'customIds'>, items: Record<string, ItemStat> = {}): Country[] {
  const all = atlas.playable;
  switch (cfg.region) {
    case 'world': return all;
    case 'custom': {
      const set = new Set(cfg.customIds ?? []);
      const r = all.filter((c) => set.has(c.id));
      return r.length ? r : all;
    }
    case 'weak': {
      const scored = all.map((c) => ({ c, m: countryMastery(items, c.id) }));
      const weak = scored.filter((x) => x.m.attempts > 0 && x.m.level <= 2).map((x) => x.c);
      if (weak.length >= 6) return weak;
      // not enough practised: lowest mastery incl. untouched
      return scored.sort((a, b) => a.m.value - b.m.value).slice(0, 30).map((x) => x.c);
    }
    default: return all.filter((c) => c.continent === cfg.region);
  }
}

/** Countries eligible for this quiz after region + difficulty filtering. */
export function quizPool(atlas: AtlasData, cfg: QuizConfig, items: Record<string, ItemStat>, mistakes: { key: string }[] = []): Country[] {
  const pool = fullPool(atlas, cfg, items, mistakes);
  if (!cfg.avoid?.length) return pool;
  const skip = new Set(cfg.avoid);
  const left = pool.filter((c) => !skip.has(c.id));
  return left.length ? left : pool;
}
/**
 * The flags a round of free play leaves out: those you had lately in any flag game, the most recent first, as many as
 * the pool can miss. Not when you chose the countries yourself or practise your own weak spots.
 */
export function flagsToAvoid(atlas: AtlasData, cfg: QuizConfig, recent: string[]): string[] {
  if (!isFlagMode(cfg.mode) || cfg.level || cfg.daily || cfg.journey || cfg.event || cfg.boss || cfg.conquest || cfg.challenge || cfg.seed || cfg.focusIds?.length
    || cfg.region === 'custom' || cfg.region === 'weak' || ['mistakes', 'review'].includes(cfg.gameMode)) return [];
  const pool = fullPool(atlas, cfg, {}).filter((c) => flagFits(cfg.mode, c, cfg.difficulty));
  const questions = ['time-attack', 'survival', 'marathon'].includes(cfg.gameMode) ? 45 : cfg.count;
  // some to spare, so a small region does not always bring the very same rest
  const spare = Math.floor(pool.length - questions * flagsPerQuestion(cfg.mode, cfg.difficulty) * 1.2);
  if (spare <= 0) return [];
  const ids = new Set(pool.map((c) => c.id));
  return recent.filter((id) => ids.has(id)).slice(0, Math.min(spare, 100));
}
function fullPool(atlas: AtlasData, cfg: QuizConfig, items: Record<string, ItemStat>, mistakes: { key: string }[] = []): Country[] {
  let pool = regionPool(atlas, cfg, items);
  if (cfg.focusIds?.length) {
    const s = new Set(cfg.focusIds);
    const f = pool.filter((c) => s.has(c.id));
    pool = f.length ? f : atlas.playable.filter((c) => s.has(c.id));
  }
  if (cfg.gameMode === 'mistakes') {
    const ids = new Set(mistakes.map((m) => m.key.split(':').slice(1).join(':')));
    const f = atlas.playable.filter((c) => ids.has(c.id));
    if (f.length) return f;
  }
  if (cfg.region === 'custom' || cfg.region === 'weak' || cfg.focusIds?.length) return pool;
  const sorted = pool.slice().sort((a, b) => fame(b) - fame(a));
  if (cfg.poolSize) return sorted.slice(0, Math.max(Math.min(8, sorted.length), cfg.poolSize));
  const frac = { beginner: 0.4, medium: 0.75, advanced: 1, expert: 1, adaptive: 1 }[cfg.difficulty];
  return sorted.slice(0, Math.max(Math.min(12, sorted.length), Math.round(sorted.length * frac)));
}

/** Four answers to choose from, six on the hard levels: always an even number, so the two columns are full. */
export const optionCount = (cfg: QuizConfig) => ({ beginner: 4, medium: 4, advanced: 6, expert: 6, adaptive: 4 }[cfg.difficulty]);
export const useTyping = (cfg: QuizConfig) => cfg.input === 'type';

/** Free play in a region that is smaller than the number of questions. Not when the countries were hand-picked to practise. */
const endsWhenDone = (cfg: QuizConfig) => cfg.mode !== 'hop' && ['normal', 'untimed', 'practice', 'record'].includes(cfg.gameMode)
  && !cfg.level && !cfg.daily && !cfg.journey && !cfg.event && !cfg.boss && !cfg.conquest && !cfg.focusIds?.length && cfg.region !== 'custom' && cfg.region !== 'weak';

/** Choose a subject country, avoiding repeats; adaptive mode prefers weak/due items for that skill. */
function chooseCountry(ctx: GenContext, pool: Country[], skill: string, filter?: (c: Country) => boolean): Country | null {
  let cands = pool.filter((c) => (!filter || filter(c)) && !ctx.used.has(`${skill}:${c.id}`));
  if (!cands.length && ctx.prior?.size) {
    // earlier levels used them all: allow those before repeating within this level
    for (const k of [...ctx.prior]) if (k.startsWith(`${skill}:`)) { ctx.used.delete(k); ctx.prior.delete(k); }
    cands = pool.filter((c) => (!filter || filter(c)) && !ctx.used.has(`${skill}:${c.id}`));
  }
  if (!cands.length) {
    // every country had its turn: a round with a fixed number of questions stops here instead of starting over
    if (endsWhenDone(ctx.cfg) && pool.some((c) => !filter || filter(c))) return null;
    // allow repeats once exhausted (marathon / survival)
    for (const k of [...ctx.used]) if (k.startsWith(`${skill}:`)) ctx.used.delete(k);
    cands = pool.filter((c) => !filter || filter(c));
  }
  if (!cands.length) return null;
  const c = ctx.cfg.difficulty === 'adaptive' || ctx.cfg.region === 'weak'
    ? weightedPick(cands, (x) => Math.max(0.05, priority(ctx.items[itemKey(skill as never, x.id)])), ctx.rng)
    : pick(cands, ctx.rng);
  ctx.used.add(`${skill}:${c.id}`);
  return c;
}

/**
 * Distractor countries: similar ones (same continent / neighbours) at higher difficulty. Countries this quiz already
 * showed come last, so the same names don't keep returning as answers.
 */
export function distractors(ctx: GenContext, correct: Country, n: number, filter?: (c: Country) => boolean, labelOf?: (c: Country) => string, clashes?: (c: Country, shown: Country[]) => boolean): Country[] {
  const { atlas, cfg, rng } = ctx;
  if (ctx.fixed) return ctx.fixed.options.filter((id) => id !== correct.id).map((id) => atlas.byId.get(id)!);
  const base = atlas.playable.filter((c) => c.id !== correct.id && (!filter || filter(c)));
  const hard = cfg.difficulty === 'advanced' || cfg.difficulty === 'expert';
  const sameCont = base.filter((c) => c.continent === correct.continent);
  const neighbors = base.filter((c) => correct.borders.includes(c.id));
  let pool: Country[];
  if (hard) pool = [...shuffle(neighbors, rng), ...shuffle(sameCont.filter((c) => c.subregion === correct.subregion), rng), ...shuffle(sameCont, rng)];
  else pool = shuffle(sameCont.length >= n ? sameCont : base, rng);
  let more: Country[] = [];
  if (cfg.difficulty === 'beginner') {
    const known = pool.sort((a, b) => fame(b) - fame(a)), first = Math.max(n * 3, 8);
    pool = known.slice(0, first);
    more = known.slice(first, first * 2);
  }
  const out: Country[] = [];
  // never show two options with the same text (e.g. Mont Nimba is the highest point of both Guinea and Ivory Coast)
  const labels = new Set(labelOf ? [labelOf(correct).toLowerCase()] : []);
  const shown = (c: Country) => countHad(ctx.used, `option:${c.id}`);
  const near = [...shuffle(pool, rng), ...more].map((c) => ({ c, n: shown(c) })).sort((a, b) => a.n - b.n).map((x) => x.c);
  for (const c of [...near, ...shuffle(base, rng)]) {
    if (out.length >= n) break;
    if (out.includes(c) || clashes?.(c, [correct, ...out])) continue;
    if (labelOf) { const l = labelOf(c).toLowerCase(); if (labels.has(l)) continue; labels.add(l); }
    out.push(c);
  }
  for (const c of [correct, ...out]) markHad(ctx.used, `option:${c.id}`);
  return out;
}
/** Two flags you can't tell apart (Chad and Romania) never stand next to each other. */
const flagClash = (c: Country, shown: Country[]) => sameFlags(c.id).some((id) => shown.some((x) => x.id === id));

const countryOption = (tx: T, c: Country): Option => ({ id: c.id, label: tx.name(c), flag: c.cca2 });
const countrySpellings = (c: Country) => [c.name.nl, c.name.en, c.official.nl, c.official.en, ...c.alt];
export const capitalSpellings = (c: Country) => c.capitals.flatMap((cap) => [cap.nl, cap.en, ...cap.alt]);

function choiceOrType(ctx: GenContext, base: Omit<ChoiceQ, 'kind' | 'options' | 'answer'> & { prompt: ChoiceQ['prompt'] }, correct: Country, opts?: { filter?: (c: Country) => boolean }): ChoiceQ | TypeQ {
  const { tx } = ctx;
  if (useTyping(ctx.cfg)) {
    return { ...base, kind: 'type', answerCountry: correct.id, accepted: countrySpellings(correct), display: tx.name(correct), suggestFrom: 'countries' };
  }
  const ds = distractors(ctx, correct, optionCount(ctx.cfg) - 1, opts?.filter, undefined, base.prompt.type === 'flag' ? flagClash : undefined);
  return { ...base, kind: 'choice', options: shuffle([correct, ...ds], ctx.rng).map((c) => countryOption(tx, c)), answer: correct.id, optionStyle: 'country' };
}

let qid = 0;
export const nid = (p: string) => `${p}-${++qid}-${Date.now().toString(36)}`;

// ------------------------------------------------------------------------------------ generators
type Gen = (ctx: GenContext, pool: Country[]) => Question | null;

const findCountry: Gen = (ctx, pool) => {
  const c = chooseCountry(ctx, pool, 'loc');
  if (!c) return null;
  const q: MapClickQ = {
    id: nid('find'), kind: 'map-click', skill: 'loc', items: [itemKey('loc', c.id)], target: c.id,
    title: ctx.tx.t('q.find', { country: ctx.tx.name(c) }),
    hint: ctx.tx.t('q.hint.continent', { continent: ctx.tx.continent(c.continent) }),
    explain: ctx.tx.t('q.explain.location', { country: ctx.tx.name(c), continent: ctx.tx.continent(c.continent), region: c.subregion ?? '' }),
  };
  return q;
};

const nameCountry: Gen = (ctx, pool) => {
  const c = chooseCountry(ctx, pool, 'loc');
  if (!c) return null;
  return choiceOrType(ctx, {
    id: nid('name'), skill: 'loc', items: [itemKey('loc', c.id)], prompt: { type: 'map', countryId: c.id },
    title: ctx.tx.t('q.name'), hint: ctx.tx.t('q.hint.letter', { letter: ctx.tx.name(c)[0] }),
    explain: ctx.tx.t('q.explain.location', { country: ctx.tx.name(c), continent: ctx.tx.continent(c.continent), region: c.subregion ?? '' }),
  }, c);
};

const capitals: Gen = (ctx, pool) => {
  const { tx, cfg, rng } = ctx;
  const variant = cfg.variant === 'mixed' || cfg.variant === 'default' ? pick(['capital-of', 'country-of', 'click'], rng) : cfg.variant;
  const withCap = (c: Country) => c.capitals.length > 0;
  if (variant === 'match') {
    const all = pool.filter(withCap), fresh = all.filter((c) => !ctx.used.has(`cap:${c.id}`));
    if (fresh.length < 3 && all.length >= 3 && endsWhenDone(cfg)) return null;
    const cs = sample(fresh.length < 3 ? all : fresh, 5, rng);
    cs.forEach((c) => ctx.used.add(`cap:${c.id}`));
    const q: MatchQ = {
      id: nid('match'), kind: 'match', skill: 'cap', items: cs.map((c) => itemKey('cap', c.id)), title: tx.t('q.capMatch'),
      pairs: cs.map((c) => ({ id: c.id, left: tx.name(c), right: tx.capital(c.capitals[0]) })),
    };
    return q;
  }
  const c = chooseCountry(ctx, pool, 'cap', withCap);
  if (!c) return null;
  const cap = c.capitals[0];
  const explain = tx.t('q.explain.capital', { capital: tx.capitals(c), country: tx.name(c) }) + (c.capitals.length > 1 ? ` ${tx.t('q.explain.multiCap')}` : '') + (c.id === 'NLD' ? ` ${tx.t('q.explain.nld')}` : '');
  if (variant === 'click') {
    const q: MapPointQ = {
      id: nid('capclick'), kind: 'map-point', skill: 'cap', items: [itemKey('cap', c.id)], title: tx.t('q.capClick', { capital: tx.capital(cap), country: tx.name(c) }),
      target: { lng: cap.lng, lat: cap.lat, name: tx.capital(cap) }, tolerance: 120, pointScore: true, focus: [c.id, ...c.borders.slice(0, 4)],
      explain, hint: tx.t('q.hint.inCountry', { country: tx.name(c) }),
    };
    return q;
  }
  if (variant === 'country-of') {
    return choiceOrType(ctx, {
      id: nid('capof'), skill: 'cap', items: [itemKey('cap', c.id)], prompt: { type: 'text' },
      title: tx.t('q.capCountry', { capital: tx.capital(cap) }), hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }), explain,
    }, c, { filter: withCap });
  }
  // capital-of
  if (useTyping(cfg)) {
    const q: TypeQ = {
      id: nid('cap'), kind: 'type', skill: 'cap', items: [itemKey('cap', c.id)], prompt: { type: 'flag', code: c.cca2 },
      title: tx.t('q.capOf', { country: tx.name(c) }), accepted: capitalSpellings(c), display: tx.capitals(c), suggestFrom: 'capitals',
      hint: tx.t('q.hint.letter', { letter: tx.capital(cap)[0] }), explain,
    };
    return q;
  }
  const ds = distractors(ctx, c, optionCount(cfg) - 1, withCap, (x) => tx.capital(x.capitals[0]));
  const q: ChoiceQ = {
    id: nid('cap'), kind: 'choice', skill: 'cap', items: [itemKey('cap', c.id)], prompt: { type: 'flag', code: c.cca2 },
    title: tx.t('q.capOf', { country: tx.name(c) }), answer: c.id, optionStyle: 'text',
    options: shuffle([c, ...ds], rng).map((x) => ({ id: x.id, label: tx.capital(x.capitals[0]) })), explain,
    hint: tx.t('q.hint.letter', { letter: tx.capital(cap)[0] }),
  };
  return q;
};

const flags: Gen = (ctx, pool) => {
  const { tx, cfg, rng } = ctx;
  const variant = cfg.variant === 'default' || cfg.variant === 'mixed' ? pick(['flag-to-country', 'country-to-flag'], rng) : cfg.variant;
  const c = chooseCountry(ctx, pool, 'flag', (x) => !!x.cca2);
  if (!c) return null;
  const colors = c.flagColors.map((k) => tx.t(`color.${k}` as never)).join(', ');
  const explain = tx.t('q.explain.flag', { country: tx.name(c), colors });
  if (variant === 'country-to-flag') {
    const ds = distractors(ctx, c, optionCount(cfg) - 1, undefined, undefined, flagClash);
    const q: ChoiceQ = {
      id: nid('flagr'), kind: 'choice', skill: 'flag', items: [itemKey('flag', c.id)], prompt: { type: 'text' }, title: tx.t('q.whichFlag', { country: tx.name(c) }),
      options: shuffle([c, ...ds], rng).map((x) => ({ id: x.id, label: tx.name(x), flag: x.cca2 })), answer: c.id, optionStyle: 'flag', explain,
      hint: tx.t('q.hint.colors', { colors }),
    };
    return q;
  }
  return choiceOrType(ctx, {
    id: nid('flag'), skill: 'flag', items: [itemKey('flag', c.id)], prompt: { type: 'flag', code: c.cca2 }, title: tx.t('q.flag'),
    hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }), explain,
  }, c);
};

/** How much two flags look alike: the share of colours they have in common, and a little for the same part of the world. */
export function flagLikeness(a: Country, b: Country): number {
  const all = new Set([...a.flagColors, ...b.flagColors]).size;
  const both = a.flagColors.filter((k) => b.flagColors.includes(k)).length;
  return (all ? both / all : 0) + (a.continent === b.continent ? 0.2 : 0);
}
/**
 * Wrong flags that look like the right one, more so on the hard levels. Flags this round already showed stay away as
 * long as there are others, and so do the ones it still has to ask (known for a level, see levelPrior).
 */
function lookAlikes(ctx: GenContext, correct: Country, n: number): Country[] {
  const { atlas, cfg, rng, used, prior } = ctx;
  const near = { beginner: 40, medium: 24, advanced: 14, expert: 10, adaptive: 24 }[cfg.difficulty];
  const seen = (c: Country) => used.has(`shown:${c.id}`) || (prior?.size ? !prior.has(`flag:${c.id}`) : used.has(`flag:${c.id}`));
  const all = atlas.playable.filter((c) => c.cca2 && c.id !== correct.id && !sameFlags(correct.id).includes(c.id));
  const rank = (list: Country[]) => list.sort((a, b) => flagLikeness(correct, b) - flagLikeness(correct, a));
  const out: Country[] = [];
  for (const c of [...shuffle(rank(all.filter((c) => !seen(c))).slice(0, near), rng), ...rank(all.filter(seen))]) {
    if (out.length === n) break;
    if (!out.some((x) => sameFlags(x.id).includes(c.id))) out.push(c);
  }
  for (const c of [correct, ...out]) used.add(`shown:${c.id}`);
  return out;
}

/** Vlag typen: always typed, also on the easy levels. */
const flagType: Gen = (ctx, pool) => {
  const q = flags({ ...ctx, cfg: { ...ctx.cfg, variant: 'flag-to-country', input: 'type' } }, pool);
  if (q?.kind !== 'type') return q;
  const also = sameFlags(q.answerCountry!);
  if (!also.length) return q;
  const { tx, atlas } = ctx;
  return { ...q, alsoRight: also, explain: `${q.explain} ${tx.t('q.explain.sameFlag', { country: tx.name(atlas.byId.get(also[0])) })}` };
};

/** Vlaggen koppelen: from medium on the flags in a row look alike. */
const flagMatch: Gen = (ctx, pool) => {
  const { tx, cfg } = ctx;
  const n = matchPairs(cfg.difficulty);
  const cs: Country[] = [];
  const fits = (c: Country) => !!c.cca2 && !cs.includes(c) && !cs.some((x) => sameFlags(x.id).includes(c.id));
  while (cs.length < n) {
    // next to the first flag come flags that look like it, except for beginners
    const free = cfg.difficulty !== 'beginner' && cs.length ? pool.filter((c) => fits(c) && !ctx.used.has(`flag:${c.id}`)) : [];
    const near = free.sort((a, b) => flagLikeness(cs[0], b) - flagLikeness(cs[0], a)).slice(0, cfg.difficulty === 'medium' ? 12 : 8);
    const c = chooseCountry(ctx, near.length ? near : pool, 'flag', fits);
    if (!c) break;
    cs.push(c);
  }
  // not enough flags left for a full row: the round ends
  if (cs.length < Math.min(n, pool.length) || cs.length < 2) return null;
  return {
    id: nid('flagmatch'), kind: 'match', skill: 'flag', items: cs.map((c) => itemKey('flag', c.id)), title: tx.t('q.flagMatch'),
    pairs: cs.map((c) => ({ id: c.id, left: tx.name(c), right: tx.name(c), flag: c.cca2 })),
  };
};

/** Kleur de vlag: one colour is left out of the flag. */
const flagColor: Gen = (ctx, pool) => {
  const { tx, cfg, rng } = ctx;
  const c = chooseCountry(ctx, pool, 'flag', (x) => flagFits('flag-color', x, cfg.difficulty));
  if (!c) return null;
  // the colour this quiz asked least, so the answer is not white or red all the time
  const fills = flagFills(c.id), least = Math.min(...fills.map((f) => countHad(ctx.used, `color:${f.name}`)));
  const right = pick(fills.filter((f) => countHad(ctx.used, `color:${f.name}`) === least), rng);
  markHad(ctx.used, `color:${right.name}`);
  const label = (name: string) => { const s = tx.t(`color.${name}` as never); return s[0].toUpperCase() + s.slice(1); };
  const wrong = sample(wrongFills(right), optionCount(cfg) - 1, rng);
  return {
    id: nid('flagcolor'), kind: 'choice', skill: 'flag', items: [itemKey('flag', c.id)], prompt: { type: 'flag-gap', code: c.cca2, fills: right.fills },
    title: tx.t('q.flagColor', { country: tx.name(c) }), answer: right.name, optionStyle: 'color',
    options: shuffle([{ id: right.name as string, label: label(right.name), color: right.hex }, ...wrong.map((n) => ({ id: n as string, label: label(n), color: FILL_SHADES[n] }))], rng),
  };
};

/** Vorm en vlag: the outline of a country, and which flag belongs to it. The name only comes with the answer. */
const flagMap: Gen = (ctx, pool) => {
  const { tx, cfg, rng } = ctx;
  const c = chooseCountry(ctx, pool, 'flag', (x) => flagFits('flag-map', x, cfg.difficulty));
  if (!c) return null;
  const ds = lookAlikes(ctx, c, optionCount(cfg) - 1);
  return {
    id: nid('flagmap'), kind: 'choice', skill: 'flag', items: [itemKey('flag', c.id)], prompt: { type: 'silhouette', id: c.id, rotate: 0 }, title: tx.t('q.flagMap'),
    options: shuffle([c, ...ds], rng).map((x) => countryOption(tx, x)), answer: c.id, optionStyle: 'flag',
    hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }),
    explain: tx.t('q.explain.location', { country: tx.name(c), continent: tx.continent(c.continent), region: c.subregion ?? '' }),
  };
};

const silhouettes: Gen = (ctx, pool) => {
  const { tx, cfg, rng } = ctx;
  const c = chooseCountry(ctx, pool, 'shape', (x) => (x.area ?? 0) > 300 || cfg.difficulty === 'expert');
  if (!c) return null;
  // only the "rotated" variant turns the shape, so every question matches the chosen category
  const rotated = cfg.variant === 'rotated';
  return choiceOrType(ctx, {
    id: nid('shape'), skill: 'shape', items: [itemKey('shape', c.id)], prompt: { type: 'silhouette', id: c.id, rotate: rotated ? Math.round(45 + rng() * 270) : 0 },
    title: rotated ? tx.t('q.shapeRotated') : tx.t('q.shape'), hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }),
    explain: tx.t('q.explain.location', { country: tx.name(c), continent: tx.continent(c.continent), region: c.subregion ?? '' }),
  }, c);
};

const neighbors: Gen = (ctx, pool) => {
  const { tx, cfg } = ctx;
  const max = cfg.difficulty === 'beginner' ? 4 : cfg.difficulty === 'medium' ? 6 : 99;
  const c = chooseCountry(ctx, pool, 'nb', (x) => x.borders.length >= 2 && x.borders.length <= max);
  if (!c) return null;
  const q: NeighborsQ = {
    id: nid('nb'), kind: 'neighbors', skill: 'nb', items: [itemKey('nb', c.id)], country: c.id, answer: c.borders.slice(),
    title: tx.t('q.neighbors', { country: tx.name(c) }), focus: [c.id, ...c.borders],
    explain: tx.t('q.explain.neighbors', { country: tx.name(c), list: c.borders.map((b) => tx.name(ctx.atlas.byId.get(b))).join(', ') }),
  };
  return q;
};

/**
 * Features to ask about: on beginner level only famous ones, on medium also other big ones, and from advanced on
 * everything up to `maxRank`. Never features with an abbreviated or technical name.
 */
function featureTargets(ctx: GenContext, pool: Country[], kinds: PhysFeature['kind'][], maxRank: number): PhysFeature[] {
  const ids = new Set(pool.map((c) => c.id));
  const world = ctx.cfg.region === 'world';
  const all = ctx.atlas.features.filter((f) => kinds.includes(f.kind) && (world || f.countries.some((c) => ids.has(c))) && goodFeatureName(f));
  const famous = all.filter((f) => FAMOUS_FEATURES.has(f.id));
  const d = ctx.cfg.difficulty;
  if (d === 'beginner' && famous.length >= 4) return famous;
  if (d === 'beginner' || d === 'medium') {
    const known = all.filter((f) => FAMOUS_FEATURES.has(f.id) || (f.rank ?? 9) <= Math.min(maxRank, 3));
    if (known.length >= 4) return known;
  }
  return all.filter((f) => FAMOUS_FEATURES.has(f.id) || (f.rank ?? 9) <= maxRank);
}
/** Countries of a feature that lie close to its label point: the nearest one and any within 200 km of it. */
const nearCache = new WeakMap<AtlasData, Map<string, Country[]>>();
function nearFeature(atlas: AtlasData, cs: Country[], f: PhysFeature): Country[] {
  let cache = nearCache.get(atlas);
  if (!cache) { cache = new Map(); nearCache.set(atlas, cache); }
  let near = cache.get(f.id);
  if (!near) { near = nearestCountries(atlas, cs, [f.lng, f.lat]); cache.set(f.id, near); }
  return near;
}
function nearestCountries(atlas: AtlasData, cs: Country[], at: [number, number]): Country[] {
  const ds = cs.map((c) => { const g = atlas.shapeById.get(c.id)?.geometry; return { c, d: g ? distanceToGeometry(at, g) : Infinity }; });
  const min = Math.min(...ds.map((x) => x.d));
  return ds.filter((x) => x.d <= Math.min(min + 200, 700)).map((x) => x.c);
}
/** "het meer Titicaca", "de Noordzee" … */
export const featureName = (tx: T, f: PhysFeature) => featurePhrase(tx.lang, f, tx.fname(f), tx.kind(featureKindLabel(f)));

const pinpoint: Gen = (ctx, pool) => {
  const { tx, cfg, rng, atlas } = ctx;
  const variant = cfg.variant === 'mixed' || cfg.variant === 'default' ? pick(['cities', 'cities', 'capitals', 'peaks', 'lakes', 'rivers', 'islands'], rng) : cfg.variant;
  const hard = cfg.difficulty === 'advanced' || cfg.difficulty === 'expert';
  if (variant === 'cities' || variant === 'capitals') {
    const minPop = variant === 'capitals' ? 0 : hard ? 300000 : cfg.difficulty === 'beginner' ? 2000000 : 1000000;
    // easier levels: only the biggest cities of a country (Karachi and Lahore, not Faisalabad)
    const topN = hard ? 99 : cfg.difficulty === 'beginner' ? 2 : 4;
    // capitals come from the official capital list (every country has one); cities from Natural Earth populated places
    const cities = variant === 'capitals'
      ? pool.flatMap((c) => c.capitals.map((cap) => ({ c, x: { name: tx.capital(cap), lat: cap.lat, lng: cap.lng, pop: c.cities.find((ci) => ci.cap)?.pop ?? 0 } })))
      : pool.flatMap((c) => c.cities.slice().sort((p, q) => q.pop - p.pop).slice(0, topN).filter((x) => x.pop >= minPop).map((x) => ({ c, x })));
    const placeKey = (x: { lat: number; lng: number }) => `pin:${Math.round(x.lat * 4)}:${Math.round(x.lng * 4)}`;
    const cands = cities.filter(({ x }) => !ctx.used.has(placeKey(x)));
    if (!cands.length) return null;
    const { c, x } = pick(cands, rng);
    ctx.used.add(placeKey(x));
    const placeName = 'nl' in x && x.nl && tx.lang === 'nl' ? String(x.nl) : x.name;
    const q: MapPointQ = {
      id: nid('pin'), kind: 'map-point', skill: 'pin', items: [`pin:city:${c.id}:${x.name}`],
      title: tx.t('q.pinCity', { place: placeName, country: tx.name(c) }), target: { lng: x.lng, lat: x.lat, name: `${placeName} (${tx.name(c)})` },
      tolerance: 50, pointScore: true, hint: tx.t('q.hint.inCountry', { country: tx.name(c) }),
      explain: variant === 'capitals' ? tx.t('q.explain.capital', { capital: placeName, country: tx.name(c) }) : tx.t('q.explain.city', { place: placeName, country: tx.name(c), pop: tx.compact(x.pop) }),
    };
    return q;
  }
  const kinds: Record<string, PhysFeature['kind'][]> = { peaks: ['peak'], lakes: ['lake'], rivers: ['river'], islands: ['island', 'islands'] };
  const maxRank = hard ? 7 : 4;
  let feats = featureTargets(ctx, pool, kinds[variant] ?? ['peak'], variant === 'peaks' ? 9 : maxRank);
  if (variant === 'peaks') feats = feats.filter((f) => FAMOUS_FEATURES.has(f.id) || (f.elevation ?? 0) > (hard ? 2500 : 4000));
  if (variant === 'lakes') feats = feats.filter((f) => FAMOUS_FEATURES.has(f.id) || (f.areaKm2 ?? 0) > (hard ? 800 : 4000));
  feats = feats.filter((f) => !ctx.used.has(`pin:${f.id}`) && (f.point || variant === 'peaks' || ctx.physGeoms?.has(f.id)));
  if (!feats.length) return null;
  const f = pick(feats, rng);
  ctx.used.add(`pin:${f.id}`);
  const cs = f.countries.map((id) => tx.name(atlas.byId.get(id))).filter(Boolean).join(', ');
  const q: MapPointQ = {
    id: nid('pin'), kind: 'map-point', skill: 'pin', items: [`pin:${f.id}`],
    title: tx.t('q.pinFeature', { thing: featureName(tx, f) }),
    target: { lng: f.lng, lat: f.lat, featureId: f.point || f.kind === 'peak' ? undefined : f.id, name: tx.fname(f) },
    tolerance: f.kind === 'river' ? 60 : 40, pointScore: true, hint: cs ? tx.t('q.hint.inCountry', { country: cs }) : undefined,
    explain: tx.t('q.explain.feature', { name: tx.fname(f), kind: tx.kind(featureKindLabel(f)), countries: cs || '—' }) + (f.elevation ? ` (${tx.num(f.elevation)} m)` : ''),
  };
  return q;
};

export const METRICS = {
  population: { get: (c: Country) => c.population?.value ?? null, unit: '' },
  area: { get: (c: Country) => c.area, unit: 'km²' },
  density: { get: (c: Country) => c.density, unit: '/km²' },
  elevation: { get: (c: Country) => c.highest?.elevation ?? null, unit: 'm' },
  borders: { get: (c: Country) => c.borders.length, unit: '' },
  latitude: { get: (c: Country) => c.latlng[0], unit: '°' },
} as const;
export type MetricId = keyof typeof METRICS;

const higherLower: Gen = (ctx, pool) => {
  const { tx, cfg, rng } = ctx;
  const metric = (cfg.variant === 'mixed' || cfg.variant === 'default' ? pick(['population', 'area', 'density', 'elevation', 'borders'], rng) : cfg.variant) as MetricId;
  const m = METRICS[metric];
  const valid = pool.filter((c) => m.get(c) != null);
  for (let tries = 0; tries < 30; tries++) {
    const [a, b] = ctx.fixed ? valid : sample(valid, 2, rng);
    if (!a || !b) return null;
    const va = m.get(a)!, vb = m.get(b)!;
    if (va === vb) continue;
    if (!ctx.fixed) {
      const ratio = Math.max(va, vb) / Math.max(1e-9, Math.min(va, vb));
      const minRatio = { beginner: 2, medium: 1.4, advanced: 1.15, expert: 1.03, adaptive: 1.3 }[cfg.difficulty];
      if (metric !== 'borders' && ratio < minRatio) continue;
      const key = [a.id, b.id].sort().join('-') + metric;
      if (ctx.used.has(key)) continue;
      ctx.used.add(key);
    }
    const winner = va > vb ? a : b;
    const q: ChoiceQ = {
      id: nid('hl'), kind: 'choice', skill: 'fact', items: [itemKey('fact', a.id), itemKey('fact', b.id)], prompt: { type: 'text' },
      title: tx.t(`q.hl.${metric}` as never), options: [countryOption(tx, a), countryOption(tx, b)], answer: winner.id, optionStyle: 'country',
      compare: { metric, values: { [a.id]: va, [b.id]: vb }, unit: m.unit },
      explain: tx.t('q.explain.compare', { a: tx.name(a), va: fmtMetric(tx, metric, va), b: tx.name(b), vb: fmtMetric(tx, metric, vb) }),
    };
    return q;
  }
  return null;
};

export function fmtMetric(tx: T, metric: string, v: number): string {
  switch (metric) {
    case 'population': return tx.people(v);
    case 'area': return tx.km2(v);
    case 'density': return tx.density(v);
    case 'elevation': return `${tx.num(v)} m`;
    case 'latitude': return `${tx.num1(Math.abs(v))}° ${v >= 0 ? tx.t('dir.N') : tx.t('dir.S')}`;
    default: return tx.num(v);
  }
}

const landscape: Gen = (ctx, pool) => {
  const { tx, rng, atlas } = ctx;
  const ids = new Set(pool.map((c) => c.id));
  // the original levels take photos from the whole world, newer ones keep to their best-known countries
  const wide = ctx.cfg.region === 'world' && !(ctx.cfg.level && !isClassicLevel(ctx.cfg.level));
  const lms = newCountries(ctx, atlas.playable.flatMap((c) => c.landmarks.map((l) => ({ c, l }))).filter(({ c, l }) => (wide || ids.has(c.id)) && !ctx.used.has(`lm:${l.wiki}`) && hasPhoto(l.wiki) && (!ctx.fixed || l.wiki === ctx.fixed.variant)), ({ c }) => c.id);
  if (!lms.length) return null;
  const { c, l } = pick(lms, rng);
  ctx.used.add(`lm:${l.wiki}`);
  // a waterfall or mountain on the border belongs to both countries
  const ds = distractors(ctx, c, optionCount(ctx.cfg) - 1, undefined, undefined, (x) => { const g = atlas.shapeById.get(x.id)?.geometry; return c.borders.includes(x.id) && !!g && distanceToGeometry([l.lng, l.lat], g) < 25; });
  const q: ChoiceQ = {
    id: nid('land'), kind: 'choice', skill: 'phys', items: [`phys:lm:${l.wiki}`, itemKey('fact', c.id)], prompt: { type: 'image', wiki: l.wiki },
    title: tx.t('q.landscape'), options: shuffle([c, ...ds], rng).map((x) => countryOption(tx, x)), answer: c.id, optionStyle: 'country',
    explain: tx.t('q.explain.landscape', { name: tx.lang === 'nl' ? l.nl : l.en, country: tx.name(c) }), hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }),
  };
  return q;
};

const PHYS_KINDS: Record<string, PhysFeature['kind'][]> = {
  rivers: ['river'], seas: ['sea', 'gulf', 'bay', 'ocean'], mountains: ['range', 'peak'], deserts: ['desert'], islands: ['island', 'islands'], lakes: ['lake'], straits: ['strait'],
};
const physical: Gen = (ctx, pool) => {
  const { tx, cfg, rng, atlas } = ctx;
  const topic = cfg.variant === 'mixed' || cfg.variant === 'default' ? pick(['rivers', 'seas', 'mountains', 'deserts', 'islands', 'lakes', 'climate', 'straits', 'highest'], rng) : cfg.variant;
  const hard = cfg.difficulty === 'advanced' || cfg.difficulty === 'expert';
  if (topic === 'climate') {
    const c = chooseCountry(ctx, pool, 'fact-climate', (x) => x.climate.length > 0);
    if (!c) return null;
    const g = mainClimateGroup(c)!;
    const groups = ctx.fixed ? ctx.fixed.options.filter((x) => x !== g) : shuffle(['A', 'B', 'C', 'D', 'E'].filter((x) => x !== g), rng).slice(0, Math.min(3, optionCount(cfg) - 1));
    const q: ChoiceQ = {
      id: nid('clim'), kind: 'choice', skill: 'fact', items: [itemKey('fact', c.id)], prompt: { type: 'map', countryId: c.id },
      title: tx.t('q.climate', { country: tx.name(c) }), answer: g, optionStyle: 'text',
      options: shuffle([g, ...groups], rng).map((x) => ({ id: x, label: tx.t(`koppenGroup.${x}` as never) })),
      explain: tx.t('q.explain.climate', { country: tx.name(c), list: c.climate.slice(0, 3).map((k) => `${tx.koppen(k.k)} (${tx.pct(k.p)})`).join(', ') }),
    };
    return q;
  }
  if (topic === 'highest') {
    const c = chooseCountry(ctx, pool, 'fact-high', (x) => !!x.highest);
    if (!c) return null;
    const ds = distractors(ctx, c, optionCount(cfg) - 1, (x) => !!x.highest, (x) => x.highest!.name);
    const q: ChoiceQ = {
      id: nid('high'), kind: 'choice', skill: 'fact', items: [itemKey('fact', c.id)], prompt: { type: 'flag', code: c.cca2 },
      title: tx.t('q.highest', { country: tx.name(c) }), answer: c.id, optionStyle: 'text',
      options: shuffle([c, ...ds], rng).map((x) => ({ id: x.id, label: x.highest!.name })),
      explain: tx.t('q.explain.highest', { country: tx.name(c), name: c.highest!.name, m: tx.num(c.highest!.elevation) }),
    };
    return q;
  }
  const ids = new Set(pool.map((c) => c.id));
  const planned = ctx.fixed && atlas.featureById.get(ctx.fixed.ids[0]);
  const feats = planned ? [planned] : featureTargets(ctx, pool, PHYS_KINDS[topic] ?? ['river'], hard ? 6 : topic === 'rivers' ? 3 : 4)
    .filter((f) => f.countries.length > 0 && !ctx.used.has(`phys:${f.id}`) && (FAMOUS_FEATURES.has(f.id) || f.kind !== 'peak' || (f.elevation ?? 0) > 3500)
      && (FAMOUS_FEATURES.has(f.id) || f.kind !== 'lake' || (f.areaKm2 ?? 0) > (hard ? 300 : 1000)));
  if (!feats.length) return null;
  const f = pick(feats, rng);
  ctx.used.add(`phys:${f.id}`);
  const fn = tx.fname(f);
  const cs = f.countries.map((id) => atlas.byId.get(id)).filter((c): c is Country => !!c && c.sovereign);
  const explain = tx.t('q.explain.feature', { name: fn, kind: tx.kind(featureKindLabel(f)), countries: cs.map((c) => tx.name(c)).join(', ') || '—' });
  const clickable = !f.point && f.kind !== 'peak' && ctx.physGeoms?.has(f.id);
  // Half the time (when possible) answer on the map
  if (ctx.fixed ? topic === 'click' : clickable && rng() < 0.5) {
    const q: MapPointQ = {
      id: nid('physclick'), kind: 'map-point', skill: 'phys', items: [`phys:${f.id}`], title: tx.t('q.physClick', { thing: featureName(tx, f) }),
      target: { lng: f.lng, lat: f.lat, featureId: f.id, name: fn }, tolerance: f.kind === 'river' ? 120 : f.kind === 'strait' ? 150 : 80, pointScore: false, explain,
      hint: cs[0] ? tx.t('q.hint.near', { country: tx.name(cs[0]) }) : undefined,
    };
    return q;
  }
  // Natural Earth links some features to countries that are merely nearby (Belgium for the Channel): only accept
  // countries that really lie at the feature (rivers are checked along their whole course in the data already)
  const sure = f.kind === 'river' ? cs : nearFeature(atlas, cs, f);
  if (!sure.length) return null;
  const local = sure.filter((c) => ids.has(c.id) || cfg.region === 'world');
  const correct = ctx.fixed ? atlas.byId.get(ctx.fixed.ids[1])! : pick(local.length ? local : sure, rng);
  const ds = distractors(ctx, correct, optionCount(cfg) - 1, (x) => !f.countries.includes(x.id));
  const titleKey = f.kind === 'river' ? 'q.physRiver' : ['sea', 'gulf', 'bay', 'ocean', 'strait'].includes(f.kind) ? 'q.physSea' : 'q.physIn';
  const q: ChoiceQ = {
    id: nid('phys'), kind: 'choice', skill: 'phys', items: [`phys:${f.id}`], prompt: { type: 'feature', featureId: f.id, lng: f.lng, lat: f.lat },
    title: tx.t(titleKey as never, { name: fn, thing: featureName(tx, f) }), options: shuffle([correct, ...ds], rng).map((c) => countryOption(tx, c)), answer: correct.id,
    optionStyle: 'country', explain,
  };
  return q;
};

const border: Gen = (ctx, pool) => {
  const { atlas, tx, cfg, rng } = ctx;
  const bf = (id: string) => atlas.byId.get(id)?.borders ?? [];
  const [minLen, maxLen] = { beginner: [3, 4], medium: [3, 5], advanced: [4, 6], expert: [5, 8], adaptive: [3, 6] }[cfg.difficulty];
  const cands = pool.filter((c) => c.borders.length > 0);
  for (let i = 0; i < 80; i++) {
    const [a, b] = ctx.fixed ? ctx.fixed.ids.map((id) => atlas.byId.get(id)!) : [pick(cands, rng), pick(cands, rng)];
    if (!a || !b || a.id === b.id || ctx.used.has(`border:${a.id}-${b.id}`)) continue;
    const path = shortestBorderPath(a.id, b.id, bf);
    if (!path || path.length < minLen || path.length > maxLen) continue;
    ctx.used.add(`border:${a.id}-${b.id}`);
    const q: BorderQ = {
      id: nid('border'), kind: 'border', skill: 'nb', items: [itemKey('nb', a.id), itemKey('nb', b.id)], from: a.id, to: b.id, shortest: path,
      title: tx.t('q.border', { from: tx.name(a), to: tx.name(b) }), focus: path,
      explain: tx.t('q.explain.border', { n: path.length - 2, route: path.map((id) => tx.name(atlas.byId.get(id))).join(' → ') }),
    };
    return q;
  }
  return null;
};

function bucket(tx: T, v: number, steps: number[], unit: (n: number) => string): string {
  for (let i = 0; i < steps.length; i++) if (v < steps[i]) return i === 0 ? tx.t('clue.lessThan', { v: unit(steps[0]) }) : tx.t('clue.between', { a: unit(steps[i - 1]), b: unit(steps[i]) });
  return tx.t('clue.moreThan', { v: unit(steps[steps.length - 1]) });
}

export function mysteryClues(tx: T, atlas: AtlasData, c: Country): { label: string; value: string }[] {
  const clues: { label: string; value: string }[] = [];
  clues.push({ label: tx.t('clue.continent'), value: tx.continent(c.continent) });
  clues.push({ label: tx.t('clue.neighbors'), value: c.borders.length ? tx.t('clue.neighborsN', { n: c.borders.length }) : c.landlocked ? '0' : tx.t('clue.island') });
  const g = mainClimateGroup(c);
  if (g) clues.push({ label: tx.t('clue.climate'), value: tx.t(`koppenGroup.${g}` as never) });
  if (c.area) clues.push({ label: tx.t('clue.area'), value: bucket(tx, c.area, [1000, 30000, 100000, 300000, 700000, 1500000, 4000000], (n) => tx.km2(n)) });
  if (c.population) clues.push({ label: tx.t('clue.population'), value: bucket(tx, c.population.value, [1e5, 1e6, 5e6, 15e6, 40e6, 100e6, 300e6], (n) => tx.compact(n)) });
  if (c.flagColors.length) clues.push({ label: tx.t('clue.flag'), value: c.flagColors.map((k) => tx.t(`color.${k}` as never)).join(', ') });
  const river = c.rivers.map((r) => atlas.featureById.get(r)).find((f) => f && (f.rank ?? 9) <= 6);
  const sea = c.seas.map((r) => atlas.featureById.get(r)).find((f) => f && f.kind !== 'ocean') ?? atlas.featureById.get(c.seas[0]);
  if (river) clues.push({ label: tx.t('clue.river'), value: tx.fname(river) });
  else if (sea) clues.push({ label: tx.t('clue.sea'), value: tx.fname(sea) });
  else clues.push({ label: tx.t('clue.landlocked'), value: c.landlocked ? tx.t('common.yes') : tx.t('common.no') });
  if (c.highest) clues.push({ label: tx.t('clue.highest'), value: `${c.highest.name} (${tx.num(c.highest.elevation)} m)` });
  clues.push({ label: tx.t('clue.letter'), value: tx.name(c)[0] });
  if (c.capitals[0]) clues.push({ label: tx.t('clue.capital'), value: tx.capital(c.capitals[0]) });
  return clues;
}

const mystery: Gen = (ctx, pool) => {
  const c = chooseCountry(ctx, pool, 'mystery');
  if (!c) return null;
  const q: MysteryQ = {
    id: nid('myst'), kind: 'mystery', skill: 'fact', items: [itemKey('fact', c.id), itemKey('loc', c.id)], country: c.id, clues: mysteryClues(ctx.tx, ctx.atlas, c),
    title: ctx.tx.t('q.mystery'), explain: ctx.tx.t('q.explain.mystery', { country: ctx.tx.name(c) }),
  };
  return q;
};

const ranking: Gen = (ctx, pool) => {
  const { tx, cfg, rng } = ctx;
  const metric = (cfg.variant === 'mixed' || cfg.variant === 'default' ? pick(['area', 'population', 'density', 'latitude', 'elevation'], rng) : cfg.variant) as MetricId;
  const m = METRICS[metric];
  const n = { beginner: 4, medium: 5, advanced: 5, expert: 6, adaptive: 5 }[cfg.difficulty];
  const valid = pool.filter((c) => m.get(c) != null);
  for (let i = 0; i < 20; i++) {
    const cs = sample(valid, n, rng);
    if (cs.length < n) return null;
    const vals = cs.map((c) => m.get(c)!);
    if (new Set(vals).size < n) continue;
    const asc = false;
    const correct = cs.slice().sort((a, b) => m.get(b)! - m.get(a)!).map((c) => c.id);
    const q: OrderQ = {
      id: nid('rank'), kind: 'order', skill: 'fact', items: cs.map((c) => itemKey('fact', c.id)), ids: shuffle(cs.map((c) => c.id), rng), correct, metric,
      values: Object.fromEntries(cs.map((c) => [c.id, m.get(c)!])), unit: m.unit, asc, title: tx.t(`q.rank.${metric}` as never),
    };
    return q;
  }
  return null;
};

// ------------------------------------------------------------------------------------- trivia ("Weetjes")
/** Year options around the right answer: close enough to make you think, never two the same. */
function yearOptions(year: number, n: number, rng: RNG, spread: number, max = new Date().getFullYear()): number[] {
  const out = new Set<number>([year]);
  for (let guard = 0; out.size < n && guard < 200; guard++) {
    const y = year + Math.round((rng() * 2 - 1) * spread);
    if (y !== year && y <= max && Math.abs(y - year) >= 2) out.add(y);
  }
  return [...out];
}
/** Languages most people know, as wrong answers on the easier levels. */
const WORLD_LANGUAGES = ['eng', 'fra', 'spa', 'por', 'deu', 'ita', 'nld', 'rus', 'ara', 'zho', 'jpn', 'kor', 'hin', 'tur', 'swe', 'pol', 'ell', 'fas', 'swa', 'tha', 'vie', 'ind', 'ukr', 'heb'];
const SIGN_LANG = /sign/i;
const currencyName = (tx: T, code: string, fallback: string) => {
  try { return new Intl.DisplayNames([tx.locale], { type: 'currency' }).of(code) || fallback; } catch { return fallback; }
};
type TriviaTopic = 'independence' | 'eu' | 'euro' | 'currency' | 'language' | 'tld' | 'largest-city' | 'landlocked';
const TRIVIA_TOPICS: TriviaTopic[] = ['independence', 'eu', 'euro', 'currency', 'language', 'tld', 'largest-city', 'landlocked'];
const trivia: Gen = (ctx, pool) => {
  const { tx, cfg, rng, atlas } = ctx;
  const n = optionCount(cfg);
  // In the mixed quiz, only pick topics that still have unasked countries, so no question repeats
  const fresh: Record<TriviaTopic, [string, (x: Country) => boolean]> = {
    independence: ['triv-ind', (x) => !!INDEPENDENCE[x.id]], eu: ['triv-eu', (x) => !!EU_JOIN[x.id]], euro: ['triv-euro', (x) => !!EURO_CASH[x.id]],
    currency: ['triv-cur', (x) => x.currencies.length === 1], language: ['triv-lang', (x) => x.languages.length >= 1 && x.languages.length <= 3],
    tld: ['triv-tld', (x) => x.tld.length > 0 && x.tld[0].length === 3], 'largest-city': ['triv-city', (x) => !!LARGEST_CITY[x.id]], landlocked: ['triv-land', (x) => x.landlocked],
  };
  const open = TRIVIA_TOPICS.filter((tp) => !(tp === 'landlocked' && ctx.used.has('triv-landq')) && pool.some((x) => fresh[tp][1](x) && !ctx.used.has(`${fresh[tp][0]}:${x.id}`)));
  const chosen = (TRIVIA_TOPICS as string[]).includes(cfg.variant) ? (cfg.variant as TriviaTopic) : null;
  // every fact asked once: when they run out, the quiz simply ends (unless it is endless, like survival)
  const endless = cfg.gameMode === 'survival' || cfg.gameMode === 'marathon' || cfg.gameMode === 'time-attack';
  if (!endless && (chosen ? !open.includes(chosen) : !open.length)) return null;
  const topic = chosen ?? pick(open.length ? open : TRIVIA_TOPICS, rng);
  const base = (id: string, c: Country) => ({ id: nid(`triv-${id}`), kind: 'choice' as const, skill: 'fact' as const, items: [itemKey('fact', c.id)] });
  const years = (c: Country, key: string, year: number, title: string, explain: string, spread: number): ChoiceQ => ({
    ...base(key, c), prompt: { type: 'flag', code: c.cca2 }, title, answer: String(year), optionStyle: 'text',
    options: yearOptions(year, n, rng, spread).sort((a, b) => a - b).map((y) => ({ id: String(y), label: String(y) })), explain,
  });
  switch (topic) {
    case 'independence': {
      const c = chooseCountry(ctx, pool, 'triv-ind', (x) => !!INDEPENDENCE[x.id]);
      if (!c) return null;
      const f = INDEPENDENCE[c.id];
      const from = f.from ? atlas.byId.get(f.from) : null;
      return years(c, 'ind', f.year, tx.t('q.trivia.independence', { country: tx.name(c) }),
        from ? tx.t('q.explain.independenceFrom', { country: tx.name(c), year: f.year, from: tx.name(from) }) : tx.t('q.explain.independence', { country: tx.name(c), year: f.year }), 30);
    }
    case 'eu': {
      const c = chooseCountry(ctx, pool, 'triv-eu', (x) => !!EU_JOIN[x.id]);
      if (!c) return null;
      return years(c, 'eu', EU_JOIN[c.id], tx.t('q.trivia.eu', { country: tx.name(c) }), tx.t('q.explain.eu', { country: tx.name(c), year: EU_JOIN[c.id] }), 15);
    }
    case 'euro': {
      const c = chooseCountry(ctx, pool, 'triv-euro', (x) => !!EURO_CASH[x.id]);
      if (!c) return null;
      return years(c, 'euro', EURO_CASH[c.id], tx.t('q.trivia.euro', { country: tx.name(c) }), tx.t('q.explain.euro', { country: tx.name(c), year: EURO_CASH[c.id] }), 10);
    }
    case 'currency': {
      const c = chooseCountry(ctx, pool, 'triv-cur', (x) => x.currencies.length === 1);
      if (!c) return null;
      const label = (x: Country) => currencyName(tx, x.currencies[0].code, x.currencies[0].name);
      const ds = distractors(ctx, c, n - 1, (x) => x.currencies.length >= 1 && x.currencies[0].code !== c.currencies[0].code, label);
      if (ds.length < n - 1) return null;
      return {
        ...base('cur', c), prompt: { type: 'flag', code: c.cca2 }, title: tx.t('q.trivia.currency', { country: tx.name(c) }), answer: c.id, optionStyle: 'text',
        options: shuffle([c, ...ds], rng).map((x) => ({ id: x.id, label: label(x) })), explain: tx.t('q.explain.currency', { country: tx.name(c), currency: label(c) }),
      };
    }
    case 'language': {
      const c = chooseCountry(ctx, pool, 'triv-lang', (x) => x.languages.length >= 1 && x.languages.length <= 3);
      if (!c) return null;
      const own = new Set(c.languages.map((l) => l.code));
      // ask for the country's own language (Uzbek for Uzbekistan), not a shared one like Russian or English
      const spread = (code: string) => atlas.playable.filter((x) => x.languages.some((l) => l.code === code)).length;
      const right = c.languages.slice().sort((a, b) => spread(a.code) - spread(b.code))[0];
      const rightLabel = tx.language(right.code, right.en);
      // wrong answers: well-known languages on easy levels, languages of the same part of the world on hard ones
      const hardLang = cfg.difficulty === 'advanced' || cfg.difficulty === 'expert';
      const others = new Map<string, string>();
      const from = hardLang ? shuffle(atlas.playable.filter((x) => x.continent === c.continent && x.id !== c.id), rng) : [];
      for (const x of from) for (const l of x.languages) if (!own.has(l.code) && !others.has(l.code) && !SIGN_LANG.test(l.en)) others.set(l.code, tx.language(l.code, l.en));
      for (const code of shuffle(WORLD_LANGUAGES, rng)) {
        if (others.size >= n + 4) break;
        const label = tx.language(code, code);
        if (!own.has(code) && !others.has(code) && label !== code) others.set(code, label);
      }
      const wrong = [...others.entries()].filter(([, v]) => v !== rightLabel).slice(0, n - 1);
      if (wrong.length < n - 1) return null;
      return {
        ...base('lang', c), prompt: { type: 'flag', code: c.cca2 }, title: tx.t('q.trivia.language', { country: tx.name(c) }), answer: right.code, optionStyle: 'text',
        options: shuffle([{ id: right.code, label: rightLabel }, ...wrong.map(([id, label]) => ({ id, label }))], rng),
        explain: tx.t('q.explain.language', { country: tx.name(c), list: c.languages.map((l) => tx.language(l.code, l.en)).join(', ') }),
      };
    }
    case 'tld': {
      const c = chooseCountry(ctx, pool, 'triv-tld', (x) => x.tld.length > 0 && x.tld[0].length === 3);
      if (!c) return null;
      const ds = distractors(ctx, c, n - 1);
      return {
        ...base('tld', c), prompt: { type: 'text' }, title: tx.t('q.trivia.tld', { tld: c.tld[0] }), answer: c.id, optionStyle: 'country',
        options: shuffle([c, ...ds], rng).map((x) => ({ id: x.id, label: tx.name(x), flag: x.cca2 })),
        explain: tx.t('q.explain.tld', { country: tx.name(c), tld: c.tld[0] }),
      };
    }
    case 'largest-city': {
      const c = chooseCountry(ctx, pool, 'triv-city', (x) => !!LARGEST_CITY[x.id]);
      if (!c) return null;
      const big = LARGEST_CITY[c.id];
      const bigCity = c.cities.find((ci) => ci.name === big.en || ci.nl === big.nl);
      const right = (tx.lang === 'nl' && big.nl) || (bigCity ? tx.city(bigCity) : big.en);
      const cap = c.capitals[0] ? tx.capital(c.capitals[0]) : '';
      const names = new Set([right.toLowerCase()]);
      // places already among the options: another spelling of the same city (Istanbul/Istanboel, Delhi/New Delhi) is skipped
      const taken: [number, number][] = [];
      if (bigCity) taken.push([bigCity.lng, bigCity.lat]);
      if (c.capitals[0]) taken.push([c.capitals[0].lng, c.capitals[0].lat]);
      const opts = [{ id: 'right', label: right }];
      const add = (label: string, at?: [number, number]) => {
        if (!label || names.has(label.toLowerCase()) || label.toLowerCase().startsWith(right.toLowerCase())) return;
        if (at && taken.some((p) => distanceKm(p, at) < 40)) return;
        names.add(label.toLowerCase());
        if (at) taken.push(at);
        opts.push({ id: `o${opts.length}`, label });
      };
      add(cap);
      for (const ci of c.cities) { if (opts.length >= n) break; add(tx.city(ci), [ci.lng, ci.lat]); }
      if (opts.length < 4) return null;
      // too few known cities for six answers: then four, never five
      const shown = opts.length >= n ? n : 4;
      return {
        ...base('city', c), prompt: { type: 'flag', code: c.cca2 }, title: tx.t('q.trivia.largestCity', { country: tx.name(c) }), answer: 'right', optionStyle: 'text',
        options: shuffle(opts.slice(0, shown), rng), explain: tx.t('q.explain.largestCity', { country: tx.name(c), city: right, capital: cap }),
      };
    }
    case 'landlocked': {
      const c = chooseCountry(ctx, pool, 'triv-land', (x) => x.landlocked);
      if (!c) return null;
      ctx.used.add('triv-landq'); // same question text every time: ask it once per quiz
      const coastal = shuffle(atlas.playable.filter((x) => !x.landlocked && x.continent === c.continent), rng).slice(0, n - 1);
      if (coastal.length < n - 1) return null;
      return {
        ...base('land', c), prompt: { type: 'text' }, title: tx.t('q.trivia.landlocked'), answer: c.id, optionStyle: 'country',
        options: shuffle([c, ...coastal], rng).map((x) => ({ id: x.id, label: tx.name(x), flag: x.cca2 })),
        explain: tx.t('q.explain.landlocked', { country: tx.name(c) }),
      };
    }
  }
  return null;
};

const MASTER_MIX: QuizModeId[] = ['find-country', 'name-country', 'capitals', 'flags', 'silhouettes', 'higher-lower', 'physical', 'pinpoint', 'landscape', 'ranking', 'mystery', 'neighbors', 'trivia', 'culture'];
/** Quick questions you answer with one tap: the mix for the "Tegen de klok" quiz. */
const BLITZ_MIX: QuizModeId[] = ['flags', 'capitals', 'name-country', 'silhouettes', 'higher-lower', 'trivia'];

// ------------------------------------------------------------------------------------- culture & skylines
interface Entry { id: string; c: string; fame: number }
/** On a second draw: the entries about countries this quiz did not have yet, or all of them when there are none. */
export function newCountries<E>(ctx: GenContext, list: E[], country: (e: E) => string): E[] {
  const fresh = ctx.again ? list.filter((e) => !countHad(ctx.used, country(e))) : [];
  return fresh.length ? fresh : list;
}
/**
 * A clue about a country in the quiz's pool (or, when that runs dry, in the same continents): easy ones first on
 * low difficulty, never the same clue twice and preferably a country that was not asked yet.
 */
function pickEntry<E extends Entry>(ctx: GenContext, pool: Country[], list: readonly E[], prefix: string): E | null {
  const { atlas, cfg, rng } = ctx;
  const maxFame = cfg.difficulty === 'beginner' ? 1 : cfg.difficulty === 'medium' ? 2 : 3;
  const ids = new Set(pool.map((c) => c.id));
  const conts = new Set(pool.map((c) => c.continent));
  const all = list.filter((e) => atlas.byId.has(e.c) && !ctx.used.has(`${prefix}:${e.id}`));
  // rather a clue that is one step less well-known than the same country again
  const near = all.filter((e) => conts.has(atlas.byId.get(e.c)!.continent) && e.fame <= maxFame + 1);
  const other = newCountries(ctx, near, (e) => e.c);
  const known = other.length < near.length ? other : all;
  const inConts = (e: E) => conts.has(atlas.byId.get(e.c)!.continent);
  const tiers = [
    known.filter((e) => ids.has(e.c) && e.fame <= maxFame),
    known.filter((e) => ids.has(e.c)),
    known.filter((e) => inConts(e) && e.fame <= maxFame),
    known.filter(inConts),
  ];
  for (const tier of tiers) {
    const fresh = tier.filter((e) => !ctx.used.has(`${prefix}:${e.id}`));
    if (!fresh.length) continue;
    const newCountry = fresh.filter((e) => !ctx.used.has(`${prefix}-c:${e.c}`));
    const e = pick(newCountry.length ? newCountry : fresh, rng);
    ctx.used.add(`${prefix}:${e.id}`);
    ctx.used.add(`${prefix}-c:${e.c}`);
    return e;
  }
  return null;
}

const culture: Gen = (ctx, pool) => {
  const { tx, rng, atlas, cfg } = ctx;
  const cats = CULTURE_VARIANTS[cfg.variant];
  const e = pickEntry(ctx, pool, cats ? CULTURE.filter((x) => cats.includes(x.cat)) : CULTURE, 'cult');
  if (!e) return null;
  const c = atlas.byId.get(e.c)!;
  const ds = distractors(ctx, c, optionCount(cfg) - 1, (x) => !e.not?.includes(x.id));
  const name = tx.lang === 'nl' ? e.nl : e.en;
  const q: ChoiceQ = {
    id: nid('cult'), kind: 'choice', skill: 'fact', items: [itemKey('fact', c.id)],
    prompt: e.wiki && hasPhoto(e.wiki) ? { type: 'photo', wiki: e.wiki } : { type: 'text' },
    title: tx.t(`q.cult.${e.cat}` as never, { name }), options: shuffle([c, ...ds], rng).map((x) => countryOption(tx, x)), answer: c.id, optionStyle: 'country',
    explain: tx.lang === 'nl' ? e.factNl : e.factEn, hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }),
  };
  return q;
};
export const CULTURE_VARIANTS: Record<string, CultureCat[] | undefined> = {
  food: ['food', 'drink'], festivals: ['festival', 'music', 'sport'], customs: ['custom', 'greeting', 'clothing'],
};

const skylines: Gen = (ctx, pool) => {
  const { tx, rng, atlas, cfg } = ctx;
  const e = pickEntry(ctx, pool, SKYLINES.filter((x) => hasPhoto(x.wiki)), 'sky');
  if (!e) return null;
  const c = atlas.byId.get(e.c)!;
  const asCity = cfg.variant === 'city' || (cfg.variant !== 'country' && rng() < 0.5);
  const cityName = (x: SkylineCity) => (tx.lang === 'nl' ? x.nl : x.en);
  const base = { id: nid('sky'), kind: 'choice' as const, skill: 'fact' as const, items: [itemKey('fact', c.id)], prompt: { type: 'image' as const, wiki: e.wiki },
    explain: tx.t('q.explain.skyline', { city: cityName(e), country: tx.name(c) }), hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }) };
  if (asCity) {
    const n = optionCount(cfg) - 1;
    const maxFame = cfg.difficulty === 'beginner' ? 2 : 3;
    const others = SKYLINES.filter((x) => x.id !== e.id && x.c !== e.c && atlas.byId.has(x.c) && x.fame <= maxFame);
    const same = shuffle(others.filter((x) => atlas.byId.get(x.c)!.continent === c.continent), rng);
    const hard = cfg.difficulty === 'advanced' || cfg.difficulty === 'expert';
    const order = hard ? [...same, ...shuffle(others, rng)] : shuffle([...same.slice(0, n), ...shuffle(others, rng)], rng);
    const opts: SkylineCity[] = [];
    for (const x of order) if (opts.length < n && !opts.some((o) => cityName(o) === cityName(x)) && cityName(x) !== cityName(e)) opts.push(x);
    const q: ChoiceQ = { ...base, title: tx.t('q.sky.city'), options: shuffle([e, ...opts], rng).map((x) => ({ id: x.id, label: cityName(x) })), answer: e.id, optionStyle: 'text' };
    return q;
  }
  const ds = distractors(ctx, c, optionCount(cfg) - 1);
  const q: ChoiceQ = { ...base, title: tx.t('q.sky.country'), options: shuffle([c, ...ds], rng).map((x) => countryOption(tx, x)), answer: c.id, optionStyle: 'country' };
  return q;
};

/**
 * Waar is deze foto?: a photo to pin on the map (lib/photoPin). Photos of territories (Greenland, Bora Bora) count
 * for their part of the world too. A country comes back only when all others had their turn.
 */
const photoPin: Gen = (ctx, pool) => {
  const { tx, rng, atlas, cfg } = ctx;
  const continent = !['world', 'custom', 'weak'].includes(cfg.region) && !cfg.focusIds?.length;
  const ids = new Set(pool.map((c) => c.id));
  const own = cfg.region === 'custom' || cfg.region === 'weak' || !!cfg.focusIds?.length;
  let all = spotsOf(cfg.variant).filter((s) => { const c = atlas.byId.get(s.c); return c && (continent ? c.continent === cfg.region : !own || ids.has(c.id)); });
  if (cfg.gameMode === 'mistakes') {
    const missed = new Set(ctx.mistakes.map((m) => m.key));
    const again = all.filter((s) => missed.has(`pin:photo:${s.id}`));
    if (again.length) all = again;
  }
  const [from, to] = fameRange(cfg);
  const known = all.filter((s) => s.fame >= from && s.fame <= to);
  const free = (list: typeof all) => list.filter((s) => !ctx.used.has(`photo:${s.id}`));
  let fresh = free(known);
  // a level first asks about the photos of earlier levels again (levelQuestions); a free quiz takes other photos
  if (!fresh.length && !cfg.level) fresh = free(all);
  if (!fresh.length && ['survival', 'marathon', 'time-attack'].includes(cfg.gameMode)) {
    for (const s of all) ctx.used.delete(`photo:${s.id}`);
    fresh = known.length ? known : all;
  }
  if (!fresh.length) return null;
  const newCountry = fresh.filter((s) => !ctx.used.has(`photo-c:${s.c}`));
  const s = pick(newCountry.length ? newCountry : fresh, rng);
  ctx.used.add(`photo:${s.id}`);
  ctx.used.add(`photo-c:${s.c}`);
  const c = atlas.byId.get(s.c)!;
  const name = s.name[tx.lang === 'nl' ? 'nl' : 'en'], country = tx.name(c);
  const q: MapPointQ = {
    id: nid('photo'), kind: 'map-point', skill: 'pin', items: [`pin:photo:${s.id}`], title: tx.t('q.photoPin'),
    target: { lng: s.lng, lat: s.lat, name: name.includes(country) ? name : `${name} (${country})` }, tolerance: 50, pointScore: true,
    hint: tx.t('q.hint.continent', { continent: tx.continent(c.continent) }),
    photo: { ...spotPhoto(s)!, country: s.c, fact: s.fact[tx.lang === 'nl' ? 'nl' : 'en'] },
  };
  return q;
};

/**
 * Grenshoppen as a quiz: a start and an end country from the quiz pool, a shortest route of the level's length, and
 * a guess budget of that route plus the level's spare guesses. The route itself may pass countries outside the pool.
 */
const hop: Gen = (ctx, pool) => {
  const { atlas, tx, cfg, rng } = ctx;
  const g = hopGraphOf(atlas);
  const rule = HOP_LEVELS[cfg.difficulty];
  const linked = (list: Country[]) => list.filter((c) => (g.get(c.id)?.length ?? 0) > 0);
  const starts = linked(pool);
  // small pools (the 20 best-known countries) don't always hold an end at the right distance: then any country of
  // the region (or the world) may be the end
  const region = cfg.region !== 'world' && cfg.region !== 'custom' && cfg.region !== 'weak' ? cfg.region : null;
  const wide = linked(atlas.playable.filter((c) => !region || c.continent === region));
  for (let attempt = 0; attempt < 12; attempt++) {
    const start = chooseCountry(ctx, starts, 'nb');
    if (!start) return null;
    const dist = hopDistances(g, start.id);
    const fits = (c: Country) => { const d = dist.get(c.id); return d !== undefined && d >= rule.min && d <= rule.max; };
    const ends = starts.filter(fits);
    const end = ends.length ? pick(ends, rng) : pick(wide.filter(fits), rng);
    if (!end) continue;
    const route = hopRoute(g, start.id, end.id)!;
    const names = [start, ...route.map((id) => atlas.byId.get(id)!), end].map((c) => tx.name(c)).join(' → ');
    const q: HopQ = {
      id: nid('hop'), kind: 'hop', skill: 'nb', items: [itemKey('nb', start.id), itemKey('nb', end.id)], start: start.id, end: end.id,
      steps: route.length + 1, route, maxGuesses: route.length + rule.spare, focus: [start.id, ...route, end.id],
      title: tx.t('q.hop', { from: tx.name(start), to: tx.name(end) }),
      explain: tx.t('hop.shortest', { route: names }),
    };
    return q;
  }
  return null;
};

// ------------------------------------------------------------------------------------- estimates ("Schat het maar")
/** How far off still counts as right (a fraction), and how many powers of ten the slider spans. */
const EST_RULE = { beginner: { margin: 0.5, decades: 1.5 }, medium: { margin: 0.4, decades: 1.8 }, advanced: { margin: 0.33, decades: 2 }, expert: { margin: 0.25, decades: 2.2 }, adaptive: { margin: 0.4, decades: 1.8 } } as const;
const EST_TOPICS = ['population', 'area', 'density', 'elevation', 'distance', 'rivers', 'records', 'years'] as const;
type EstTopic = (typeof EST_TOPICS)[number];
const estimate: Gen = (ctx, pool) => {
  const { tx, cfg, rng, atlas } = ctx;
  const rule = EST_RULE[cfg.difficulty];
  const L = tx.lang;
  const log = (answer: number, format: EstimateSpec['format'], margin: number = rule.margin, decades: number = rule.decades, top?: number): EstimateSpec =>
    ({ answer, format, scale: 'log', margin, ...logRange(answer, rng(), decades, format, top) });
  /** "about 7 times as many as the Netherlands": a number you can picture (the United Kingdom for English players). */
  const home = atlas.byId.get(L === 'nl' ? 'NLD' : 'GBR')!;
  const versus = (kind: 'pop' | 'area', c: Country, v: number, own: number | null | undefined): string => {
    if (!own || c.id === home.id) return '';
    const r = v / own;
    const n = (x: number) => (x < 10 ? tx.num1(x) : tx.num(Math.round(x)));
    return r >= 1.5 ? ` ${tx.t(`q.est.vs.${kind}.more`, { n: n(r) })}` : r <= 1 / 1.5 ? ` ${tx.t(`q.est.vs.${kind}.less`, { n: n(1 / r) })}` : '';
  };
  const country = (topic: EstTopic, c: Country, title: string, explain: string, spec: EstimateSpec): EstimateQ =>
    ({ id: nid(`est-${topic}`), kind: 'estimate', skill: 'fact', items: [itemKey('fact', c.id)], prompt: { type: 'flag', code: c.cca2 }, title, explain, ...spec });
  const fact = (list: EstimateFact[]): EstimateQ | null => {
    const e = pickEntry(ctx, pool, list, 'est');
    if (!e) return null;
    let spec: EstimateSpec;
    if (e.format === 'year') {
      // the longer ago, the wider the slider and the margin
      const ago = new Date().getFullYear() - e.answer;
      const margin = Math.round(Math.max(30 * rule.margin, ago * rule.margin * 0.2));
      spec = { answer: e.answer, format: 'year', scale: 'linear', margin, ...yearRange(e.answer, rng(), Math.min(3000, Math.max(120, margin * 12))) };
    } else spec = { ...log(e.answer, e.format, rule.margin, Math.min(rule.decades, 1.6), e.format === 'km' ? 40_000 : undefined), ...(e.nlUnit ? { unit: L === 'nl' ? e.nlUnit : e.enUnit } : {}) };
    return { id: nid('est-fact'), kind: 'estimate', skill: 'fact', items: [itemKey('fact', e.c)], title: L === 'nl' ? e.nl : e.en, explain: L === 'nl' ? e.nlFact : e.enFact,
      ...(localPhoto(e.wiki) ? { prompt: { type: 'photo' as const, wiki: e.wiki } } : {}), ...spec };
  };
  const ask = (topic: EstTopic): EstimateQ | null => {
    switch (topic) {
      case 'population': {
        const c = chooseCountry(ctx, pool, 'est-population', (x) => (x.population?.value ?? 0) > 0);
        if (!c) return null;
        const v = c.population!.value;
        return country(topic, c, tx.t('q.est.population', { country: tx.name(c) }), tx.t('q.est.population.x', { country: tx.name(c), v: tx.people(v), year: c.population!.year }) + versus('pop', c, v, home.population?.value), log(v, 'people'));
      }
      case 'area': {
        const c = chooseCountry(ctx, pool, 'est-area', (x) => (x.area ?? 0) >= 10);
        if (!c) return null;
        return country(topic, c, tx.t('q.est.area', { country: tx.name(c) }), tx.t('q.est.area.x', { country: tx.name(c), v: tx.km2(c.area) }) + versus('area', c, c.area!, home.area), log(Math.round(c.area!), 'km2'));
      }
      case 'density': {
        const c = chooseCountry(ctx, pool, 'est-density', (x) => (x.density ?? 0) >= 1);
        if (!c) return null;
        const v = c.density! < 20 ? c.density! : Math.round(c.density!);
        return country(topic, c, tx.t('q.est.density', { country: tx.name(c) }), tx.t('q.est.density.x', { country: tx.name(c), v: tx.num1(v), h: tx.num(Math.round(home.density ?? 0)) }), { ...log(v, 'density'), step: v < 20 ? 0.1 : 1 });
      }
      case 'elevation': {
        const c = chooseCountry(ctx, pool, 'est-elevation', (x) => (x.highest?.elevation ?? 0) >= 100);
        if (!c) return null;
        const h = c.highest!;
        return country(topic, c, tx.t('q.est.elevation', { country: tx.name(c) }), tx.t('q.explain.highest', { country: tx.name(c), name: h.name, m: tx.num(h.elevation) }), log(h.elevation, 'm', rule.margin * 0.8, 1.4, 9000));
      }
      case 'distance': {
        const withCap = (x: Country) => x.capitals.length > 0;
        const a = chooseCountry(ctx, pool, 'est-distance', withCap);
        if (!a) return null;
        const far = pool.filter((x) => withCap(x) && x.id !== a.id && !ctx.used.has(`est-distance:${x.id}`) && distanceKm([a.capitals[0].lng, a.capitals[0].lat], [x.capitals[0].lng, x.capitals[0].lat]) >= 150);
        const b = pick(far, rng);
        if (!b) return null;
        ctx.used.add(`est-distance:${b.id}`);
        const [ca, cb] = [a.capitals[0], b.capitals[0]];
        const km = Math.round(distanceKm([ca.lng, ca.lat], [cb.lng, cb.lat]));
        const names = { a: tx.capital(ca), b: tx.capital(cb), ca: tx.name(a), cb: tx.name(b) };
        return { id: nid('est-distance'), kind: 'estimate', skill: 'fact', items: [itemKey('fact', a.id), itemKey('fact', b.id)], title: tx.t('q.est.distance', names),
          explain: tx.t('q.est.distance.x', { ...names, v: tx.km(km) }), ...log(km, 'km', rule.margin * 0.8, 1.4, 20_000) };
      }
      case 'rivers': {
        const f = pick(featureTargets(ctx, pool, ['river'], 6).filter((x) => x.length && !ctx.used.has(`est:${x.id}`)), rng);
        if (!f) return null;
        ctx.used.add(`est:${f.id}`);
        const cs = f.countries.map((id) => atlas.byId.get(id)).filter((c): c is Country => !!c && c.sovereign);
        const own = cs.find((c) => pool.includes(c)) ?? cs[0];
        return { id: nid('est-river'), kind: 'estimate', skill: 'fact', items: own ? [itemKey('fact', own.id)] : [`phys:${f.id}`], prompt: { type: 'feature', featureId: f.id, lng: f.lng, lat: f.lat, focus: cs.map((c) => c.id) },
          title: tx.t('q.est.river', { thing: featureName(tx, f) }), explain: tx.t('q.est.river.x', { v: tx.km(f.length!), countries: cs.map((c) => tx.name(c)).join(', ') || '—' }), ...log(f.length!, 'km', rule.margin * 0.8, 1.4, 10_000) };
      }
      case 'records': return fact(ESTIMATE_RECORDS);
      case 'years': return fact(ESTIMATE_YEARS);
    }
  };
  if (cfg.variant !== 'mixed' && cfg.variant !== 'default') return ask(cfg.variant as EstTopic);
  // easy quizzes stay with what people have a feeling for; density is for later
  const easy = cfg.difficulty === 'beginner';
  const weight: Record<EstTopic, number> = { population: 3, area: easy ? 1 : 2, density: easy ? 0 : 1, elevation: 2, distance: 2, rivers: 1, records: 4, years: 2 };
  const topics = EST_TOPICS.filter((x) => weight[x] > 0);
  for (let i = 0; i < 4; i++) { const q = ask(weightedPick(topics, (x) => weight[x], rng)); if (q) return q; }
  return ask('population');
};

/** Eén minuut vlaggen: the flag at a country or the country at a flag, with look-alikes as wrong answers. */
const flagMinute: Gen = (ctx, pool) => {
  const q = flags({ ...ctx, cfg: { ...ctx.cfg, variant: 'mixed', input: 'choice' } }, pool);
  if (q?.kind !== 'choice') return q;
  const right = ctx.atlas.byId.get(q.answer)!;
  return { ...q, options: shuffle([right, ...lookAlikes(ctx, right, optionCount(ctx.cfg) - 1)], ctx.rng).map((x) => countryOption(ctx.tx, x)) };
};

export const GENERATORS: Partial<Record<QuizModeId, Gen>> = {
  hop,
  'hot-cold': (ctx, pool) => {
    const c = chooseCountry(ctx, pool, 'loc');
    if (!c) return null;
    return { id: nid('hotcold'), kind: 'hot-cold', skill: 'loc', items: [itemKey('loc', c.id)], target: c.id,
      title: ctx.tx.t('hc.question'), maxGuesses: ({ beginner: 8, medium: 6, advanced: 5, expert: 4, adaptive: 6 })[ctx.cfg.difficulty],
      explain: ctx.tx.t('hotcold.answer', { name: ctx.tx.name(c) }) };
  },
  'find-country': findCountry, 'name-country': nameCountry, capitals, flags, silhouettes, neighbors, pinpoint, 'higher-lower': higherLower,
  landscape, physical, border, mystery, ranking, trivia, culture, skylines, estimate, 'photo-pin': photoPin,
  cities: (ctx, pool) => cityQuestion(ctx, pool, nid('city')),
  'flag-type': flagType, 'flag-match': flagMatch, 'flag-color': flagColor, 'flag-map': flagMap,
  'flag-minute': flagMinute,
};

/** Generate the next question for a quiz; returns null when nothing more can be produced. */
export function nextQuestion(ctx: GenContext): Question | null {
  if (ctx.cfg.dagprik) return ctx.index < PINS ? dagprikQuestion(ctx.cfg.dagprik, ctx.index, ctx.atlas, ctx.tx) : null;
  if (ctx.cfg.plan) return ctx.index < ctx.cfg.plan.length ? plannedQuestion(ctx, ctx.cfg.plan[ctx.index]) : null;
  const pool = quizPool(ctx.atlas, ctx.cfg, ctx.items, ctx.mistakes);
  if (!pool.length) return null;
  if (ctx.cfg.conquest) return landQuestion(ctx);
  // here the player asked for these very subjects again
  if (ctx.cfg.gameMode === 'review' || ctx.cfg.gameMode === 'mistakes') return drawQuestion(ctx, pool);

  // Every generator only remembers its own subjects, so a mixed quiz, a ranking or a comparison could bring back a
  // country (or an answer) that this quiz already had. Draw again then, first from the countries that had no turn yet
  // and next from a somewhat wider circle; what repeats least is kept when it can't be avoided.
  let best: { q: Question; cost: number; used: Set<string>; prior?: Set<string> } | null = null;
  for (let attempt = 0; attempt < REDRAWS && best?.cost !== 0; attempt++) {
    const used = new Set(ctx.used), prior = ctx.prior && new Set(ctx.prior);
    const from = attempt === 0 || attempt >= REDRAWS - 4 || isDealtMode(ctx.cfg.mode) ? pool : unasked(ctx, attempt < 7 ? pool : widerPool(ctx, pool));
    const q = drawQuestion({ ...ctx, used, prior, again: attempt > 0 }, from);
    if (!q) continue;
    const cost = repeats(ctx.used, q, ctx.atlas);
    if (!best || cost < best.cost) best = { q, cost, used, prior };
  }
  if (!best) return null;
  refill(ctx.used, best.used);
  if (ctx.prior && best.prior) refill(ctx.prior, best.prior);
  for (const s of questionSubjects(best.q, ctx.atlas)) markHad(ctx.used, s);
  return best.q;
}
/** A question that was laid down beforehand, in the player's language: same subject, same answers, same order. */
export function plannedQuestion(ctx: GenContext, line: string): Question | null {
  const item = parsePlanItem(line);
  const pool = item.ids.map((id) => ctx.atlas.byId.get(id)).filter((c): c is Country => !!c);
  const q = GENERATORS[item.mode]?.({ ...ctx, cfg: { ...ctx.cfg, mode: item.mode, variant: item.variant }, used: new Set(), prior: undefined, fixed: item }, pool) ?? null;
  const at = <X,>(list: X[], id: (x: X) => string) => list.slice().sort((a, b) => item.options.indexOf(id(a)) - item.options.indexOf(id(b)));
  if (q?.kind === 'choice') return { ...q, options: at(q.options, (o) => o.id) };
  if (q?.kind === 'order') return { ...q, items: item.ids.map((id) => itemKey('fact', id)), ids: at(q.ids, (id) => id) };
  return q;
}
/** How often a question that repeats something is drawn again. */
const REDRAWS = 16;
function refill(set: Set<string>, from: Set<string>): void { set.clear(); for (const k of from) set.add(k); }
/** The countries this quiz asked about least: at least eight, so there is something to compare or match. */
function unasked(ctx: GenContext, pool: Country[]): Country[] {
  const list = pool.map((c) => ({ c, n: countHad(ctx.used, c.id) })).sort((a, b) => a.n - b.n);
  const most = list[Math.min(8, list.length) - 1]?.n ?? 0;
  return list.filter((x) => x.n <= most).map((x) => x.c);
}
/** The pool plus the twelve countries of the region that come next in fame. */
function widerPool(ctx: GenContext, pool: Country[]): Country[] {
  const { cfg, atlas } = ctx;
  if (cfg.region === 'custom' || cfg.region === 'weak' || cfg.focusIds?.length) return pool;
  const skip = new Set([...pool.map((c) => c.id), ...(cfg.avoid ?? [])]);
  return [...pool, ...regionPool(atlas, cfg).filter((c) => !skip.has(c.id)).sort((a, b) => fame(b) - fame(a)).slice(0, 12)];
}

/** One question of the quiz's kind about the countries in `pool`. */
function drawQuestion(ctx: GenContext, pool: Country[]): Question | null {
  let mode = ctx.cfg.mode;
  let cfg = ctx.cfg;
  // Repeating mistakes or due items asks the very same subject again (the capital of Peru, not something else about
  // Peru), otherwise a mistake is never put right.
  const reviewing = ctx.cfg.gameMode === 'review';
  if (ctx.cfg.mode === 'master' && (reviewing || ctx.cfg.gameMode === 'mistakes')) {
    const keys = reviewing ? dueKeys(ctx.atlas, ctx.items) : ctx.mistakes.map((m) => m.key);
    for (const key of keys) {
      const target = reviewTarget(key), country = ctx.atlas.byId.get(target?.country ?? '');
      if (!target || !country?.sovereign || ctx.used.has(`review:${key}`)) continue;
      ctx.used.add(`review:${key}`);
      const q = GENERATORS[target.mode]?.({ ...ctx, cfg: { ...ctx.cfg, mode: target.mode, variant: 'mixed', difficulty: target.mode === 'neighbors' ? 'expert' : ctx.cfg.difficulty } }, [country]);
      if (q) return q;
    }
    if (reviewing) return null;
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    if (ctx.cfg.daily) {
      const modes = dailyTheme(ctx.cfg.daily).modes;
      mode = attempt === 0 ? modes[ctx.index % modes.length] : pick(['flags', 'capitals', 'find-country'] as QuizModeId[], ctx.rng);
      cfg = { ...ctx.cfg, mode, variant: 'mixed' };
    } else if (ctx.cfg.mode === 'blitz') {
      mode = pick(BLITZ_MIX, ctx.rng);
      // only variants you answer with one tap (no map clicks or matching)
      const variant = mode === 'capitals' ? pick(['capital-of', 'country-of'], ctx.rng) : mode === 'flags' ? 'flag-to-country' : 'mixed';
      cfg = { ...ctx.cfg, mode, variant, input: 'choice' };
    } else if (ctx.cfg.mode === 'master' || ctx.cfg.mode === 'learn') {
      const mix: QuizModeId[] = ctx.cfg.mode === 'learn' ? ['find-country', 'name-country', 'capitals', 'flags', 'silhouettes'] : MASTER_MIX;
      mode = pick(mix, ctx.rng);
      cfg = { ...ctx.cfg, mode, variant: 'mixed' };
      if (mode === 'pinpoint' && !ctx.physGeoms) continue;
    }
    const g = GENERATORS[mode];
    if (!g) return null;
    const q = g({ ...ctx, cfg }, pool);
    if (q) return q;
  }
  return null;
}

/**
 * All questions of a level at once: drawn with the level's own seed, so every attempt (and every friend) gets the
 * same set of questions; only the order is shuffled per attempt.
 */
export function levelQuestions(ctx: GenContext, count: number, orderRng: RNG = randomRng()): Question[] {
  const out: Question[] = [];
  for (let i = 0; i < count; i++) {
    let q = nextQuestion(ctx);
    if (!q && ctx.prior?.size) {
      // nothing fresh left after the earlier levels: allow their subjects again
      for (const k of ctx.prior) ctx.used.delete(k);
      ctx.prior.clear();
      q = nextQuestion(ctx);
    }
    ctx.index += 1;
    if (!q) break;
    out.push(q);
  }
  return shuffle(out, orderRng);
}

/**
 * Subjects asked in the given earlier levels (in ladder order), so a later level can ask about other things. Each
 * earlier level is rebuilt exactly as it is played, itself avoiding the levels before it.
 */
export function priorLevelSubjects(base: GenContext, earlier: QuizConfig[]): Set<string> {
  const prior = new Set<string>();
  for (const cfg of earlier) {
    const ctx: GenContext = { ...base, cfg, rng: seeded(cfg.seed ?? ''), used: new Set(prior), prior: new Set(prior), index: 0 };
    levelQuestions(ctx, cfg.count, seeded('order'));
    forgetHad(ctx.used).forEach((k) => prior.add(k));
  }
  return prior;
}

/** How many levels back a newer level avoids subjects, widest first: it takes the widest that leaves it enough to ask. */
const LADDER_WINDOWS = [Infinity, 16, 10, 6, 4];
interface PlayedLevel { prior: Set<string>; own: Set<string> }
/** Replayed ladders, so opening the next level does not work out all levels before it again. */
const ladderCache = new WeakMap<AtlasData, Map<string, Map<string, PlayedLevel>>>();

/**
 * Subjects a level avoids: those of the levels around it in its ladder. The ten original levels only look at each
 * other, exactly as before newer levels came in between, so their questions (and the scores friends set on them) stay
 * the same. A newer level avoids the levels before it, as far back as it can, and the original level that comes next.
 */
export function levelPrior(base: GenContext, def: LevelDef): Set<string> {
  if (isDealtMode(def.mode)) {
    const mine = new Set(flagDeal(base).get(def.id));
    return new Set(base.atlas.playable.filter((c) => !mine.has(c.id)).map((c) => `flag:${c.id}`));
  }
  return new Set(playedLevel(base, def).prior);
}
const deals = new WeakMap<AtlasData, Map<string, string[]>>();
/** The flags of every level of the flag games (the same for everyone, so friends compare the same questions). */
export function flagDeal(base: GenContext): Map<string, string[]> {
  let deal = deals.get(base.atlas);
  if (!deal) {
    const quiz = levelsFor('flags');
    deal = dealFlags((d) => quizPool(base.atlas, levelConfig(d), {}), (n) => new Set([...playedLevel(base, quiz[n - 1]).own].filter((k) => k.startsWith('flag:')).map((k) => k.slice(5))));
    deals.set(base.atlas, deal);
  }
  return deal;
}
/** What a level of the other quizzes avoids (`prior`) and asks (`own`). */
function playedLevel(base: GenContext, def: LevelDef): PlayedLevel {
  const defs = levelsByStep(def.mode);
  const classics = defs.filter((d) => isClassicLevel(d.id));
  let byMode = ladderCache.get(base.atlas);
  if (!byMode) { byMode = new Map(); ladderCache.set(base.atlas, byMode); }
  // names decide which answers look alike, and the map shapes which features can be asked: both change the draw
  const key = `${def.mode}:${base.tx.lang}:${base.physGeoms ? 1 : 0}`;
  const done = byMode.get(key) ?? new Map<string, PlayedLevel>();
  byMode.set(key, done);

  /** Plays the level the way the player will; `released`: it ran out and fell back on subjects it should avoid. */
  const replay = (d: LevelDef, prior: Set<string>): PlayedLevel & { released: boolean } => {
    const cfg = levelConfig(d);
    const left = new Set(prior);
    const ctx: GenContext = { ...base, cfg, rng: seeded(cfg.seed ?? ''), used: new Set(prior), prior: left, index: 0 };
    levelQuestions(ctx, cfg.count, seeded('order'));
    return { prior, own: new Set(forgetHad(ctx.used).filter((k) => !left.has(k))), released: left.size < prior.size };
  };
  const classic = (d: LevelDef): PlayedLevel => {
    let p = done.get(d.id);
    if (!p) {
      const prior = new Set<string>();
      for (const e of classics) if (e.step < d.step) classic(e).own.forEach((k) => prior.add(k));
      p = replay(d, prior);
      done.set(d.id, p);
    }
    return p;
  };
  const newer = (d: LevelDef): PlayedLevel => {
    let p = done.get(d.id);
    if (p) return p;
    const next = classics.find((c) => c.step > d.step);
    for (const span of LADDER_WINDOWS) {
      const prior = new Set<string>(next ? classic(next).own : []);
      for (const e of defs) if (e.step < d.step && e.step >= d.step - span) played(e).own.forEach((k) => prior.add(k));
      const r = replay(d, prior);
      p = r;
      if (!r.released) break;
    }
    done.set(d.id, p!);
    return p!;
  };
  const played = (d: LevelDef) => (isClassicLevel(d.id) ? classic(d) : newer(d));
  return played(def);
}

/** Score for the drag-and-drop ranking: share of correctly ordered pairs (Kendall). */
export function orderScore(given: string[], correct: string[]): number {
  const pos = new Map(correct.map((id, i) => [id, i]));
  let ok = 0, tot = 0;
  for (let i = 0; i < given.length; i++) for (let j = i + 1; j < given.length; j++) {
    tot++;
    if ((pos.get(given[i]) ?? 0) < (pos.get(given[j]) ?? 0)) ok++;
  }
  return tot ? ok / tot : 0;
}

/** Score for the neighbour quiz. */
export function neighborScore(found: number, total: number, wrong: number): number {
  if (!total) return 0;
  return Math.max(0, Math.min(1, (found - wrong * 0.5) / total));
}

/** Score for the mystery quiz given the number of clues revealed when solved (1-based). */
export function mysteryScore(cluesUsed: number, total: number, solved: boolean): number {
  if (!solved) return 0;
  return Math.max(0.1, Math.round((1 - (cluesUsed - 1) / total) * 100) / 100);
}

/** Border challenge score: shortest/used (both counted in countries), 0 if invalid. */
export function routeScore(routeLen: number, shortestLen: number, valid: boolean): number {
  if (!valid || routeLen < shortestLen) return 0;
  return Math.round((shortestLen / routeLen) * 100) / 100;
}

