/**
 * "Voor jou": what is worth doing next. `unfinished` lists what you left halfway, `ideas` picks from your own results:
 * a level you only just missed, the next level of a quiz you play, a star that is one answer away, countries you mix
 * up, the next boss, a badge within reach, and quizzes you never tried. Every suggestion says why it is there.
 */
import type { AtlasData } from '@/data/types';
import type { T } from '@/i18n';
import type { ProgressData } from '@/state/progress';
import { ACHIEVEMENTS, type AchCategory } from '@/lib/achievements';
import { BOSSES, bossById, bossConfig, bossDefeated, bossUnlocked } from '@/lib/bosses';
import { challengeQuiz, challengeUrl } from '@/lib/challenge';
import { STOPS, caseFor, caseWeek, currentStop } from '@/lib/detective';
import { flagMinuteBest } from '@/lib/flagGames';
import { JOURNEY, stageUnlocked, stageUrl } from '@/lib/journey';
import { LEVEL_MODES, currentLevel, levelById, levelConfig, levelNeeds, levelsFor, modeStars, starSteps, type LevelDef, type LevelMode } from '@/lib/levels';
import { LEVEL_GAMES, currentGameLevel, gameLevelUrl, gameLevels, gameStars } from '@/lib/gameLevels';
import { mixupList, mixupsFromHistory, pairOf } from '@/lib/mixups';
import { QUIZ_GROUPS } from '@/lib/quiz/groups';
import { RESUME_DAYS, listResumes, resumeKey, type ResumeSnapshot } from '@/lib/quiz/resume';
import { MODE_META, type QuizConfig, type QuizModeId } from '@/lib/quiz/types';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { dayKey, pick, seeded } from '@/lib/random';
import { DAY } from '@/lib/srs';
import { recommendQuiz } from '@/lib/stats';
import { travelQuizIds } from '@/lib/travel';
import { listGames, openGame } from '@/lib/gameResume';
import { TRIP_BEST, TRIP_DAYS, loadTrip, tripAt, tripUsed } from '@/lib/worldTrip';

export type RecKind = 'resume' | 'almost' | 'next' | 'star' | 'comeback' | 'mixup' | 'boss' | 'badge' | 'journey' | 'new' | 'record' | 'travel' | 'weak';
export interface Rec {
  /** What the suggestion is about; hiding it is remembered by this id. */
  id: string;
  kind: RecKind;
  to: string;
  /** Name of an icon in components/Icon. */
  icon: string;
  title: string;
  /** Why this is suggested. */
  text: string;
  /** How far you are, 0..1. */
  progress?: number;
  /** Quiz type it belongs to: one page of ideas never holds the same one twice. */
  mode?: QuizModeId;
  /** When you last touched it: something you hid comes back once you played on. */
  ts?: number;
}
interface Scored extends Rec { score: number }

// ------------------------------------------------------------------------------------------------ hiding
/** Also cleared by `reset` in state/progress. */
export const HIDDEN_STORE = 'geoatlas-tips-hidden';
const HIDE_MS = 7 * DAY;
export function hiddenTips(now = Date.now()): Record<string, number> {
  try {
    const all = JSON.parse(localStorage.getItem(HIDDEN_STORE) || '{}') as Record<string, number>;
    return Object.fromEntries(Object.entries(all ?? {}).filter(([, ts]) => now - ts < HIDE_MS));
  } catch { return {}; }
}
/** "Niet nu": the suggestion stays away for a week. Nothing you played is thrown away. */
export function hideTip(id: string, now = Date.now()) {
  try { localStorage.setItem(HIDDEN_STORE, JSON.stringify({ ...hiddenTips(now), [id]: now })); } catch { /* storage full or unavailable */ }
}
const visible = (hidden: Record<string, number>) => (r: Rec) => !(hidden[r.id] && hidden[r.id] >= (r.ts ?? 0));

// -------------------------------------------------------------------------------------------- unfinished
/** The link that opens exactly this saved quiz again, or null when it can't be continued from here. */
function resumeLink(s: ResumeSnapshot, today: string): string | null {
  const { cfg } = s;
  // the daily quizzes only count on their own day; an attack in Verover de wereld is continued in the game itself
  if (cfg.daily) return cfg.daily === today ? '/daily' : null;
  if (cfg.dagprik) return cfg.dagprik === today ? '/dagprik' : null;
  if (cfg.conquest) return null;
  let to: string;
  if (cfg.challenge && cfg.seed) to = challengeUrl({ id: cfg.challenge, quiz: challengeQuiz(cfg, cfg.seed) });
  else {
    // the settings as they were chosen: the saved ones can hold a seed and flags to avoid that were added at the start
    let given = cfg;
    if (s.key.startsWith('quiz:')) try { given = JSON.parse(s.key.slice(5)) as QuizConfig; } catch { return null; }
    to = quizUrl(given);
  }
  const opened = configFromParams(new URLSearchParams(to.slice(to.indexOf('?') + 1)));
  return opened && resumeKey(opened) === s.key ? to : null;
}

