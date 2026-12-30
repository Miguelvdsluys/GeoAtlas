import type { Country, Lang, LocalName } from '@/data/types';
import { seeded, shuffle } from '@/lib/random';
import { sameFlags } from './flagGames';
import type { Clue } from './hotcold';

export type MatchMode =
  | 'capitals'
  | 'flags'
  | 'neighbors'
  | 'continents'
  | 'population'
  | 'area'
  | 'shapes'
  | 'flag-pick'
  | 'capital-country'
  | 'currencies'
  | 'domains'
  | 'odd-one-out'
  | 'landlocked'
  | 'highest'
  | 'map'
  | 'hot-cold'
  | 'mixed';
/** Every question kind, in the order the mixed mode cycles through them. Keep in sync with firestore.rules. */
export const MATCH_KINDS = [
  'capitals', 'flags', 'shapes', 'neighbors', 'continents', 'flag-pick', 'population', 'capital-country',
  'odd-one-out', 'area', 'currencies', 'landlocked', 'domains', 'highest', 'map',
] as const satisfies readonly Exclude<MatchMode, 'mixed'>[];
export const MATCH_MODES: MatchMode[] = ['mixed', 'hot-cold', ...MATCH_KINDS];
// ISO codes fit in the numeric correct field without depending on the local atlas order.
export const countryKey = (id: string) => parseInt(id, 36);
export const countryId = (key: number) => key.toString(36).toUpperCase();
// More than the maximum difference in attempts over 15 rounds.
export const DUEL_BASE = 100;
export const solvedAttempts = (s: { correct: number; score: number }) => s.correct * DUEL_BASE - s.score;
const CONTINENT_NAMES: Record<string, LocalName> = {
  europe: { nl: 'Europa', en: 'Europe' },
  asia: { nl: 'Azië', en: 'Asia' },
  africa: { nl: 'Afrika', en: 'Africa' },
  'north-america': { nl: 'Noord-Amerika', en: 'North America' },
  'south-america': { nl: 'Zuid-Amerika', en: 'South America' },
  oceania: { nl: 'Oceanië', en: 'Oceania' },
};
/** Where a map question points to; `cos` is cos(lat), stored so the security rules can work out the distance. */
export interface MapTarget { lat: number; lng: number; cos: number; name: LocalName }
export interface MatchQuestion {
  kind: Exclude<MatchMode, 'mixed'>;
  country: string;
  flag: string;
  prompt: LocalName;
  /** Empty for map questions: those are answered with a pin. */
  options: LocalName[];
  correct: number;
  /** Map questions only; kept secret until the round is revealed. */
  target?: MapTarget;
  /** Co-op matches only: the three wrong options; every player gets one of them as a private tip. */
  eliminate?: number[];
}
export interface ServerTime {
  toMillis(): number;
}
export interface MatchRoom {
  host: string;
  mode: MatchMode;
  totalRounds: number;
  seconds: number;
  playerCount: number;
  status: 'lobby' | 'playing' | 'finished' | 'closed';
  phase: 'lobby' | 'question' | 'review' | 'finished' | 'closed';
  round: number;
  /** Co-op match: all players form one team and play for a team medal. */
  coop?: boolean;
  createdAt: ServerTime | null;
  updatedAt: ServerTime | null;
}
export interface MatchPlayer {
  uid: string;
  name: string;
  ready: boolean;
  active: boolean;
  lastAnswer: number;
  joinedAt: ServerTime | null;
  updatedAt?: ServerTime | null;
}
export interface MatchRound extends Omit<MatchQuestion, 'correct' | 'target'> {
  index: number;
  correct: number | null;
  target?: MapTarget | null;
  startedAt: ServerTime | null;
  revealedAt: ServerTime | null;
}
export interface MatchAnswer {
  guesses?: number[];
  clues?: Clue[];
  uid: string;
  /** Choice questions. */
  choice?: number;
  /** Map questions: the pin. */
  lat?: number;
  lng?: number;
  submittedAt: ServerTime | null;
}
export interface MatchScore {
  uid: string;
  name: string;
  active: boolean;
  score: number;
  correct: number;
  answered: number;
  elapsed: number;
  rank: number;
}
export const MAX_PLAYERS = 8;
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function roomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join(
    '',
  );
}
/** Room code for a rematch of `code`: every player can work it out, so nobody has to share a new code. */
export function rematchCode(code: string, attempt: number): string {
  const rng = seeded(`rematch:${code}:${attempt}`);
  return Array.from({ length: 6 }, () => ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length)]).join('');
}
export const REMATCH_ATTEMPTS = 4;
export function parseRoomCode(code: string): string {
  const parsed = code.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(parsed)) throw new Error('invalid-room-code');
  return parsed;
}
export function makeMatchQuestions(
  countries: Country[],
  mode: MatchMode,
  count: number,
  seed: string,
): MatchQuestion[] {
  const rng = seeded(seed);
  const shuffled = shuffle(
    countries.filter((c) => c.capitals.length && c.flag),
    rng,
  );
  const byId = new Map(countries.map((c) => [c.id, c]));
  const questions: MatchQuestion[] = [];
  // no country is the subject or the answer twice in a match
  const asked = new Set<string>();
  const late = new Set<string>();
  for (const country of shuffled) {
    const before = questions[questions.length - 1];
    if (before?.country) asked.add(before.country);
    if (asked.has(country.id) && !late.has(country.id)) {
      // had its turn as an answer: only again when a long game runs out of countries
      late.add(country.id);
      shuffled.push(country);
      continue;
    }
    const kind =
      mode === 'mixed' ? MATCH_KINDS[questions.length % MATCH_KINDS.length] : mode;
    const extra = extraQuestion(kind, country, countries, rng, asked);
    if (extra !== undefined) {
      if (extra) questions.push(extra);
      if (questions.length === count) return questions;
      continue;
    }
    let candidates: Country[];
    let answer: Country;
    let prompt: LocalName;
    if (kind === 'continents') {
      const continents = CONTINENT_NAMES;
      if (!continents[country.continent]) continue;
      const keys = shuffle(
        [
          country.continent,
          ...shuffle(
            Object.keys(continents).filter((k) => k !== country.continent),
            rng,
          ).slice(0, 3),
        ],
        rng,
      );
      questions.push({
        kind,
        country: country.id,
        flag: '',
        prompt: {
          nl: `Op welk continent ligt ${country.name.nl}?`,
          en: `On which continent is ${country.name.en}?`,
        },
        options: keys.map((k) => continents[k]),
        correct: keys.indexOf(country.continent),
      });
      if (questions.length === count) return questions;
      continue;
    }
    if (kind === 'population' || kind === 'area') {
      const value = (c: Country) =>
        kind === 'population' ? c.population?.value || 0 : c.area || 0;
      const seen = new Set<number>();
      const choices = shuffle(
        countries.filter((c) => value(c) > 0 && !asked.has(c.id)),
        rng,
      )
        .filter((c) => {
          const v = value(c);
          if (seen.has(v)) return false;
          seen.add(v);
          return true;
        })
        .slice(0, 4);
      if (choices.length < 4) continue;
      const best = choices.reduce((a, b) => (value(a) > value(b) ? a : b));
      questions.push({
        kind,
        country: best.id,
        flag: '',
        prompt:
          kind === 'area'
            ? {
                nl: 'Welk land heeft de grootste oppervlakte?',
                en: 'Which country has the largest area?',
              }
            : {
                nl: 'Welk land heeft de meeste inwoners?',
                en: 'Which country has the largest population?',
              },
        options: choices.map((c) => c.name),
        correct: choices.indexOf(best),
      });
      if (questions.length === count) return questions;
      continue;
    }
    if (kind === 'neighbors') {
      const neighbors = country.borders
        .map((id) => byId.get(id))
        .filter((c): c is Country => !!c);
      if (!neighbors.length) continue;
      const order = shuffle(neighbors, rng);
      answer = order.find((c) => !asked.has(c.id)) ?? order[0];
      asked.add(answer.id);
      candidates = countries.filter(
        (c) => c.id !== country.id && !country.borders.includes(c.id),
      );
      prompt = {
        nl: `Welk land grenst aan ${country.name.nl}?`,
        en: `Which country borders ${country.name.en}?`,
      };
    } else {
      answer = country;
      candidates = countries.filter(
        (c) =>
          c.id !== country.id &&
          ((kind === 'flags' && !sameFlags(country.id).includes(c.id)) ||
            (c.capitals.length &&
              c.capitals[0].nl !== country.capitals[0].nl &&
              c.capitals[0].en !== country.capitals[0].en)),
      );
      prompt =
        kind === 'flags'
          ? {
              nl: 'Van welk land is deze vlag?',
              en: 'Which country has this flag?',
            }
          : {
              nl: `Wat is de hoofdstad van ${country.name.nl}?`,
              en: `What is the capital of ${country.name.en}?`,
            };
    }
    const options = shuffle(
      [answer, ...shuffle(candidates, rng).slice(0, 3)],
      rng,
    );
    if (options.length !== 4) continue;
    questions.push({
      kind,
      country: country.id,
      flag: kind === 'flags' ? country.flag : '',
      prompt,
      options: options.map((c) =>
        kind === 'capitals'
          ? { nl: c.capitals[0].nl, en: c.capitals[0].en }
          : c.name,
      ),
      correct: options.findIndex((c) => c.id === answer.id),
    });
    if (questions.length === count) return questions;
  }
  if (mode === 'landlocked') {
    // only 44 countries have no coast, and a big party needs more questions: then the other way round
    const inland = countries.filter((c) => c.landlocked);
    for (const country of shuffled.filter((c) => !c.landlocked)) {
      const opts = choices(country, inland, rng);
      if (!opts) break;
      questions.push({ kind: mode, country: country.id, flag: '', prompt: { nl: 'Welk land ligt wél aan zee?', en: 'Which country does have a sea coast?' }, options: opts.map((c) => c.name), correct: opts.indexOf(country) });
      if (questions.length === count) return questions;
    }
  }
  throw new Error('not-enough-questions');
}
const pick = <T,>(list: T[], n: number, rng: () => number) => shuffle(list, rng).slice(0, n);
const unique = <T,>(list: Country[], key: (c: Country) => T | null | undefined) => {
  const seen = new Map<T, number>();
  for (const c of list) { const k = key(c); if (k != null) seen.set(k, (seen.get(k) ?? 0) + 1); }
  return (c: Country) => { const k = key(c); return k != null && seen.get(k) === 1; };
};
/** Four answer options (the answer plus three others) in random order. */
function choices(answer: Country, others: Country[], rng: () => number): Country[] | null {
  const opts = shuffle([answer, ...pick(others.filter((c) => c.id !== answer.id), 3, rng)], rng);
  return opts.length === 4 ? opts : null;
}

