/**
 * What "Klaar voor vertrek" teaches about a country: the lessons (one pile, dealt over the days until you leave),
 * the practical facts that are always there, and the questions for the question of the day and the final quiz.
 */
import { geoContains } from 'd3-geo';
import INFO from '@/data/travelInfo.json';
import type { AtlasData, Country, Lang } from '@/data/types';
import type { T } from '@/i18n';
import { CITY_FACTS } from '@/data/cityFacts';
import { CULTURE } from '@/data/culture';
import { FLAG_MEANINGS } from '@/data/curated';
import { DAGPRIK_PLACES } from '@/data/dagprik';
import { PHOTO_SPOTS } from '@/data/photoSpots';
import { DISHES } from '@/data/travelDishes';
import { PHRASES, PHRASE_KEYS, phraseCodes, type Phrase } from '@/data/travelPhrases';
import { TIPS } from '@/data/travelTips';
import { countryFacts } from '@/lib/facts';
import { zoneOffsetMinutes } from '@/lib/geo';
import { OVERSEAS_BY_ID, travelAreas } from '@/lib/overseas';
import { countryPhotoOf, localPhoto } from '@/lib/photos';
import { sample, seeded, shuffle, type RNG } from '@/lib/random';

export type LessonCat = 'phrase' | 'place' | 'food' | 'tip' | 'culture' | 'facts';
export interface Lesson {
  id: string;
  cat: LessonCat;
  title: string;
  text: string;
  /** How a phrase sounds, when it is not in Latin letters. */
  sound?: string;
  photo?: { file: string; page: string };
}

interface Info { plug?: string; volt?: number; left?: boolean; sos?: string[]; temp?: { nl: string; en: string; m: number[] }[] }
export const travelInfo = (id: string): Info => (INFO as unknown as Record<string, Info>)[id] ?? {};

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const stop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const same = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase());
const say = (p: Phrase) => (p[1] ? `${p[1]} (${p[0]})` : p[0]);
/** Languages worth a lesson: not the one the app is in, and not English, which needs none. */
const booksFor = (c: Country, lang: Lang) => phraseCodes(c.id, c.languages ?? []).filter((k) => k !== 'eng' && !(lang === 'nl' && k === 'nld')).map((k) => ({ code: k, book: PHRASES[k] }));

/** England, Scotland, Wales and Northern Ireland have no capital of their own in the atlas. */
const PART_CAPITALS: Record<string, { nl: string; en: string }> = { ENG: { nl: 'Londen', en: 'London' }, SCT: { nl: 'Edinburgh', en: 'Edinburgh' }, WLS: { nl: 'Cardiff', en: 'Cardiff' }, NIR: { nl: 'Belfast', en: 'Belfast' } };
const capitalOf = (c: Country) => c.capitals[0] ?? PART_CAPITALS[c.id];

const PLACES_MAX = 10;
function places(atlas: AtlasData, c: Country, tx: T): Lesson[] {
  const { lang, t, name } = tx;
  const parent = OVERSEAS_BY_ID.get(c.id)?.parent;
  const area = parent ? travelAreas(atlas).find((a) => a.id === c.id)?.geometry : undefined;
  // a part of a country (Scotland, Réunion) gets the parent's places that lie in it
  const inside = (x: { c: string; lat: number; lng: number }) => x.c === c.id || (!!area && x.c === parent && geoContains(area, [x.lng, x.lat]));
  const out: (Lesson & { fame: number })[] = [];
  const add = (l: Lesson, fame: number) => { if (!out.some((x) => same(x.title, l.title))) out.push({ ...l, fame }); };
  for (const x of CITY_FACTS) if (inside(x)) add({ id: `city:${x.id}`, cat: 'place', title: x[lang], text: x.facts.map((f) => f[lang]).join(' '), photo: localPhoto(x.wiki) ?? undefined }, x.fame);
  for (const x of PHOTO_SPOTS) if (inside(x)) add({ id: `spot:${x.id}`, cat: 'place', title: upper(x.name[lang]), text: x.fact[lang], photo: (x.wiki ? localPhoto(x.wiki) : x.country ? countryPhotoOf(x.country) : null) ?? undefined }, x.fame);
  for (const x of DAGPRIK_PLACES.flat()) if (inside(x)) add({ id: `pin:${x.name.en}`, cat: 'place', title: upper(x.name[lang]), text: x.story[lang], photo: (x.wiki && localPhoto(x.wiki)) || undefined }, 2);
  const cap = capitalOf(c);
  if (cap && !out.some((x) => x.title === cap[lang])) out.push({ id: 'capital', cat: 'place', title: cap[lang], text: t('prep.capitalText', { city: cap[lang], country: name(c) }), fame: 1 });
  return out.sort((a, b) => a.fame - b.fame).slice(0, PLACES_MAX).map(({ fame: _f, ...l }) => { void _f; return l; });
}

