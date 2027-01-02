import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { review, type ItemStat, type AnswerInput } from '@/lib/srs';
import { dayKey } from '@/lib/random';
import { touchStreak, liveStreak as streakLive, type Streak } from '@/lib/streak';
import type { Difficulty } from '@/lib/xp';
import { mergeLevels, nextLevelResult, type LevelResult } from '@/lib/levels';
import type { Look } from '@/lib/cosmetics';
import { applyImport, mergeCities, mergeTravel, setTravel as withTravel, stripTravelDetails, type Travel, type TravelCities, type TravelImport, type TravelState } from '@/lib/travel';
import { addMixup, mergeMixups, mixupsFromHistory, type MixupSkill, type Mixups } from '@/lib/mixups';
import type { AtlasData } from '@/data/types';
import { answerDay, endTrip, mergeTrips, planTrip, seeLessons, type Trips } from '@/lib/trips';
import { START_CLUES, mergeCases, type CaseProgress } from '@/lib/detective';

export interface QuizMistake { key: string; prompt: string; given: string; expected: string }
export interface QuizRecord {
  id: string;
  mode: string;
  region: string;
  difficulty: Difficulty;
  gameMode: string;
  ts: number;
  day: string;
  questions: number;
  correct: number;
  score: number; // accuracy 0..1 (avg question score)
  points: number; // raw points (mode-specific, e.g. pinpoint points or countries named)
  xp: number;
  durationMs: number;
  mistakes: QuizMistake[];
  daily?: boolean;
}
/** One finished live multiplayer match, from your point of view. */
export interface MatchResult { code: string; ts: number; mode: string; rank: number; players: number; score: number; correct: number; rounds: number; coop?: boolean }
export interface DayActivity { xp: number; answers: number; correct: number; ms: number; quizzes: number; minutes: number }
export interface RecordEntry { value: number; ts: number }
export interface Goal { id: string; skill: 'cap' | 'flag' | 'loc' | 'shape'; region: string; createdDay: string; deadline: string; completedDay?: string }
/** `ms` is how long the run took (shared with friends to break ties on the same score); `pins` the points per pin of the Dagprik, on the days it was part of the challenge. */
export interface DailyResult { score: number; correct: number; total: number; xp: number; ts: number; ms?: number; pins?: number[] }
/** A finished Dagprik (lib/dagprik): points per pin and how long it took. */
export interface DagprikResult { pins: number[]; ts: number; ms?: number }
export interface LearnSession { id: string; minutes: number; startedAt: number; elapsedMs: number; answered: number; correct: number; region: string }

export interface ProgressData {
  version: number;
  xp: number;
  items: Record<string, ItemStat>;
  quizzes: QuizRecord[];
  activity: Record<string, DayActivity>;
  streak: Streak;
  records: Record<string, RecordEntry>;
  daily: Record<string, DailyResult>;
  achievements: Record<string, number>;
  mistakes: { key: string; ts: number }[];
  goals: Goal[];
  /** Ids of goals you removed, so another device (or the cloud copy) does not bring them back. */
  goalsRemoved?: string[];
  journey: Record<string, { best: number; done: boolean }>;
  /** Best result per quiz level (lib/levels). */
  levels: Record<string, LevelResult>;
  /** Chosen profile avatar, frame, banner, title and showcased badges (lib/cosmetics). */
  look?: Look;
  /** The most recent finished multiplayer matches (newest first). */
  matches?: MatchResult[];
  /** Guesses (country ids) in the daily hot/cold puzzle, per day (lib/hotcold). */
  puzzles?: Record<string, string[]>;
  /** Countries you really visited or want to visit (lib/travel). */
  travel?: Travel;
  /** Towns you visited (lib/travel, Google Maps Timeline import). Private, never shared with friends. */
  cities?: TravelCities;
  /** Whether friends may see your travel map (countries only); missing means yes. Synced, latest choice wins. */
  travelShare?: { on: boolean; ts: number };
  /** Whether friends may also see your towns (opt-in, off unless turned on). Synced, latest choice wins. */
  cityShare?: { on: boolean; ts: number };
  /** Detective cases per week (Monday), see lib/detective. */
  cases?: Record<string, CaseProgress>;
  /** Guesses (country ids) in the daily border-hop puzzle, per day (lib/hop). */
  hops?: Record<string, string[]>;
  /** Dagprik per day. */
  dagprik?: Record<string, DagprikResult>;
  /** Countries you mixed up, per pair (lib/mixups). Missing until the first one is counted: then the quiz history is used. */
  mixups?: Mixups;
  /** Trips you are getting ready for (lib/trips). Private, never shared with friends. */
  trips?: Trips;
  session: LearnSession | null;
  counters: Record<string, number>;
  updatedAt: number;
}