/**
 * Question kinds added after the first six. Returns undefined for the original kinds, null when this country
 * cannot make a question of this kind (the caller moves on to the next country).
 */
function extraQuestion(kind: Exclude<MatchMode, 'mixed'>, country: Country, countries: Country[], rng: () => number, asked: Set<string>): MatchQuestion | null | undefined {
  const named = (opts: Country[], answer: Country, prompt: LocalName, q: Partial<MatchQuestion> = {}): MatchQuestion => ({
    kind, country: answer.id, flag: '', prompt, options: opts.map((c) => c.name), correct: opts.indexOf(answer), ...q,
  });
  switch (kind) {
    case 'hot-cold':
      return { kind, country: '', flag: '', options: [], correct: countryKey(country.id),
        prompt: { nl: 'Wie raadt het land in de minste pogingen?', en: 'Who can find the country in the fewest guesses?' } };
    case 'map': {
      const spot = mapSpot(country, rng);
      if (!spot) return null;
      return { kind, country: country.id, flag: '', prompt: spot.prompt, options: [], correct: 0, target: spot.target };
    }
    case 'shapes': {
      const near = countries.filter((c) => c.continent === country.continent);
      const opts = choices(country, near.length >= 4 ? near : countries, rng);
      return opts && named(opts, country, { nl: 'Welk land heeft deze vorm?', en: 'Which country has this shape?' });
    }
    case 'flag-pick': {
      if (!country.cca2) return null;
      const opts = choices(country, countries.filter((c) => c.cca2 && !sameFlags(country.id).includes(c.id)), rng);
      if (!opts) return null;
      return { kind, country: country.id, flag: '', prompt: { nl: `Welke vlag hoort bij ${country.name.nl}?`, en: `Which flag belongs to ${country.name.en}?` },
        options: opts.map((c) => ({ nl: c.cca2.toLowerCase(), en: c.cca2.toLowerCase() })), correct: opts.indexOf(country) };
    }
    case 'capital-country': {
      const cap = country.capitals[0];
      if (!cap) return null;
      const opts = choices(country, countries.filter((c) => c.capitals[0]?.en !== cap.en), rng);
      return opts && named(opts, country, { nl: `${cap.nl} is de hoofdstad van welk land?`, en: `${cap.en} is the capital of which country?` });
    }
    case 'currencies': {
      const solo = unique(countries, (c) => (c.currencies.length === 1 ? c.currencies[0].code : null));
      if (!solo(country)) return null;
      const cur = country.currencies[0];
      const label = cur.symbol && cur.symbol !== cur.code ? `${cur.name} (${cur.symbol})` : cur.name;
      const opts = choices(country, countries.filter((c) => !c.currencies.some((x) => x.code === cur.code)), rng);
      return opts && named(opts, country, { nl: `Welk land betaalt met de ${label}?`, en: `Which country pays with the ${label}?` });
    }
    case 'domains': {
      const tld = country.tld[0];
      const solo = unique(countries, (c) => c.tld[0]);
      if (!tld || !/^\.[a-z]{2}$/.test(tld) || !solo(country)) return null;
      const opts = choices(country, countries, rng);
      return opts && named(opts, country, { nl: `Van welk land zijn websites met ${tld}?`, en: `Which country do ${tld} websites belong to?` });
    }
    case 'odd-one-out': {
      const home = CONTINENT_NAMES[country.continent];
      if (!home) return null;
      const inside = pick(countries.filter((c) => c.continent === country.continent && c.id !== country.id), 2, rng);
      const outside = pick(countries.filter((c) => c.continent !== country.continent && !asked.has(c.id)), 1, rng)[0];
      if (inside.length < 2 || !outside) return null;
      const opts = shuffle([country, ...inside, outside], rng);
      return named(opts, outside, { nl: `Welk land ligt níet in ${home.nl}?`, en: `Which country is not in ${home.en}?` });
    }
    case 'landlocked': {
      if (!country.landlocked) return null;
      const opts = choices(country, countries.filter((c) => !c.landlocked), rng);
      return opts && named(opts, country, { nl: 'Welk land heeft geen kust aan zee?', en: 'Which country has no sea coast?' });
    }
    case 'highest': {
      const seen = new Set<number>();
      const four = shuffle(countries.filter((c) => c.highest && c.highest.elevation > 0 && c.id !== country.id && !asked.has(c.id)), rng)
        .filter((c) => !seen.has(c.highest!.elevation) && !!seen.add(c.highest!.elevation)).slice(0, 3);
      if (!country.highest || seen.has(country.highest.elevation) || four.length < 3) return null;
      const opts = shuffle([country, ...four], rng);
      const best = opts.reduce((a, b) => (a.highest!.elevation > b.highest!.elevation ? a : b));
      return named(opts, best, { nl: 'Welk land heeft de hoogste berg?', en: 'Which country has the highest mountain?' });
    }
    default:
      return undefined;
  }
}