/** All lessons of a country, kinds taking turns, in a fixed order. */
export function lessons(atlas: AtlasData, c: Country, tx: T): Lesson[] {
  const { lang, t, name } = tx;
  const piles: Lesson[][] = [];
  for (const { code, book } of booksFor(c, lang)) {
    piles.push(PHRASE_KEYS.map((k) => ({ id: `say:${code}:${k}`, cat: 'phrase' as const, title: book.say[k][0], sound: book.say[k][1], text: t('prep.phraseText', { what: t(`prep.say.${k}`), language: book[lang] }) })));
  }
  const spots = places(atlas, c, tx);
  piles.push(spots);
  const dish = DISHES[c.id];
  const clues = CULTURE.filter((x) => x.c === c.id);
  const eat = clues.filter((x) => x.cat === 'food' || x.cat === 'drink');
  const culture = (x: (typeof CULTURE)[number], cat: LessonCat): Lesson => ({ id: `cul:${x.id}`, cat, title: upper(x[lang]), text: lang === 'nl' ? x.factNl : x.factEn, photo: (x.wiki && localPhoto(x.wiki)) || undefined });
  piles.push([
    ...(dish && !eat.some((x) => same(x[lang], dish[lang])) ? [{ id: 'dish', cat: 'food' as const, title: upper(dish[lang]), text: lang === 'nl' ? dish.textNl : dish.textEn }] : []),
    ...eat.map((x) => culture(x, 'food')),
  ]);
  piles.push((TIPS[c.id] ?? []).map((x, i) => ({ id: `tip:${i}`, cat: 'tip' as const, title: t('prep.tip'), text: x[lang] })));
  piles.push(clues.filter((x) => !eat.includes(x)).map((x) => culture(x, 'culture')));
  const facts: Lesson[] = [];
  const flag = FLAG_MEANINGS[c.id];
  if (flag) facts.push({ id: 'flag', cat: 'facts', title: t('prep.flag'), text: flag[lang] });
  countryFacts(atlas, c, tx).slice(0, 4).forEach((f, i) => facts.push({ id: `fact:${i}`, cat: 'facts', title: t('prep.didYouKnow'), text: f }));
  const near = c.borders.map((b) => atlas.byId.get(b)).filter((x): x is Country => !!x);
  if (near.length) facts.push({ id: 'near', cat: 'facts', title: t('prep.neighbours'), text: t(near.length === 1 ? 'prep.neighbourText' : 'prep.neighboursText', { country: name(c), n: near.length, list: near.map(name).join(', ') }) });
  if (c.highest && c.status !== 'territory' && c.highest.elevation > 100 && !spots.some((l) => same(l.title, c.highest!.name))) facts.push({ id: 'high', cat: 'facts', title: c.highest.name, text: t('prep.highText', { country: name(c), m: tx.num(c.highest.elevation) }) });
  piles.push(facts);
  const out: Lesson[] = [];
  for (let i = 0; piles.some((p) => i < p.length); i++) for (const p of piles) if (p[i]) out.push({ ...p[i], text: stop(p[i].text) });
  return out;
}

// --------------------------------------------------------------------------------------- practical facts
export type PracticalId = 'temp' | 'time' | 'money' | 'plug' | 'sos' | 'road' | 'language';
export interface Practical { id: PracticalId; value: string; text: string }

/**
 * Money where the atlas data is out of date, or belongs to the parent country. Kept here and not in countries.json,
 * because another currency there changes the questions of every trivia level, and with that friends' scores.
 */