export interface ProgressActions {
  recordAnswer: (key: string, a: AnswerInput) => void;
  addXp: (xp: number) => void;
  finishQuiz: (r: QuizRecord) => { newRecord: boolean; previous: number | null };
  setRecord: (key: string, value: number, higherIsBetter?: boolean) => boolean;
  bumpCounter: (key: string, by?: number) => void;
  setDagprik: (day: string, r: DagprikResult) => void;
  setDaily: (day: string, r: DailyResult) => void;
  unlock: (ids: string[]) => void;
  addGoal: (g: Goal) => void;
  removeGoal: (id: string) => void;
  completeGoal: (id: string, day: string) => void;
  setJourney: (stage: string, score: number, passed: boolean) => void;
  /** Stores an attempt at a level; returns the stored result. */
  setLevel: (id: string, score: number, ms?: number, trail?: string) => LevelResult;
  setLook: (patch: Look) => void;
  /** Stores a finished multiplayer match once (by room code) and updates the multiplayer counters. */
  addMatch: (r: MatchResult) => void;
  setSession: (s: LearnSession | null) => void;
  /** Adds a guess to the daily hot/cold puzzle; `xp` > 0 when it solved the puzzle. */
  addPuzzleGuess: (day: string, id: string, xp: number) => void;
  /** Adds a guess to the daily border-hop puzzle; `xp` > 0 when it connected start and end. */
  addHopGuess: (day: string, id: string, xp: number, counters?: Record<string, number>) => void;
  /** XP and counters from a game outside the quizzes (world puzzle); counts as activity for the streak. */
  addGameResult: (xp: number, counters?: Record<string, number>) => void;
  setTravel: (id: string, s: TravelState) => void;
  /** Adds the countries and towns chosen in a Google Maps Timeline import. */
  importTravel: (imp: TravelImport) => void;
  /** Removes a town from your travels. */
  removeCity: (id: string) => void;
  /** Forgets the day counts and years from Timeline imports (keeps the places). */
  clearTravelDetails: () => void;
  /** Share your travel map (countries) with friends, or not. */
  setTravelShare: (on: boolean) => void;
  /** Share your towns with friends too, or not. */
  setCityShare: (on: boolean) => void;
  /** Opens one more clue at a stop of the detective case. */
  caseClue: (week: string, stop: number, max: number) => void;
  /** A guess at a stop of the detective case; `xp` > 0 when it solved the stop. */
  caseGuess: (week: string, stop: number, id: string, xp: number) => void;
  /** A wrong answer named another country: counts the pair. */
  addMixup: (atlas: AtlasData, key: string, skill: MixupSkill) => void;
  /** You passed a practice round with this pair. */
  passMixup: (atlas: AtlasData, key: string) => void;
  /** Plans a trip, or changes its departure day. */
  planTrip: (id: string, day: string) => void;
  /** Takes a trip off the list: cancelled, or you have been. */
  endTrip: (id: string) => void;
  seeLessons: (id: string, lessons: string[]) => void;
  /** Answers the question of the day of a trip, once a day. */
  answerTripDay: (id: string, right: boolean) => void;
  addMinutes: (minutes: number) => void;
  clearMistake: (key: string) => void;
  replace: (data: ProgressData) => void;
  reset: () => void;
}