/** A capital (usually) or a natural landmark of the country, to find on the map. */
function mapSpot(country: Country, rng: () => number): { prompt: LocalName; target: MapTarget } | null {
  const cap = country.capitals[0];
  const mark = country.landmarks.length && rng() < 0.3 ? country.landmarks[Math.floor(rng() * country.landmarks.length)] : null;
  const at = (lat: number, lng: number, name: LocalName): MapTarget => {
    const la = Math.round(lat * 100) / 100;
    return { lat: la, lng: Math.round(lng * 100) / 100, cos: Math.round(Math.cos((la * Math.PI) / 180) * 1e4) / 1e4, name };
  };
  if (mark) return {
    prompt: { nl: `Waar ligt ${mark.nl} (${country.name.nl})?`, en: `Where is ${mark.en} (${country.name.en})?` },
    target: at(mark.lat, mark.lng, { nl: mark.nl, en: mark.en }),
  };
  if (!cap || cap.approx) return null;
  return {
    prompt: { nl: `Waar ligt ${cap.nl}, de hoofdstad van ${country.name.nl}?`, en: `Where is ${cap.en}, the capital of ${country.name.en}?` },
    target: at(cap.lat, cap.lng, { nl: cap.nl, en: cap.en }),
  };
}

/**
 * Distance in km between a pin and the target, the way firestore.rules works it out (flat-earth approximation
 * around the target; keep the two in sync, the rules check the points the host publishes).
 */