const levelName = (tx: T, d: LevelDef) => `${tx.t(`mode.${d.mode}.name` as never)} · ${tx.t('levels.level', { n: d.n })}`;
const placeOf = (tx: T, d: LevelDef) => `${tx.t(`region.${d.region}` as never)}, ${tx.t(`diff.${d.tier}` as never).toLowerCase()}`;
function quizName(tx: T, cfg: QuizConfig): string {
  const { t } = tx;
  if (cfg.daily) return t('nav.daily');
  if (cfg.dagprik) return t('dagprik.title');
  if (cfg.boss) return t(`boss.${cfg.boss}` as never);
  if (cfg.event) return t(`event.${cfg.event.split(':')[0]}` as never);
  const def = levelById(cfg.level);
  if (def) return levelName(tx, def);
  if (cfg.gameMode === 'review') return t('review.title');
  return `${t(`mode.${cfg.mode}.name` as never)} · ${t(`region.${cfg.region}` as never)}`;
}
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const iconOf = (mode: QuizModeId) => (mode === 'learn' ? 'Brain' : MODE_META[mode]?.icon ?? 'Star');

/** Everything you left halfway, the most recent first. */
export function unfinished(p: ProgressData, atlas: AtlasData, tx: T, now = Date.now(), hidden = hiddenTips(now)): Rec[] {
  const { t } = tx;
  const today = dayKey(new Date(now));
  const out: Rec[] = [];
  for (const s of listResumes(now)) {
    const to = resumeLink(s, today);
    if (!to || !s.done.length || (s.cfg.daily && p.daily[today]) || (s.cfg.dagprik && p.dagprik?.[today])) continue;
    const boss = bossById(s.cfg.boss);
    const n = s.done.length, total = s.cfg.count;
    const days = Math.ceil((s.ts + RESUME_DAYS * DAY - now) / DAY);
    const text = boss ? t('tips.resumeBoss', { hp: s.bossHp, max: boss.hp }) : n >= total ? t('tips.resumeDone') : t('tips.resume', { n: n + 1, total });
    out.push({
      id: `resume:${s.key}`, kind: 'resume', to, mode: s.cfg.mode, ts: s.ts, icon: boss ? boss.icon : s.cfg.daily ? 'CalendarCheck' : s.cfg.dagprik ? 'MapPin' : iconOf(s.cfg.mode), title: quizName(tx, s.cfg),
      // a daily quiz ends today anyway
      text: days <= 2 && !s.cfg.daily && !s.cfg.dagprik ? `${text} ${days <= 1 ? t('tips.lastDay') : t('tips.daysLeft', { n: days })}` : text,
      progress: boss ? 1 - s.bossHp / boss.hp : Math.min(1, n / total),
    });
  }
  for (const s of listGames(now)) {
    const g = openGame(s.key);
    if (!g) continue;
    const n = s.given.length, total = s.round.length, text = t('tips.resume', { n: n + 1, total });
    const days = Math.ceil((s.ts + RESUME_DAYS * DAY - now) / DAY);
    // what you chose in free play: for Provincies en staten a country, for the others the kind of round
    const what = g.level ? t('levels.level', { n: g.level.n }) : g.game.game === 'regions' ? tx.name(atlas.byId.get(g.free[0])) : t(`${({ draw: 'draw.level', history: 'history.game', 'old-flags': 'oldflags.game' } as const)[g.game.game]}.${g.free[0]}` as never);
    out.push({
      id: `resume:${s.key}`, kind: 'resume', to: g.to, ts: s.ts, icon: g.game.icon, title: `${t(g.game.title)} · ${what}`,
      text: days <= 2 ? `${text} ${days <= 1 ? t('tips.lastDay') : t('tips.daysLeft', { n: days })}` : text, progress: n / total,
    });
  }
  const trip = loadTrip(atlas);
  if (trip?.legs.length) {
    out.push({
      id: `trip:${trip.seed}`, kind: 'resume', to: '/world-trip', icon: 'Earth', title: t('trip80.title'),
      text: t('trip80.resumeText', { country: tx.name(atlas.byId.get(tripAt(trip))), n: TRIP_DAYS - tripUsed(trip) }), progress: tripUsed(trip) / TRIP_DAYS,
    });
  }
  const week = caseWeek(today);
  const started = p.cases?.[week];
  if (started) {
    const stop = currentStop(caseFor(atlas, week), started);
    if (stop < STOPS) out.push({ id: `case:${week}`, kind: 'resume', to: '/detective', icon: 'Search', title: t('detective.title'), text: t('tips.case', { n: stop + 1, total: STOPS }), progress: stop / STOPS });
  }
  return out.filter(visible(hidden)).sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
}