export const emptyProgress = (): ProgressData => ({
  version: 1, xp: 0, items: {}, quizzes: [], activity: {}, streak: { current: 0, best: 0, lastDay: null }, records: {}, daily: {},
  achievements: {}, mistakes: [], goals: [], journey: {}, levels: {}, session: null, counters: {}, updatedAt: 0,
});

/** Optional parts that `replace` and `reset` must clear too (zustand merges state, so a missing key would survive,
 * and the next account on the device would see the previous one's travels). */
const OPTIONAL_CLEARED: Partial<ProgressData> = { look: undefined, matches: undefined, puzzles: undefined, travel: undefined, cities: undefined, travelShare: undefined, cityShare: undefined, cases: undefined, hops: undefined, dagprik: undefined, mixups: undefined, trips: undefined, goalsRemoved: undefined };

const emptyDay = (): DayActivity => ({ xp: 0, answers: 0, correct: 0, ms: 0, quizzes: 0, minutes: 0 });


export const useProgress = create<ProgressData & ProgressActions>()(
  persist(
    (set, get) => ({
      ...emptyProgress(),
      recordAnswer: (key, a) => set((s) => {
        const today = dayKey();
        const d = { ...(s.activity[today] || emptyDay()) };
        d.answers += 1;
        if (a.score >= 0.999) d.correct += 1;
        d.ms += Math.min(a.ms, 120000);
        let mistakes = s.mistakes;
        if (a.score < 0.5) mistakes = [{ key, ts: Date.now() }, ...s.mistakes.filter((m) => m.key !== key)].slice(0, 150);
        else if (a.score >= 0.999) mistakes = s.mistakes.filter((m) => m.key !== key);
        return { items: { ...s.items, [key]: review(s.items[key], a) }, activity: { ...s.activity, [today]: d }, streak: touchStreak(s.streak, today), mistakes, updatedAt: Date.now() };
      }),
      addXp: (xp) => set((s) => {
        const today = dayKey();
        const d = { ...(s.activity[today] || emptyDay()) };
        d.xp += xp;
        return { xp: s.xp + xp, activity: { ...s.activity, [today]: d }, updatedAt: Date.now() };
      }),
      finishQuiz: (r) => {
        const s = get();
        const recKey = recordKey(r.mode, r.region, r.difficulty, r.gameMode);
        const prev = s.records[recKey]?.value ?? null;
        const value = r.points;
        // practice rounds (with hints) never count as records
        const newRecord = r.gameMode !== 'practice' && r.questions > 0 && value > 0 && (prev === null || value > prev);
        const today = r.day;
        const d = { ...(s.activity[today] || emptyDay()) };
        d.quizzes += 1;
        d.minutes += r.durationMs / 60000;
        set({
          quizzes: [r, ...s.quizzes].slice(0, 300),
          records: newRecord ? { ...s.records, [recKey]: { value, ts: r.ts } } : s.records,
          activity: { ...s.activity, [today]: d },
          streak: touchStreak(s.streak, today),
          counters: { ...s.counters, quizzes: (s.counters.quizzes || 0) + 1, [`mode:${r.mode}`]: (s.counters[`mode:${r.mode}`] || 0) + 1, perfect: (s.counters.perfect || 0) + (r.score >= 0.999 && r.questions >= 5 ? 1 : 0), ...hourCounter(s.counters, r.ts) },
          updatedAt: Date.now(),
        });
        return { newRecord: newRecord && prev !== null, previous: prev };
      },
      setRecord: (key, value, higher = true) => {
        const prev = get().records[key]?.value;
        const better = prev === undefined || (higher ? value > prev : value < prev);
        if (better) set((s) => ({ records: { ...s.records, [key]: { value, ts: Date.now() } }, updatedAt: Date.now() }));
        return better && prev !== undefined;
      },
      bumpCounter: (key, by = 1) => set((s) => ({ counters: { ...s.counters, [key]: (s.counters[key] || 0) + by }, updatedAt: Date.now() })),
      setDagprik: (day, r) => set((s) => (s.dagprik?.[day] ? {} : { dagprik: { ...(s.dagprik ?? {}), [day]: r }, updatedAt: Date.now() })),
      setDaily: (day, r) => set((s) => ({ daily: { ...s.daily, [day]: r }, updatedAt: Date.now() })),
      unlock: (ids) => set((s) => {
        const a = { ...s.achievements };
        for (const id of ids) if (!a[id]) a[id] = Date.now();
        return { achievements: a, updatedAt: Date.now() };
      }),
      addGoal: (g) => set((s) => ({ goals: [...s.goals, g], updatedAt: Date.now() })),
      removeGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id), goalsRemoved: [...(s.goalsRemoved ?? []), id].slice(-100), updatedAt: Date.now() })),
      completeGoal: (id, day) => set((s) => ({ goals: s.goals.map((g) => (g.id === id ? { ...g, completedDay: day } : g)), updatedAt: Date.now() })),
      setLevel: (id, score, ms, trail) => {
        const result = nextLevelResult(get().levels?.[id], score, Date.now(), ms, trail, id);
        set((s) => ({ levels: { ...(s.levels ?? {}), [id]: result }, updatedAt: Date.now() }));
        return result;
      },
      setLook: (patch) => set((s) => ({ look: { ...(s.look ?? {}), ...patch }, updatedAt: Date.now() })),
      addMatch: (r) => set((s) => {
        if ((s.matches ?? []).some((m) => m.code === r.code)) return {};
        const c = { ...s.counters };
        c['mp:played'] = (c['mp:played'] || 0) + 1;
        if (r.coop) c['mp:coop'] = (c['mp:coop'] || 0) + 1;
        else if (r.mode !== 'hot-cold' || r.correct > 0) {
          if (r.rank === 1 && r.players >= 2) {
            c['mp:wins'] = (c['mp:wins'] || 0) + 1;
            if (r.mode === 'hot-cold') c['mp:duelWins'] = (c['mp:duelWins'] || 0) + 1;
          }
          if (r.rank <= 3 && r.players >= 2) c['mp:podium'] = (c['mp:podium'] || 0) + 1;
        }
        return { matches: [r, ...(s.matches ?? [])].slice(0, 30), counters: c, updatedAt: Date.now() };
      }),
      setJourney: (stage, score, passed) => set((s) => {
        const cur = s.journey[stage];
        return { journey: { ...s.journey, [stage]: { best: Math.max(cur?.best ?? 0, score), done: !!cur?.done || passed } }, updatedAt: Date.now() };
      }),
      setSession: (session) => set({ session, updatedAt: Date.now() }),
      addPuzzleGuess: (day, id, xp) => set((s) => {
        const cur = s.puzzles?.[day] ?? [];
        if (cur.includes(id)) return {};
        const puzzles = Object.fromEntries(Object.entries({ ...(s.puzzles ?? {}), [day]: [...cur, id] }).sort(([a], [b]) => b.localeCompare(a)).slice(0, 60));
        if (!xp) return { puzzles, updatedAt: Date.now() };
        const d = { ...(s.activity[day] || emptyDay()) };
        d.xp += xp;
        return {
          puzzles, xp: s.xp + xp, activity: { ...s.activity, [day]: d }, streak: touchStreak(s.streak, day),
          counters: {
            ...s.counters, 'hotcold:solved': (s.counters['hotcold:solved'] || 0) + 1,
            // solved in at most three guesses, or with the very first guess
            ...(cur.length < 3 ? { 'hotcold:quick': (s.counters['hotcold:quick'] || 0) + 1 } : {}),
            ...(cur.length === 0 ? { 'hotcold:ace': (s.counters['hotcold:ace'] || 0) + 1 } : {}),
          },
          updatedAt: Date.now(),
        };
      }),
      addHopGuess: (day, id, xp, counters = {}) => set((s) => {
        const cur = s.hops?.[day] ?? [];
        if (cur.includes(id)) return {};
        const hops = Object.fromEntries(Object.entries({ ...(s.hops ?? {}), [day]: [...cur, id] }).sort(([a], [b]) => b.localeCompare(a)).slice(0, 60));
        if (!xp) return { hops, updatedAt: Date.now() };
        const d = { ...(s.activity[day] || emptyDay()) };
        d.xp += xp;
        const c = { ...s.counters };
        for (const [k, v] of Object.entries(counters)) c[k] = (c[k] || 0) + v;
        return { hops, xp: s.xp + xp, activity: { ...s.activity, [day]: d }, streak: touchStreak(s.streak, day), counters: c, updatedAt: Date.now() };
      }),
      addGameResult: (xp, counters = {}) => set((s) => {
        const today = dayKey();
        const d = { ...(s.activity[today] || emptyDay()) };
        d.xp += xp;
        const c = { ...s.counters };
        for (const [k, v] of Object.entries(counters)) c[k] = (c[k] || 0) + v;
        return { xp: s.xp + xp, activity: { ...s.activity, [today]: d }, streak: touchStreak(s.streak, today), counters: c, updatedAt: Date.now() };
      }),
      setTravel: (id, st) => set((s) => ({ travel: withTravel(s.travel, id, st), updatedAt: Date.now() })),
      importTravel: (imp) => set((s) => ({ ...applyImport(s.travel, s.cities, imp), updatedAt: Date.now() })),
      removeCity: (id) => set((s) => (s.cities?.[id] ? { cities: { ...s.cities, [id]: { ...s.cities[id], s: 'none', ts: Date.now(), d: undefined, y0: undefined, y1: undefined } }, updatedAt: Date.now() } : {})),
      clearTravelDetails: () => set((s) => ({ ...stripTravelDetails(s.travel, s.cities), updatedAt: Date.now() })),
      setTravelShare: (on) => set({ travelShare: { on, ts: Date.now() }, updatedAt: Date.now() }),
      setCityShare: (on) => set({ cityShare: { on, ts: Date.now() }, updatedAt: Date.now() }),
      caseClue: (week, stop, max) => set((s) => {
        const cur = s.cases?.[week] ?? { stops: [] };
        const stops = cur.stops.slice();
        const sp = stops[stop] ?? { clues: START_CLUES, guesses: [] };
        if (sp.clues >= max) return {};
        stops[stop] = { ...sp, clues: sp.clues + 1 };
        return { cases: trimCases({ ...(s.cases ?? {}), [week]: { stops } }), updatedAt: Date.now() };
      }),
      caseGuess: (week, stop, id, xp) => set((s) => {
        const cur = s.cases?.[week] ?? { stops: [] };
        const stops = cur.stops.slice();
        const sp = stops[stop] ?? { clues: START_CLUES, guesses: [] };
        if (sp.guesses.includes(id)) return {};
        stops[stop] = { ...sp, guesses: [...sp.guesses, id] };
        const cases = trimCases({ ...(s.cases ?? {}), [week]: { stops } });
        if (!xp) return { cases, updatedAt: Date.now() };
        const today = dayKey();
        const d = { ...(s.activity[today] || emptyDay()) };
        d.xp += xp;
        return { cases, xp: s.xp + xp, activity: { ...s.activity, [today]: d }, streak: touchStreak(s.streak, today), counters: { ...s.counters, 'detective:stops': (s.counters['detective:stops'] || 0) + 1 }, updatedAt: Date.now() };
      }),
      addMixup: (atlas, key, skill) => set((s) => ({ mixups: addMixup(s.mixups ?? mixupsFromHistory(atlas, s.quizzes), key, skill, Date.now()), updatedAt: Date.now() })),
      passMixup: (atlas, key) => set((s) => {
        const all = s.mixups ?? mixupsFromHistory(atlas, s.quizzes);
        // practising a well-known trap you never fell for leaves nothing to tick off
        return all[key] ? { mixups: { ...all, [key]: { ...all[key], ok: Date.now() } }, updatedAt: Date.now() } : {};
      }),
      planTrip: (id, day) => set((s) => ({ trips: planTrip(s.trips, id, day, dayKey()), updatedAt: Date.now() })),
      endTrip: (id) => set((s) => ({ trips: endTrip(s.trips, id), updatedAt: Date.now() })),
      seeLessons: (id, lessons) => set((s) => { const trips = seeLessons(s.trips, id, lessons); return trips ? { trips, updatedAt: Date.now() } : {}; }),
      answerTripDay: (id, right) => {
        const trips = answerDay(get().trips, id, dayKey(), right);
        if (!trips) return;
        set({ trips });
        get().addGameResult(right ? 10 : 2, right ? { 'prep:right': 1 } : {});
      },
      addMinutes: (minutes) => set((s) => {
        const today = dayKey();
        const d = { ...(s.activity[today] || emptyDay()) };
        d.minutes += minutes;
        return { activity: { ...s.activity, [today]: d } };
      }),
      clearMistake: (key) => set((s) => ({ mistakes: s.mistakes.filter((m) => m.key !== key) })),
      replace: (data) => set({ ...emptyProgress(), ...OPTIONAL_CLEARED, ...data }),
      reset: () => {
        // half-played quizzes, a world trip under way and tips you hid belong to the progress that is wiped
        try { localStorage.removeItem('geoatlas-quiz-resume'); localStorage.removeItem('geoatlas-game-resume'); localStorage.removeItem('geoatlas-trip80'); localStorage.removeItem('geoatlas-tips-hidden'); } catch { /* ignore */ }
        set({ ...emptyProgress(), ...OPTIONAL_CLEARED, updatedAt: Date.now() });
      },
    }),
    { name: 'geoatlas-progress', version: 1 },
  ),
);