const MONEY: Record<string, { code: string; nl: string; en: string }> = {
  BES: { code: 'USD', nl: 'Amerikaanse dollar', en: 'US dollar' },
  BGR: { code: 'EUR', nl: 'euro', en: 'euro' }, // since 1 January 2026
  CUB: { code: 'CUP', nl: 'Cubaanse peso', en: 'Cuban peso' }, // the convertible peso was withdrawn in 2021
  // replaced the Netherlands Antillean guilder in 2025
  CUW: { code: 'XCG', nl: 'Caribische gulden', en: 'Caribbean guilder' }, SXM: { code: 'XCG', nl: 'Caribische gulden', en: 'Caribbean guilder' },
};
function money(c: Country, tx: T): string[] {
  const names = (() => { try { return new Intl.DisplayNames([tx.locale], { type: 'currency' }); } catch { return null; } })();
  if (MONEY[c.id]) return [MONEY[c.id][tx.lang]];
  return (c.currencies ?? []).map((x) => { const n = names?.of(x.code); return n && n !== x.code ? n : x.name; });
}
/** The place's own clock; parts of a country far away have none in the data. */
const ZONES: Record<string, string> = { GUF: 'America/Cayenne', GLP: 'America/Guadeloupe', MTQ: 'America/Martinique', REU: 'Indian/Reunion', MYT: 'Indian/Mayotte', BES: 'America/Kralendijk' };
const zoneOf = (c: Country) => ZONES[c.id] ?? c.capitalTz ?? (c.zones?.length === 1 ? c.zones[0] : null);
/** Minutes that the clock there runs ahead of yours on a day, or null when unknown. */
export function clockGap(c: Country, day: string): number | null {
  const zone = zoneOf(c);
  if (!zone) return null;
  const at = new Date(`${day}T12:00:00`);
  const there = zoneOffsetMinutes(zone, at);
  return there === null ? null : there + at.getTimezoneOffset();
}
const hours = (min: number, tx: T) => { const a = Math.abs(min); return a % 60 ? `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}` : tx.num(a / 60); };
const gapText = (min: number, tx: T) => (min === 0 ? tx.t('prep.sameTime') : tx.t(min > 0 ? 'prep.later' : 'prep.earlier', { n: hours(min, tx) }));
const monthName = (day: string, tx: T) => tx.date(day, { month: 'long' });

export function practical(c: Country, day: string, tx: T): Practical[] {
  const { t, lang } = tx;
  const i = travelInfo(c.id);
  const out: Practical[] = [];
  if (i.temp?.length) {
    const m = Number(day.slice(5, 7)) - 1;
    out.push({ id: 'temp', value: i.temp.map((x) => `${x[lang]} ${x.m[m]}°`).join(' · '), text: t('prep.tempText', { month: monthName(day, tx) }) });
  }
  const gap = clockGap(c, day);
  if (gap !== null) out.push({ id: 'time', value: gapText(gap, tx), text: t('prep.timeText') });
  const cash = money(c, tx);
  if (cash.length) out.push({ id: 'money', value: cash.map(upper).join(', '), text: t('prep.moneyText') });
  const speak = (c.languages ?? []).slice(0, 4).map((l) => tx.language(l.code, l.en));
  if (speak.length) out.push({ id: 'language', value: speak.join(', '), text: t('prep.languageText') });
  if (i.plug) {
    // Dutch and most European plugs fit E and F; a flat two-pin one also fits C, H, J, K, L, N and O
    const fits = /[EF]/.test(i.plug), other = /[ABGIDM]/.test(i.plug), flat = /[CHJKLNO]/.test(i.plug);
    const text = fits && !other ? t('prep.plugYes') : fits || flat ? t('prep.plugSome') : t('prep.plugNo');
    out.push({ id: 'plug', value: t('prep.plugTypes', { list: i.plug.split('').join(', ') }), text: i.volt && i.volt < 200 ? `${text} ${t('prep.volt', { n: i.volt })}` : text });
  }
  if (i.left !== undefined) out.push({ id: 'road', value: t(i.left ? 'prep.left' : 'prep.right'), text: t(i.left ? 'prep.leftText' : 'prep.rightText') });
  if (i.sos) out.push({ id: 'sos', value: i.sos[0], text: i.sos.length === 1 ? t('prep.sosOne') : t('prep.sosMore', { police: i.sos[0], ambulance: i.sos[1], fire: i.sos[2] }) });
  return out;
}