// ------------------------------------------------------------------------------------------------- ideas
/** Games with a page of their own, and how to tell that you never played them. */
const GAMES: { to: string; icon: string; title: string; text: string; played: (p: ProgressData) => boolean }[] = [
  { to: '/world-trip', icon: 'Earth', title: 'trip80.title', text: 'games.trip80', played: (p) => p.records[TRIP_BEST] !== undefined || !!p.counters['trip80:won'] },
  { to: '/puzzle', icon: 'Puzzle', title: 'puzzle.title', text: 'games.puzzle', played: (p) => !!p.counters['puzzle:done'] },
  { to: '/lines', icon: 'Route', title: 'lines.title', text: 'games.lines', played: (p) => !!p.counters['lines:done'] },
  { to: '/flag-draw', icon: 'Palette', title: 'flagdraw.title', text: 'games.flag', played: (p) => !!p.counters['flagdraw:rounds'] },
  { to: '/old-flags', icon: 'Flag', title: 'oldflags.title', text: 'games.oldflags', played: (p) => !!p.counters['oldflags:rounds'] },
  { to: '/regions', icon: 'MapPinned', title: 'regions.title', text: 'regions.card', played: (p) => !!p.counters['regions:rounds'] },
  { to: '/draw-country', icon: 'PencilLine', title: 'draw.title', text: 'games.draw', played: (p) => !!p.counters['draw:rounds'] },
  { to: '/time-travel', icon: 'Hourglass', title: 'history.title', text: 'games.history', played: (p) => !!p.counters['history:rounds'] },
];
/** Where you can work on a badge; the others open the list of badges. */
const BADGE_PAGE: Partial<Record<AchCategory, string>> = {
  levels: '/quizzes', bosses: '/quizzes', quiz: '/quizzes', puzzle: '/puzzle', detective: '/detective', dagprik: '/dagprik', mixups: '/mixups', trip: '/world-trip', travel: '/travels', party: '/party', regions: '/regions', draw: '/draw-country', history: '/time-travel', prep: '/travels',
};
const COMEBACK_DAYS = 14;
/** At most this many suggestions of one kind, so the other kinds get their turn. */
const PER_KIND = 4;
export const IDEAS_PAGE = 3;

/**
 * All ideas, the best first. They are dealt so that the ones next to each other differ in kind and in quiz type; the
 * order changes a little every day.
 */