export function mapDistance(target: Pick<MapTarget, 'lat' | 'lng' | 'cos'>, lat: number, lng: number): number {
  const dlat = lat - target.lat;
  const raw = Math.abs(lng - target.lng);
  const dlng = (raw > 180 ? 360 - raw : raw) * target.cos;
  return 111.2 * Math.sqrt(dlat * dlat + dlng * dlng);
}
/** 1500 points on the spot, 1000 at 1000 km, nothing beyond 3000 km. */
export function mapPoints(km: number): number {
  const p = 1500 - Math.floor(km / 2);
  return p > 0 ? p : 0;
}
export const isMapRound = (r: { kind: string }) => r.kind === 'map';

export function roundPoints(
  round: MatchRound,
  answer: MatchAnswer,
  seconds: number,
): number {
  if (round.kind === 'hot-cold') {
    if (!round.startedAt || !answer.submittedAt || !answer.guesses?.length || round.correct === null) return 0;
    const elapsed = answer.submittedAt.toMillis() - round.startedAt.toMillis();
    const guesses = answer.guesses;
    return elapsed >= 0 && elapsed <= seconds * 1000 && guesses.length <= 6 && guesses[guesses.length - 1] === round.correct
      ? DUEL_BASE - guesses.length : 0;
  }
  if (isMapRound(round)) {
    if (round.correct === null || !round.target || answer.lat == null || answer.lng == null || !round.startedAt || !answer.submittedAt) return 0;
    const elapsed = answer.submittedAt.toMillis() - round.startedAt.toMillis();
    if (elapsed < 0 || elapsed > seconds * 1000) return 0;
    return mapPoints(mapDistance(round.target, answer.lat, answer.lng));
  }
  if (
    round.correct === null ||
    answer.choice !== round.correct ||
    !round.startedAt ||
    !answer.submittedAt
  )
    return 0;
  const elapsed =
    Math.floor(answer.submittedAt.toMillis()) -
    Math.floor(round.startedAt.toMillis());
  if (elapsed < 0 || elapsed > seconds * 1000) return 0;
  return 1000 + Math.floor(500 * (1 - elapsed / (seconds * 1000)));
}
export function matchScoreboard(
  players: MatchPlayer[],
  rounds: MatchRound[],
  answers: Record<number, MatchAnswer[]>,
  seconds: number,
  livePoints: Record<number, Record<string, number>> = {},
): MatchScore[] {
  const rows = players
    .map((p) => {
      let score = 0,
        correct = 0,
        answered = 0,
        elapsed = 0;
      for (const round of rounds) {
        const live = livePoints[round.index]?.[p.uid];
        if (live !== undefined) {
          score += live;
          answered++;
          if (live > 0) correct++;
          continue;
        }
        if (round.correct === null) continue;
        const answer = answers[round.index]?.find((a) => a.uid === p.uid);
        if (!answer?.submittedAt || !round.startedAt) continue;
        const points = roundPoints(round, answer, seconds);
        score += points;
        answered++;
        if (points > 0) correct++;
        elapsed += Math.max(
          0,
          Math.min(
            seconds * 1000,
            Math.floor(answer.submittedAt.toMillis()) -
              Math.floor(round.startedAt.toMillis()),
          ),
        );
      }
      return {
        uid: p.uid,
        name: p.name,
        active: p.active,
        score,
        correct,
        answered,
        elapsed,
        rank: 0,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.correct - a.correct ||
        a.uid.localeCompare(b.uid),
    );
  let rank = 0;
  return rows.map((r, i) => {
    if (
      !i ||
      r.score !== rows[i - 1].score ||
      r.correct !== rows[i - 1].correct
    )
      rank = i + 1;
    return { ...r, rank };
  });
}
export function remainingSeconds(
  round: MatchRound | undefined,
  seconds: number,
  now = Date.now(),
): number {
  if (!round?.startedAt) return seconds;
  return Math.max(
    0,
    Math.min(
      seconds,
      Math.ceil((round.startedAt.toMillis() + seconds * 1000 - now) / 1000),
    ),
  );
}
/**
 * How far this phone's clock is ahead of the server, from server times seen the moment they arrive. Every sample is the
 * real difference plus the network delay (or the age of an old time), so the smallest one is closest. A difference
 * under two seconds can be just the network and is ignored.
 */
export function clockSkew(samples: number[]): number {
  const min = Math.min(...samples);
  return !Number.isFinite(min) || (min >= 0 && min < 2000) ? 0 : min;
}
export const questionText = (
  question: MatchQuestion | MatchRound,
  lang: Lang,
) => question.prompt[lang];

/** Co-op: adds the wrong options of every choice question in a shuffled order (one tip per player). */
export function withCoopTips(questions: MatchQuestion[], seed: string): MatchQuestion[] {
  return questions.map((q, i) =>
    q.kind === 'map' || q.kind === 'hot-cold' ? q : { ...q, eliminate: shuffle([0, 1, 2, 3].filter((o) => o !== q.correct), seeded(`coop:${seed}:${i}`)) },
  );
}

/** Co-op: the option this player may cross out (every player a different one, as far as there are tips). */
export function coopTip(round: Pick<MatchRound, 'eliminate'>, players: Pick<MatchPlayer, 'uid'>[], uid: string): number | null {
  const tips = round.eliminate;
  if (!tips?.length) return null;
  const order = players.map((p) => p.uid).sort();
  const i = order.indexOf(uid);
  return i < 0 ? null : tips[i % tips.length];
}

export type CoopMedal = 'gold' | 'silver' | 'bronze' | 'none';
export interface CoopResult { total: number; perAnswer: number; medal: CoopMedal; perfect: number }

/**
 * Co-op result: the team's points together, the average per possible answer (rounds × players) and the medal it
 * earns, plus the rounds that every active player got right.
 */
export function coopResult(scores: MatchScore[], rounds: number, livePoints: Record<number, Record<string, number>> = {}): CoopResult {
  const team = scores.filter((s) => s.active || s.answered > 0);
  const total = team.reduce((a, s) => a + s.score, 0);
  const slots = Math.max(1, rounds * Math.max(1, team.length));
  const perAnswer = Math.round(total / slots);
  const medal: CoopMedal = perAnswer >= 1000 ? 'gold' : perAnswer >= 700 ? 'silver' : perAnswer >= 400 ? 'bronze' : 'none';
  let perfect = 0;
  for (const pts of Object.values(livePoints)) if (team.length && team.every((s) => (pts[s.uid] ?? 0) > 0)) perfect++;
  return { total, perAnswer, medal, perfect };
}