// ------------------------------------------------------------------------------------------- questions
export interface PrepQuestion {
  id: string;
  /** Kind of question: a quiz never has too many of the same. */
  kind: string;
  prompt: string;
  options: string[];
  answer: string;
  explain: string;
  /** The lesson it is about; the question only comes once that lesson is open. */
  lesson?: string;
}
export const QUIZ_COUNT = 10;
const DIAL = ['17', '100', '105', '119', '133', '166', '191', '199'];

/** Every question we can ask about a country, each with four answers. */
export function prepQuestions(atlas: AtlasData, c: Country, day: string, tx: T, rng: RNG): PrepQuestion[] {
  const { t, lang, name } = tx;
  const out: PrepQuestion[] = [];
  const country = name(c);
  const near = new Set([c.id, ...c.borders, OVERSEAS_BY_ID.get(c.id)?.parent ?? '']);
  const deck = lessons(atlas, c, tx);
  const add = (q: Omit<PrepQuestion, 'options'>, wrong: string[]) => {
    const others = [...new Set(wrong)].filter((w) => w && w.toLowerCase() !== q.answer.toLowerCase());
    if (others.length >= 3) out.push({ ...q, options: shuffle([q.answer, ...sample(others, 3, rng)], rng) });
  };
  const elsewhere = (x: { c: string }) => !near.has(x.c) && OVERSEAS_BY_ID.get(x.c)?.parent !== c.id;
  const region = atlas.playable.filter((x) => x.continent === c.continent && !near.has(x.id));
  const others = region.length >= 4 ? region : atlas.playable.filter((x) => !near.has(x.id));

  for (const { code, book } of booksFor(c, lang)) for (const k of PHRASE_KEYS) {
    add({ id: `say:${code}:${k}`, kind: 'phrase', lesson: `say:${code}:${k}`, prompt: t('prep.q.say', { what: t(`prep.say.${k}`), language: book[lang] }), answer: say(book.say[k]), explain: t('prep.a.say', { what: t(`prep.say.${k}`), language: book[lang], phrase: say(book.say[k]) }) },
      PHRASE_KEYS.filter((x) => x !== k).map((x) => say(book.say[x])));
  }
  const cap = capitalOf(c);
  if (cap && c.capitals.length <= 1 && cap[lang] !== country) {
    const own = c.cities.filter((x) => !x.cap).slice(0, 3).map(tx.city);
    add({ id: 'capital', kind: 'capital', prompt: t('prep.q.capital', { country }), answer: cap[lang], explain: t('prep.a.capital', { country, city: cap[lang] }) }, own.length >= 3 ? own : others.map((x) => x.capitals[0]?.[lang] ?? ''));
  }
  const dish = deck.find((l) => l.id === 'dish');
  // dishes cross borders, so the wrong answers come from another continent
  if (dish) add({ id: 'dish', kind: 'food', lesson: 'dish', prompt: t('prep.q.dish', { country }), answer: dish.title, explain: dish.text }, Object.entries(DISHES).filter(([id]) => { const o = atlas.byId.get(id); return o && o.continent !== c.continent && !near.has(id); }).map(([, d]) => upper(d[lang])).filter((d) => !same(d, dish.title)));
  for (const x of CULTURE) {
    if (x.c !== c.id || x.cat === 'custom' || x.cat === 'greeting') continue;
    const pool = CULTURE.filter((y) => y.cat === x.cat && elsewhere(y) && !y.not?.includes(c.id)).map((y) => upper(y[lang]));
    add({ id: `cul:${x.id}`, kind: x.cat === 'food' || x.cat === 'drink' ? 'food' : 'culture', lesson: `cul:${x.id}`, prompt: t(`prep.q.cul.${x.cat}`, { country }), answer: upper(x[lang]), explain: lang === 'nl' ? x.factNl : x.factEn }, pool);
  }
  const spots = PHOTO_SPOTS.filter((x) => x.fame <= 3 && elsewhere(x) && !x.name[lang].includes(country)).map((x) => upper(x.name[lang]));
  for (const l of deck) {
    if (l.cat !== 'place' || l.id === 'capital') continue;
    const city = l.id.startsWith('city:');
    add({ id: l.id, kind: 'place', lesson: l.id, prompt: t(city ? 'prep.q.city' : 'prep.q.place', { country }), answer: l.title, explain: l.text }, city ? CITY_FACTS.filter(elsewhere).map((x) => x[lang]) : spots);
  }
  const cash = money(c, tx);
  if (cash.length === 1) add({ id: 'money', kind: 'money', prompt: t('prep.q.money', { country }), answer: upper(cash[0]), explain: t('prep.a.money', { country, money: cash[0] }) }, others.filter((x) => x.currencies?.length && !x.currencies.some((y) => y.code === (MONEY[c.id]?.code ?? c.currencies[0]?.code))).map((x) => upper(money(x, tx)[0])));
  const info = travelInfo(c.id);
  // 112 and 911 often work too, so they are never the wrong answer
  if (info.sos) add({ id: 'sos', kind: 'sos', prompt: t('prep.q.sos', { country }), answer: info.sos[0], explain: info.sos.length === 1 ? t('prep.sosOne') : t('prep.sosMore', { police: info.sos[0], ambulance: info.sos[1], fire: info.sos[2] }) }, DIAL.filter((x) => !info.sos!.includes(x)));
  const gap = clockGap(c, day);
  if (gap) add({ id: 'time', kind: 'time', prompt: t('prep.q.time', { country }), answer: gapText(gap, tx), explain: t('prep.timeText') }, [-gap, gap + 120, gap - 120, gap + 240, gap - 240].filter((x) => x && Math.abs(x) <= 780).map((x) => gapText(x, tx)));
  const city = info.temp?.[0];
  if (city) {
    const v = city.m[Number(day.slice(5, 7)) - 1];
    add({ id: 'temp', kind: 'temp', prompt: t('prep.q.temp', { city: city[lang], month: monthName(day, tx) }), answer: `${v} °C`, explain: t('prep.a.temp', { city: city[lang], month: monthName(day, tx), n: v }) }, [v - 16, v - 8, v + 8, v + 16].filter((x) => x <= 42).map((x) => `${x} °C`));
  }
  if (deck.some((l) => l.id === 'high')) add({ id: 'high', kind: 'high', lesson: 'high', prompt: t('prep.q.high', { country }), answer: c.highest!.name, explain: t('prep.highText', { country, m: tx.num(c.highest!.elevation) }) }, others.map((x) => x.highest?.name ?? '').filter((x) => x && !same(x, c.highest!.name)));
  if (deck.some((l) => l.id === 'near')) {
    const one = atlas.byId.get(c.borders[Math.floor(rng() * c.borders.length)])!;
    add({ id: 'near', kind: 'near', lesson: 'near', prompt: t('prep.q.near', { country }), answer: name(one), explain: deck.find((l) => l.id === 'near')!.text }, others.map(name));
  }
  return out;
}