export function ideas(p: ProgressData, atlas: AtlasData, tx: T, now = Date.now(), hidden = hiddenTips(now), busy: readonly Rec[] = []): Rec[] {
  const { t } = tx;
  const today = dayKey(new Date(now));
  const levels = p.levels ?? {};
  const list: Scored[] = [];
  const add = (score: number, r: Rec) => list.push({ ...r, score: score + seeded(`tip:${today}:${r.id}`)() * 12 });
  const level = (score: number, kind: RecKind, d: LevelDef, text: string) =>
    add(score, { id: `${kind}:${d.id}`, kind, to: quizUrl(levelConfig(d)), icon: iconOf(d.mode), title: levelName(tx, d), text, mode: d.mode, ts: levels[d.id]?.ts });
  /** What you did this week is fresher in mind than what you did a month ago. */
  const recent = (ts: number) => Math.max(0, 15 - ((now - ts) / DAY) * 1.5);

  const weak = recommendQuiz(p, atlas);
  add(weak.reason === 'start' ? 200 : 58, {
    id: `weak:${weak.cfg.mode}:${weak.cfg.region}`, kind: 'weak', to: quizUrl(weak.cfg), icon: iconOf(weak.cfg.mode), mode: weak.cfg.mode,
    title: `${t(`mode.${weak.cfg.mode}.name` as never)} · ${t(`region.${weak.cfg.region ?? 'world'}` as never)}`,
    text: weak.reason === 'start' ? t('rec.start') : weak.reason === 'mistakes' ? t('rec.mistakes', { n: p.mistakes.length })
      : weak.reason === 'skill' ? t('rec.skill', { skill: t(`skill.${weak.skill}` as never) }) : t('rec.continent', { continent: tx.continent(weak.continent!) }),
  });

  // levels: just missed, one answer short of the next star
  for (const [id, r] of Object.entries(levels)) {
    const d = levelById(id);
    if (!d) continue;
    const right = Math.round(r.best * d.count);
    if (r.stars === 0) {
      const short = levelNeeds(d)[0] - right;
      if (short > 0) level(92 - short * 6 + recent(r.ts), 'almost', d, short <= 2 ? t(short === 1 ? 'tips.almostOne' : 'tips.almostTwo', { n: right, total: d.count }) : t('tips.again', { n: right, total: d.count, need: levelNeeds(d)[0] }));
    } else if (r.stars < 3 && levelNeeds(d)[r.stars] - right === 1) {
      level(56 + recent(r.ts), 'star', d, t(r.stars === 2 ? 'tips.starThree' : 'tips.starTwo', { n: right, total: d.count }));
    }
  }
  // the next level of every quiz you play, or one you have not touched for a while
  for (const mode of LEVEL_MODES) {
    const last = Math.max(0, ...levelsFor(mode).map((d) => levels[d.id]?.ts ?? 0));
    const d = currentLevel(levels, mode);
    if (!last || !d || levels[d.id]) continue;
    const days = Math.floor((now - last) / DAY);
    const { done, total } = modeStars(levels, mode);
    if (days >= COMEBACK_DAYS) level(54, 'comeback', d, t('tips.comeback', { n: Math.floor(days / 7), place: placeOf(tx, d) }));
    else level(72 + recent(last), 'next', d, t('tips.next', { done, total, place: placeOf(tx, d) }));
  }

  // the same for the games with levels of their own
  for (const g of LEVEL_GAMES) {
    const d = currentGameLevel(levels, g.game);
    const last = Math.max(0, ...gameLevels(g.game).map((x) => levels[x.id]?.ts ?? 0));
    if (!last || !d) continue;
    const r = levels[d.id];
    const { done, total } = gameStars(levels, g.game);
    add((r ? 78 : 72) + recent(last), {
      id: `${r ? 'almost' : 'next'}:${d.id}`, kind: r ? 'almost' : 'next', to: gameLevelUrl(d), icon: g.icon, title: `${t(g.title)} · ${t('levels.level', { n: d.n })}`, ts: r?.ts,
      text: r ? t('tips.gameAgain', { pct: Math.round(r.best * 100), need: Math.round(starSteps(d.id)[0] * 100) }) : t('tips.gameNext', { done, total, tier: t(`diff.${d.tier}` as never).toLowerCase() }),
    });
  }

  for (const m of mixupList(atlas, p.mixups ?? mixupsFromHistory(atlas, p.quizzes)).open.slice(0, PER_KIND)) {
    const [a, b] = pairOf(atlas, m.key)!;
    add(60 + Math.min(15, m.n * 3), { id: `mixup:${m.key}`, kind: 'mixup', to: `/mixups?pair=${m.key}`, icon: 'Shuffle', title: t('mix.and', { a: tx.name(a), b: tx.name(b) }), text: t(m.n === 1 ? 'tips.mixupOnce' : 'tips.mixup', { n: m.n }), ts: m.ts });
  }

  // a boss is no fun for someone who just started
  const boss = (p.counters.quizzes ?? 0) >= 8 && BOSSES.find((b) => bossUnlocked(p.counters, b.id) && !bossDefeated(p.counters, b.id));
  if (boss) add(50, { id: `boss:${boss.id}`, kind: 'boss', to: quizUrl(bossConfig(boss)), icon: boss.icon, title: t(`boss.${boss.id}` as never), text: t('tips.boss', { region: t(`region.${boss.region}` as never) }) });

  for (const a of ACHIEVEMENTS) {
    if (p.achievements[a.id] || a.secret || a.cat === 'collector') continue;
    const v = a.check(p, atlas);
    if (v >= 0.8 && v < 1) add(40 + v * 20, { id: `badge:${a.id}`, kind: 'badge', to: BADGE_PAGE[a.cat] ?? '/achievements', icon: a.icon, title: t(`ach.${a.id}.name` as never), text: t('tips.badge', { what: t(`ach.${a.id}.desc` as never) }), progress: v });
  }

  // the learning journey: the next step of a chapter you started
  JOURNEY.forEach((ch, ci) => {
    const si = ch.stages.findIndex((s) => !p.journey[s.id]?.done);
    if (si < 1 || !stageUnlocked(p.journey, ci, si)) return;
    const s = ch.stages[si];
    add(52, { id: `journey:${s.id}`, kind: 'journey', to: stageUrl(ch, s), icon: 'Compass', title: t('tips.journeyTitle', { region: t(`region.${ch.region}` as never) }), text: t('tips.journey', { n: si + 1, total: ch.stages.length, stage: t(`journey.stage.${s.type}` as never) }), progress: si / ch.stages.length });
  });

  const minute = flagMinuteBest(p);
  if (minute > 0) add(46, { id: 'record:flag-minute', kind: 'record', to: quizUrl({ mode: 'flag-minute', region: 'world', difficulty: 'medium', gameMode: 'time-attack', timeLimit: 60 }), icon: 'Timer', mode: 'flag-minute', title: t('mode.flag-minute.name'), text: t('tips.minute', { n: minute }) });

  const been = travelQuizIds(p.travel, 'been', atlas);
  if (been.length >= 5) {
    const mode = pick(['capitals', 'flags', 'silhouettes'] as const, seeded(`tip:travel:${today}`));
    add(50, { id: 'travel', kind: 'travel', to: quizUrl({ mode, region: 'custom', customIds: been, difficulty: 'medium', count: Math.min(10, been.length) }), icon: 'Plane', mode, title: t('tips.travelTitle'), text: t(`tips.travel.${mode}`, { n: been.length }) });
  }

  // never tried: quizzes like the ones you play most come first
  if (weak.reason !== 'start') {
    const plays = (m: QuizModeId) => p.counters[`mode:${m}`] ?? 0;
    const played = (m: LevelMode) => plays(m) > 0 || levelsFor(m).some((d) => levels[d.id]);
    for (const g of QUIZ_GROUPS) {
      const top = g.modes.slice().sort((a, b) => plays(b) - plays(a))[0];
      for (const m of g.modes) {
        if (!LEVEL_MODES.includes(m as LevelMode) || played(m as LevelMode)) continue;
        const like = plays(top) >= 3;
        const d = levelsFor(m as LevelMode)[0];
        add(like ? 56 : 44, { id: `new:${m}`, kind: 'new', to: quizUrl(levelConfig(d)), icon: iconOf(m), mode: m, title: t(`mode.${m}.name` as never), text: like ? t('tips.newLike', { what: sentence(t(`mode.${m}.short` as never)), quiz: t(`mode.${top}.name` as never) }) : t('tips.new', { what: sentence(t(`mode.${m}.short` as never)) }) });
      }
    }
    for (const g of GAMES) if (!g.played(p)) add(48, { id: `new:${g.to}`, kind: 'new', to: g.to, icon: g.icon, title: t(g.title as never), text: t('tips.new', { what: sentence(t(g.text as never)) }) });
  }

  // a game you are in the middle of is no new idea, nor is the level you left halfway
  const taken = new Set(busy.flatMap((r) => {
    const g = r.id.startsWith('resume:') ? openGame(r.id.slice(7)) : null;
    return g ? [r.to, g.game.to, ...(g.level ? [gameLevelUrl(g.level)] : [])] : [r.to];
  }));
  return deal(list.filter(visible(hidden)).filter((r) => !taken.has(r.to)));
}

/** Puts the best first, but something of another kind and about another quiz than the ones just before it. */
function deal(list: Scored[]): Rec[] {
  const count = new Map<RecKind, number>();
  const left = list.sort((a, b) => b.score - a.score).filter((r) => { const n = (count.get(r.kind) ?? 0) + 1; count.set(r.kind, n); return n <= PER_KIND; });
  const out: Rec[] = [];
  while (left.length) {
    const near = out.slice(-(IDEAS_PAGE - 1));
    const cost = (r: Scored) => r.score - near.reduce((a, x) => a + (x.kind === r.kind ? 60 : 0) + (x.mode && x.mode === r.mode ? 60 : 0), 0);
    let at = 0;
    for (let i = 1; i < left.length; i++) if (cost(left[i]) > cost(left[at])) at = i;
    const [{ score: _score, ...r }] = left.splice(at, 1);
    void _score;
    out.push(r);
  }
  return out;
}