export function progressSnapshot(): ProgressData {
  const s = useProgress.getState();
  const { version, xp, items, quizzes, activity, streak, records, daily, achievements, mistakes, goals, goalsRemoved, journey, levels, look, matches, puzzles, travel, cities, travelShare, cityShare, cases, hops, dagprik, mixups, trips, session, counters, updatedAt } = s;
  return {
    version, xp, items, quizzes, activity, streak, records, daily, achievements, mistakes, goals, journey, levels: levels ?? {}, ...(goalsRemoved?.length ? { goalsRemoved } : {}), ...(look ? { look } : {}),
    ...(matches?.length ? { matches } : {}), ...(puzzles && Object.keys(puzzles).length ? { puzzles } : {}),
    ...(travel && Object.keys(travel).length ? { travel } : {}), ...(cities && Object.keys(cities).length ? { cities } : {}), ...(travelShare ? { travelShare } : {}), ...(cityShare ? { cityShare } : {}), ...(cases && Object.keys(cases).length ? { cases } : {}), ...(hops && Object.keys(hops).length ? { hops } : {}), ...(dagprik && Object.keys(dagprik).length ? { dagprik } : {}), ...(mixups ? { mixups } : {}), ...(trips && Object.keys(trips).length ? { trips } : {}), session, counters, updatedAt,
  };
}