/** The question of the day: the same all day, about something you could already read, and another one than yesterday. */
export function questionOfDay(atlas: AtlasData, c: Country, plan: { day: string }, open: readonly Lesson[], today: string, tx: T): PrepQuestion | null {
  const ids = new Set(open.map((l) => l.id));
  const all = prepQuestions(atlas, c, plan.day, tx, seeded(`prep:${c.id}:${today}`)).filter((q) => !q.lesson || ids.has(q.lesson)).sort((a, b) => a.id.localeCompare(b.id));
  if (!all.length) return null;
  // walk through a fixed shuffle, one step a day
  const n = Math.floor(Date.parse(`${today}T12:00:00Z`) / 86_400_000);
  const order = shuffle(all.map((q) => q.id), seeded(`prep:${c.id}:${Math.floor(n / all.length)}:${all.length}`));
  return all.find((q) => q.id === order[n % all.length]) ?? null;
}

/** The final quiz: at most three questions of one kind, as long as there is enough else to ask. */
export function finalQuiz(atlas: AtlasData, c: Country, day: string, tx: T, rng: RNG): PrepQuestion[] {
  const all = shuffle(prepQuestions(atlas, c, day, tx, rng), rng);
  const seen: Record<string, number> = {};
  const first = all.filter((q) => (seen[q.kind] = (seen[q.kind] ?? 0) + 1) <= 3);
  return shuffle([...first, ...all.filter((q) => !first.includes(q))].slice(0, QUIZ_COUNT), rng);
}
export const prepXp = (right: number) => right * 10;