/** Current streak as displayed: 0 once more days were missed than there are streak freezes. */
export function liveStreak(st: ProgressData['streak'], today = dayKey()): number {
  return streakLive(st, today);
}

/** Merge two progress datasets (e.g. local guest progress into an account). Keeps the richest data per item. */
export function mergeProgress(a: ProgressData, b: ProgressData): ProgressData {
  const items: Record<string, ItemStat> = { ...a.items };
  for (const [k, v] of Object.entries(b.items)) {
    const cur = items[k];
    items[k] = !cur || v.n > cur.n || (v.n === cur.n && v.last > cur.last) ? v : cur;
  }
  const activity: Record<string, DayActivity> = { ...a.activity };
  for (const [k, v] of Object.entries(b.activity)) {
    const cur = activity[k];
    activity[k] = cur ? { xp: Math.max(cur.xp, v.xp), answers: Math.max(cur.answers, v.answers), correct: Math.max(cur.correct, v.correct), ms: Math.max(cur.ms, v.ms), quizzes: Math.max(cur.quizzes, v.quizzes), minutes: Math.max(cur.minutes, v.minutes) } : v;
  }
  // The same quiz can come back from the cloud copy with its mistakes trimmed (compactForSync): keep the fullest copy.
  const quizMap = new Map<string, QuizRecord>();
  for (const q of [...a.quizzes, ...b.quizzes]) {
    const cur = quizMap.get(q.id);
    if (!cur || q.mistakes.length > cur.mistakes.length) quizMap.set(q.id, q);
  }
  const records: Record<string, RecordEntry> = { ...a.records };
  for (const [k, v] of Object.entries(b.records)) if (!records[k] || (lowerIsBetter(k) ? v.value < records[k].value : v.value > records[k].value)) records[k] = v;
  const counters: Record<string, number> = { ...a.counters };
  for (const [k, v] of Object.entries(b.counters)) counters[k] = Math.max(counters[k] || 0, v);
  const goalsRemoved = [...new Set([...(a.goalsRemoved ?? []), ...(b.goalsRemoved ?? [])])].slice(-100);
  const goals = new Map<string, Goal>();
  for (const g of [...a.goals, ...b.goals]) {
    // completed on one device stays completed
    if (!goalsRemoved.includes(g.id)) goals.set(g.id, { ...g, ...(g.completedDay ?? goals.get(g.id)?.completedDay ? { completedDay: g.completedDay ?? goals.get(g.id)?.completedDay } : {}) });
  }
  // The daily challenge counts once: the first result of a day stays, also when a second device played it offline.
  const daily = mergeFirst(a.daily, b.daily);
  // A mistake that was answered correctly later (on the other device) is corrected and does not come back.
  const corrected = (m: { key: string; ts: number }) => { const s = items[m.key]; return !!s && s.last > m.ts && (s.hist[s.hist.length - 1] ?? 0) >= 0.999; };
  const mistakes = new Map<string, { key: string; ts: number }>();
  for (const m of [...a.mistakes, ...b.mistakes]) if (!corrected(m) && m.ts > (mistakes.get(m.key)?.ts ?? -1)) mistakes.set(m.key, m);
  const journey = { ...a.journey };
  for (const [k, v] of Object.entries(b.journey)) journey[k] = { best: Math.max(journey[k]?.best ?? 0, v.best), done: !!journey[k]?.done || v.done };
  const streakA = a.streak, streakB = b.streak;
  const streak = (streakA.lastDay ?? '') >= (streakB.lastDay ?? '') ? { ...streakA, best: Math.max(streakA.best, streakB.best) } : { ...streakB, best: Math.max(streakA.best, streakB.best) };
  return {
    version: 1,
    xp: Math.max(a.xp, b.xp),
    items, activity, records, counters, journey, streak, levels: mergeLevels(a.levels, b.levels),
    quizzes: [...quizMap.values()].sort((x, y) => y.ts - x.ts).slice(0, 300),
    daily,
    achievements: Object.fromEntries([...new Set([...Object.keys(a.achievements), ...Object.keys(b.achievements)])].map((k) => [k, Math.min(a.achievements[k] ?? Infinity, b.achievements[k] ?? Infinity)])),
    mistakes: [...mistakes.values()].sort((x, y) => y.ts - x.ts).slice(0, 150),
    goals: [...goals.values()],
    ...(goalsRemoved.length ? { goalsRemoved } : {}),
    ...(a.look || b.look ? { look: a.updatedAt >= b.updatedAt ? (a.look ?? b.look) : (b.look ?? a.look) } : {}),
    ...(a.matches?.length || b.matches?.length ? { matches: [...new Map([...(a.matches ?? []), ...(b.matches ?? [])].map((m) => [m.code, m])).values()].sort((x, y) => y.ts - x.ts).slice(0, 30) } : {}),
    ...(a.puzzles || b.puzzles ? { puzzles: mergePuzzles(a.puzzles ?? {}, b.puzzles ?? {}) } : {}),
    ...(a.travel || b.travel ? { travel: mergeTravel(a.travel, b.travel) } : {}),
    ...(a.cities || b.cities ? { cities: mergeCities(a.cities, b.cities) } : {}),
    ...(a.travelShare || b.travelShare ? { travelShare: (a.travelShare?.ts ?? 0) >= (b.travelShare?.ts ?? 0) ? a.travelShare : b.travelShare } : {}),
    ...(a.cityShare || b.cityShare ? { cityShare: (a.cityShare?.ts ?? 0) >= (b.cityShare?.ts ?? 0) ? a.cityShare : b.cityShare } : {}),
    ...(a.cases || b.cases ? { cases: mergeCases(a.cases, b.cases) } : {}),
    ...(a.hops || b.hops ? { hops: mergePuzzles(a.hops ?? {}, b.hops ?? {}) } : {}),
    ...(a.dagprik || b.dagprik ? { dagprik: mergeFirst(a.dagprik ?? {}, b.dagprik ?? {}) } : {}),
    ...(a.mixups || b.mixups ? { mixups: mergeMixups(a.mixups, b.mixups) } : {}),
    ...(a.trips || b.trips ? { trips: mergeTrips(a.trips, b.trips) } : {}),
    // the most recently used side knows whether a learning session is still open; otherwise a finished one came back
    session: (a.updatedAt >= b.updatedAt ? a : b).session,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}

/**
 * Smaller copy of the progress for cloud sync (one Firestore document, max ~900 KB by our rules):
 * rounds numbers, keeps the 150 most recent quizzes and only the mistakes of the 20 most recent.
 * Local progress on the device is never trimmed.
 */
export function compactForSync(p: ProgressData, maxBytes = 850_000): string {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const items: ProgressData['items'] = {};
  for (const [k, v] of Object.entries(p.items)) items[k] = { ...v, ef: r2(v.ef), iv: r2(v.iv), hist: v.hist.map(r2) };
  let keep = 150;
  for (;;) {
    const quizzes = p.quizzes.slice(0, keep).map((q, i) => (i < 20 ? q : { ...q, mistakes: [] }));
    const json = JSON.stringify({ ...p, items, quizzes, mistakes: p.mistakes.slice(0, 100) });
    if (json.length <= maxBytes || keep === 0) return json;
    keep = Math.floor(keep / 2);
  }
}

/** Quizzes finished late at night (23:00-04:00) or early in the morning (05:00-07:00), for profile cosmetics. */
function hourCounter(c: Record<string, number>, ts: number): Record<string, number> {
  const h = new Date(ts).getHours();
  const key = h >= 23 || h < 4 ? 'quiz:night' : h >= 5 && h < 7 ? 'quiz:early' : null;
  return key ? { [key]: (c[key] || 0) + 1 } : {};
}

/** Records where a lower value is better: the times of the world puzzle (its stars are higher-is-better). */
const lowerIsBetter = (key: string) => key.startsWith('puzzle:') && !key.endsWith(':stars');

/** Record bucket for a quiz; "beat your record" competes with normal play. */
export function recordKey(mode: string, region: string, difficulty: string, gameMode: string): string {
  return `quiz:${mode}:${region}:${difficulty}:${gameMode === 'record' ? 'normal' : gameMode}`;
}

/** Keeps the detective cases of the 26 most recent weeks. */
function trimCases(c: Record<string, CaseProgress>): Record<string, CaseProgress> {
  return Object.fromEntries(Object.entries(c).sort(([a], [b]) => b.localeCompare(a)).slice(0, 26));
}

/** Per day the longer list of guesses (a puzzle is played on one device at a time). */
/** What counts once a day: the first result stays. */
function mergeFirst<R extends { ts: number }>(a: Record<string, R>, b: Record<string, R>): Record<string, R> {
  const out = { ...a };
  for (const [day, r] of Object.entries(b)) if (!out[day] || r.ts < out[day].ts) out[day] = r;
  return out;
}
function mergePuzzles(a: Record<string, string[]>, b: Record<string, string[]>): Record<string, string[]> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.length > out[k].length) out[k] = v;
  return out;
}
