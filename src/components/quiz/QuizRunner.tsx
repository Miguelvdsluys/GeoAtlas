import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Timer, Flame, X, ArrowRight, Check, Trophy, RotateCcw, Target, Zap, ChevronLeft, AlertTriangle, Swords, Share2, MapPin } from 'lucide-react';
import { resultText, shareText } from '@/lib/share';
import { resultGrade, runAccuracy } from '@/lib/quiz/grade';
import { PINS, dagprikPoints, dagprikShare, pinPoints, sum } from '@/lib/dagprik';
import { hotColdCounters } from '@/lib/quiz/hotcold';
import { isFlagMode, recentFlags, rememberFlags } from '@/lib/flagRecent';
import { flagGameCounters } from '@/lib/flagGames';
import { estimateCounters } from '@/lib/quiz/estimateCounters';
import { challengeable, challengeQuiz, newSeed } from '@/lib/challenge';
import { EVENT_PASS, eventCounter } from '@/lib/events';
import type { Geometry } from 'geojson';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useAtlas, usePhysical } from '@/data/atlas';
import { useT } from '@/i18n';
import { RegionTag } from './RegionTag';
import { useProgress } from '@/state/progress';
import { useReducedMotion } from '@/state/settings';
import { levelQuestions, nextQuestion, levelPrior, flagsToAvoid, quizPool, type GenContext } from '@/lib/quiz/engine';
import { MODE_META, type AnswerResult, type Question, type QuizConfig } from '@/lib/quiz/types';
import { randomRng, seeded, dayKey, mulberry32 } from '@/lib/random';
import { clearResume, loadResume, resumeKey, saveResume, type ResumeSnapshot } from '@/lib/quiz/resume';
import { answerXp, quizBonusXp } from '@/lib/xp';
import { sfx } from '@/lib/sound';
import { QuestionView, StoryCard } from './Questions';
import { checkAchievements } from './rewards';
import { BackButton, AnimatedNumber, Confetti, Modal, ProgressBar, Ring, Spinner } from '@/components/ui';
import { levelById, levelConfig, levelScore, levelsFor, starsFor } from '@/lib/levels';
import { GuessMap } from './GuessMap';
import { LevelOutcomePanel, type LevelOutcome } from './LevelOutcome';
import { FriendsDagprik, FriendsDaily } from '@/components/FriendsBoard';
import { BOSS_LIVES, PHASE_DIFFICULTY, bossById, bossDamage, bossDefeated, bossHeartsKey, bossPhase, bossWinXp, bossWinsKey } from '@/lib/bosses';
import { BossHud, BossOutcome, type BossResult } from './Boss';
import { photoUrl } from './WikiImage';
import { DagprikScore } from './DagprikScore';
import { GhostBar, GhostOutcome, useGhost } from './Ghost';
import { encodeTrail } from '@/lib/ghost';
import { detectMixup } from '@/lib/mixups';
import { MixupHint } from './MixupHint';
import { NextUp } from '@/components/ForYou';
import { useBackHandler } from '@/hooks/useBackHandler';

/** `at`: time since the start of the quiz when the answer was given (for the ghost trail of a level). */
interface Done { q: Question; r: AnswerResult; xp: number; at?: number }
const ChallengePicker = lazy(() => import('@/components/challenge/ChallengePicker'));
const ChallengeResult = lazy(() => import('@/components/challenge/ChallengeResult'));
const INFINITE = new Set(['survival', 'marathon', 'time-attack']);

export interface QuizSummary { correct: number; total: number; accuracy: number; xp: number; points: number; newRecord: boolean; /** answering time, without reading the feedback */ ms: number }

export function QuizRunner({ cfg: given, onExit, onRestart, onFinished, embedded = false, outcome }: {
  cfg: QuizConfig; onExit: () => void; onRestart?: (cfg: QuizConfig) => void; onFinished?: (s: QuizSummary) => void; embedded?: boolean;
  /** What this quiz meant for the game it belongs to, shown on the results. */
  outcome?: ReactNode;
}) {
  // a quiz left halfway earlier continues where it stopped (lib/quiz/resume)
  const rKey = useMemo(() => resumeKey(given), [given]);
  const [saved] = useState<ResumeSnapshot | null>(() => loadResume(rKey));
  // a quiz that a friend could replay gets its own seed, so the same questions can be sent as a challenge
  const atlas = useAtlas();
  const cfg = useMemo(() => {
    if (saved) return saved.cfg;
    const avoid = flagsToAvoid(atlas, given, recentFlags());
    const c = avoid.length ? { ...given, avoid } : given;
    return c.seed || !challengeable(c) ? c : { ...c, seed: newSeed() };
  }, [given, saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const tx = useT();
  const { t } = tx;
  const reduced = useReducedMotion();
  const needsPhys = (!cfg.dagprik && !!MODE_META[cfg.mode as keyof typeof MODE_META]?.physical) || !!cfg.daily;
  const { phys, error: physError } = usePhysical();
  const physGeoms = useMemo(() => {
    if (!phys) return null;
    const m = new Map<string, Geometry>();
    for (const list of [phys.rivers, phys.lakes, phys.regions, phys.marine]) for (const f of list) m.set(String(f.id), f.geometry);
    return m;
  }, [phys]);
  const ready = !needsPhys || !!physGeoms || !!physError;

  const ctxRef = useRef<GenContext | null>(null);
  const [current, setCurrent] = useState<Question | null>(null);
  const [answer, setAnswer] = useState<AnswerResult | null>(null);
  const [done, setDone] = useState<Done[]>(() => saved?.done ?? []);
  const boss = bossById(cfg.boss);
  const usesLives = cfg.gameMode === 'survival' || !!boss;
  const [lives, setLives] = useState(() => saved?.lives ?? (boss ? BOSS_LIVES : 3));
  const [bossHp, setBossHp] = useState(() => saved?.bossHp ?? boss?.hp ?? 0);
  const [hit, setHit] = useState<{ dmg: number; crit: boolean; key: number } | null>(null);
  const [streak, setStreak] = useState(() => saved?.streak ?? 0);
  const [bestStreak, setBestStreak] = useState(() => saved?.bestStreak ?? 0);
  const [finished, setFinished] = useState(false);
  useGameScreen(!finished, current?.id);
  const [showTarget, setShowTarget] = useState(0);
  const answerLock = useRef(false);
  const [empty, setEmpty] = useState(false);
  const [offline, setOffline] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  // time already spent before the quiz was left counts on
  const [startTs] = useState(() => Date.now() - (saved?.elapsedMs ?? 0));
  const [leaving, setLeaving] = useState(false);
  const qStart = useRef(Date.now());
  const [summary, setSummary] = useState<Summary | null>(null);
  const practice = cfg.gameMode === 'practice';
  const total = INFINITE.has(cfg.gameMode) ? Infinity : cfg.count;
  const regionFocus = useMemo(() => {
    if (cfg.region === 'world') return null;
    const ids = quizPool(atlas, cfg, useProgress.getState().items, useProgress.getState().mistakes).map((c) => c.id);
    // Russia runs to the Bering Strait: framing all of it would show the whole world instead of Europe
    // (European Russia is still in view, west of the Urals)
    return cfg.region === 'europe' && ids.length > 1 ? ids.filter((id) => id !== 'RUS') : ids;
  }, [atlas, cfg]);

  const ghost = useGhost(cfg);
  const levelQueue = useRef<Question[] | null>(saved?.levelQueue ?? null);
  const generate = useCallback(() => {
    const ctx = ctxRef.current!;
    // a level has a fixed set of questions (seeded by the level), served in a shuffled order
    if (ctx.cfg.level && ctx.cfg.seed) {
      if (!levelQueue.current) {
        // other subjects than the earlier levels of this quiz
        const def = levelById(ctx.cfg.level);
        if (def && def.n > 1) {
          ctx.prior = levelPrior(ctx, def);
          ctx.prior.forEach((k) => ctx.used.add(k));
        }
        levelQueue.current = levelQuestions(ctx, ctx.cfg.count);
      }
      return levelQueue.current.shift() ?? null;
    }
    const q = nextQuestion(ctx);
    ctx.index += 1;
    return q;
  }, []);

  // init
  useEffect(() => {
    if (!ready || ctxRef.current) return;
    const st = useProgress.getState();
    ctxRef.current = saved ? {
      atlas, physGeoms, items: st.items, mistakes: st.mistakes, tx, rng: mulberry32(saved.rng), cfg: saved.genCfg, used: new Set(saved.used), index: saved.index,
      prior: saved.prior ? new Set(saved.prior) : undefined,
    } : {
      atlas, physGeoms, items: st.items, mistakes: st.mistakes, tx, rng: cfg.seed ? seeded(cfg.seed) : randomRng(), cfg, used: new Set(), index: 0,
    };
    if (saved?.current) { setCurrent(saved.current); qStart.current = Date.now(); return; }
    const last = saved?.done[saved.done.length - 1];
    if (last && (saved.done.length >= total || (usesLives && saved.lives <= 0) || (boss && saved.bossHp <= 0))) {
      // the last question was answered before leaving: show its feedback, the next tap shows the results
      answerLock.current = true;
      setCurrent(last.q);
      setAnswer(last.r);
      return;
    }
    const q = generate();
    if (!q) setEmpty(true);
    setCurrent(q);
    qStart.current = Date.now();
  }, [ready, atlas, physGeoms, tx, cfg, generate]); // eslint-disable-line react-hooks/exhaustive-deps

  // keep the run on the device after every step, so it can be continued when it is left halfway
  const snapshot = useRef<() => ResumeSnapshot | null>(() => null);
  snapshot.current = () => {
    const ctx = ctxRef.current;
    if (!rKey || !ctx || !current || finished || !ctx.rng.state) return null;
    return {
      key: rKey, ts: Date.now(), cfg, genCfg: ctx.cfg, done, current: answer ? null : current, rng: ctx.rng.state(), used: [...ctx.used],
      prior: ctx.prior ? [...ctx.prior] : undefined, index: ctx.index, levelQueue: levelQueue.current, streak, bestStreak, lives, bossHp,
      elapsedMs: Date.now() - startTs,
    };
  };
  useEffect(() => {
    // nothing to keep before the first answer of a fresh run; a continued run stays saved
    if (!done.length && !saved) return;
    const s = snapshot.current();
    if (s) saveResume(s);
  }, [done, current, answer, saved]);
  useEffect(() => {
    const keep = () => { const s = snapshot.current(); if (s && (s.done.length || saved)) saveResume(s); };
    const onHide = () => { if (document.visibilityState === 'hidden') keep(); };
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('pagehide', keep); document.removeEventListener('visibilitychange', onHide); keep(); };
  }, [saved]);


  const finish = useCallback((list: Done[]) => {
    if (finished) return;
    answerLock.current = true;
    setFinished(true);
    clearResume(rKey);
    const st = useProgress.getState();
    const n = list.length;
    const correct = list.filter((d) => d.r.correct).length;
    const accuracy = runAccuracy(list);
    const pins = dagprikPoints(list);
    const xpAnswers = list.reduce((a, d) => a + d.xp, 0);
    let bonus = cfg.gameMode === 'practice' ? 0 : quizBonusXp(accuracy, n) + (cfg.daily ? 50 + Math.min(10, st.streak.current) * 5 : 0);
    let bossResult: BossResult | undefined;
    if (boss && n > 0) {
      const won = bossHp <= 0;
      const first = won && !bossDefeated(st.counters, boss.id);
      const xp = won ? bossWinXp(first, lives) : 0;
      bonus += xp;
      if (won) { st.bumpCounter(bossWinsKey(boss.id)); st.setRecord(bossHeartsKey(boss.id), lives); }
      bossResult = { id: boss.id, won, first, hearts: lives, hp: bossHp, xp };
    }
    const points = cfg.dagprik ? sum(pins) : cfg.mode === 'pinpoint' || cfg.mode === 'photo-pin' ? list.reduce((a, d) => a + (d.r.points ?? 0), 0) : INFINITE.has(cfg.gameMode) ? correct : Math.round(accuracy * 1000);
    let res = { newRecord: false, previous: null as number | null };
    let level: LevelOutcome | undefined;
    if (n > 0) {
      res = st.finishQuiz({
        id: `${startTs}-${Math.random().toString(36).slice(2, 7)}`, mode: cfg.daily ? 'daily' : cfg.dagprik ? 'dagprik' : cfg.boss ? 'boss' : cfg.conquest ? 'conquest' : cfg.mode, region: cfg.region, difficulty: cfg.difficulty, gameMode: cfg.gameMode,
        ts: Date.now(), day: dayKey(), questions: n, correct, score: accuracy, points, xp: xpAnswers + bonus, durationMs: Date.now() - startTs,
        mistakes: list.filter((d) => !d.r.correct).slice(0, 15).map((d) => ({ key: d.q.items[0], prompt: d.q.title, given: d.r.given, expected: d.r.expected })), daily: !!cfg.daily,
      });
      st.addXp(xpAnswers + bonus);
      if (bestStreak > 0) st.setRecord('answers:streak', bestStreak);
      if (cfg.daily) st.setDaily(cfg.daily, { score: accuracy, correct, total: n, xp: xpAnswers + bonus, ts: Date.now(), ms: Date.now() - startTs });
      if (cfg.dagprik) st.setDagprik(cfg.dagprik, { pins, ts: Date.now(), ms: Date.now() - startTs });
      if (cfg.level) {
        const prevStars = st.levels?.[cfg.level]?.stars ?? 0;
        // a level is passed with enough correct answers; the time is only kept as a statistic
        const total = Math.max(n, cfg.count || 0);
        const score = levelScore(correct, total);
        const ms = Date.now() - startTs;
        // the trail of this attempt; friends race it as a ghost when it is your best (lib/ghost)
        const trail = list.every((d) => d.at !== undefined) ? encodeTrail(list.map((d) => ({ ok: d.r.correct, at: d.at! }))) : undefined;
        const stored = st.setLevel(cfg.level, score, ms, trail);
        level = { score, stars: starsFor(score), prevStars, best: stored.best, correct, total, ms, bestMs: stored.ms };
      }
      if (cfg.event && accuracy >= EVENT_PASS) st.bumpCounter(eventCounter(cfg.event));
      if (cfg.challenge) {
        const id = cfg.challenge, result = { correct, total: n, score: accuracy, ms: Date.now() - startTs };
        void import('@/state/social').then((m) => m.answerChallenge(id, result))
          .then((won) => { if (won) { useProgress.getState().bumpCounter('challenge:won'); checkAchievements(atlas); } }).catch(() => undefined);
      }
      if (cfg.journey) {
        const pass = { lesson: 0, locate: 0.8, capitals: 0.8, flags: 0.8, shapes: 0.7, challenge: 0.75 }[cfg.journey.split(':')[1] as 'lesson'] ?? 0.8;
        st.setJourney(cfg.journey, accuracy, accuracy >= pass);
      }
      for (const d of list) {
        if (cfg.mode === 'cities' && d.r.correct && d.q.kind === 'type' && d.q.suggestFrom === 'cities') st.bumpCounter('cities:guessed');
        if (cfg.mode === 'cities' && d.q.kind === 'estimate' && d.r.score >= 0.95) st.bumpCounter('cities:sharp');
        if (d.q.kind === 'border' && d.r.score > 0) st.bumpCounter('border:done');
        if (d.q.kind === 'map-point' && (d.r.points ?? 0) >= 950) st.bumpCounter('pin:perfect');
        if (d.q.kind === 'map-point' && d.q.photo && d.r.score >= 1) st.bumpCounter('photo:bullseye');
        if (d.q.kind === 'mystery' && d.r.correct && (d.r.points ?? 0) >= d.q.clues.length - 2) st.bumpCounter('mystery:sharp');
        if (d.q.kind !== 'map-point' && d.q.title === t('q.shapeRotated') && d.r.correct) st.bumpCounter('rotated:correct');
      }
      // Use the supplied config: the runner's automatically generated challenge seed is fresh for this run.
      for (const [key, count] of Object.entries({ ...hotColdCounters(given, list), ...estimateCounters(given, list), ...flagGameCounters(given, list) })) if (count) st.bumpCounter(key, count);
    }
    const unlocked = checkAchievements(atlas);
    sfx.finish();
    setSummary({ xp: xpAnswers, bonus, newRecord: res.newRecord, prev: res.previous, unlocked, level, boss: bossResult });
    onFinished?.({ correct, total: n, accuracy, xp: xpAnswers + bonus, points, newRecord: res.newRecord, ms: list.reduce((a, d) => a + d.r.ms, 0) });
  }, [finished, cfg, given, startTs, bestStreak, atlas, onFinished, t, boss, bossHp, lives, rKey]);

  useEffect(() => { if (offline && done.length && !finished) finish(done); }, [offline, done, finished, finish]);
  // Timers live in their own small components (below) so the question and its map don't re-render every second.
  const expireRef = useRef<() => void>(() => {});
  expireRef.current = () => { if (!finished && current) finish(done); };
  const onExpire = useCallback(() => expireRef.current(), []);
  const timeLimit = cfg.timeLimit || 90;

  const onAnswer = useCallback((r: Omit<AnswerResult, 'ms'>) => {
    if (!current || answer || answerLock.current) return;
    answerLock.current = true;
    const ms = Date.now() - qStart.current;
    const full: AnswerResult = { ...r, ms };
    const st = useProgress.getState();
    for (const key of current.items) st.recordAnswer(key, { score: r.score, ms, hints: r.hints });
    if (r.itemScores) for (const [k, v] of Object.entries(r.itemScores)) if (!current.items.includes(k)) st.recordAnswer(k, { score: v, ms, hints: 0 });
    if (isFlagMode(cfg.mode)) rememberFlags(current.items.filter((k) => k.startsWith('flag:')).map((k) => k.slice(5)));
    const mixup = detectMixup(atlas, current, r);
    if (mixup) st.addMixup(atlas, mixup.key, mixup.skill);
    const newStreak = r.correct ? streak + 1 : 0;
    setStreak(newStreak);
    setBestStreak((b) => Math.max(b, newStreak));
    const xp = cfg.gameMode === 'practice' ? Math.round(answerXp(r.score, cfg.difficulty, ms, newStreak, r.hints) * 0.5) : answerXp(r.score, cfg.difficulty, ms, newStreak, r.hints);
    skips.current = 0;
    if (r.correct) sfx.correct(); else sfx.wrong();
    setAnswer(full);
    const d = [...done, { q: current, r: full, xp, at: Date.now() - startTs }];
    setDone(d);
    if (usesLives && !r.correct) setLives((l) => l - 1);
    if (boss) {
      const dmg = bossDamage(r.correct, ms);
      if (dmg) {
        const hp = Math.max(0, bossHp - dmg);
        setBossHp(hp);
        setHit({ dmg, crit: dmg > 1, key: Date.now() });
        // the boss gets stronger: harder questions in the next phase
        const ctx = ctxRef.current;
        const diff = PHASE_DIFFICULTY[bossPhase(hp, boss.hp)];
        if (ctx && ctx.cfg.difficulty !== diff) ctx.cfg = { ...ctx.cfg, difficulty: diff };
      }
    }
  }, [atlas, current, answer, streak, cfg, done, usesLives, boss, bossHp, startTs]);

  const next = useCallback(() => {
    // answerLock is cleared by the first call: a double tap must not skip a question
    if (!answer || !answerLock.current) return;
    const outOfLives = usesLives && lives <= 0;
    if (done.length >= total || outOfLives || (boss && bossHp <= 0)) { finish(done); return; }
    const q = generate();
    if (!q) { finish(done); return; }
    answerLock.current = false;
    setAnswer(null);
    setShowTarget(0);
    setCurrent(q);
    qStart.current = Date.now();
  }, [answer, usesLives, lives, done, total, finish, generate, boss, bossHp]);

  // one minute of flags: the next one comes by itself, a little later after a mistake so you can see the right answer
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => {
    if (cfg.mode !== 'flag-minute' || !answer || finished) return;
    const id = setTimeout(() => nextRef.current(), answer.correct ? 500 : 1500);
    return () => clearTimeout(id);
  }, [cfg.mode, answer, finished]);

  const skips = useRef(0);
  const skip = useCallback(() => {
    if (answerLock.current) return;
    // question cannot be shown (e.g. image failed to load): replace it without penalty
    // the daily challenge has the same questions for everyone: never another one in its place, only the same one again
    if (cfg.daily) { setPhotoFailed(true); return; }
    skips.current += 1;
    if (skips.current > 3) { setOffline(true); return; }
    const q = generate();
    if (!q) { finish(done); return; }
    answerLock.current = false;
    setCurrent(q);
    setAnswer(null);
    setShowTarget(0);
    qStart.current = Date.now();
  }, [generate, done, finish, cfg.daily]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && answer && !finished && (e.target as HTMLElement)?.tagName !== 'INPUT') { e.preventDefault(); next(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, finished, next]);

  // phone back button: during a quiz it works like the close button (offers "continue later"); on the results of a
  // quiz inside another page it goes back to that page
  useBackHandler(() => {
    if (finished) { if (!embedded) return false; onExit(); return; }
    if (!done.length) onExit(); else if (rKey) setLeaving(true); else finish(done);
  });

  if (!ready) return <div><BackButton /><div className="grid min-h-[50vh] place-items-center"><Spinner label={t('quiz.loadingData')} /></div></div>;
  if (empty || (offline && !done.length)) {
    return (
      <div className="card card-pad mx-auto max-w-lg text-center">
        <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-warn" />
        <div className="h-display text-xl">{offline ? t('quiz.offlineTitle') : t('quiz.emptyTitle')}</div>
        <p className="mt-2 text-sm text-muted">{offline ? t('quiz.offlineText') : t('quiz.emptyText')}</p>
        <button className="btn-primary mt-5" onClick={onExit}>{t('common.back')}</button>
      </div>
    );
  }
  // playing again gets new questions: drop the seed that was only made for challenges. A friend's challenge is answered
  // once, so playing on is an ordinary quiz.
  const restart = onRestart && ((c: QuizConfig) => onRestart({ ...c, challenge: undefined, avoid: undefined, seed: c.seed?.startsWith('c:') ? undefined : c.seed }));
  if (finished && summary) return <Results cfg={cfg} done={done} summary={summary} bestStreak={bestStreak} onExit={onExit} onRestart={restart} embedded={embedded} ghost={ghost} outcome={outcome} />;
  if (!current) return <div className="grid min-h-[50vh] place-items-center"><Spinner /></div>;

  const n = done.length + (answer ? 0 : 1);
  const progress = total === Infinity ? 0 : done.length / total;
  const scoreSum = done.reduce((a, d) => a + d.r.score, 0);

  return (
    <div className="quiz-runner mx-auto w-full max-w-5xl">
      {/* top bar */}
      <div className="quiz-toolbar mb-4 flex items-center gap-3">
        <button className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={() => (!done.length ? onExit() : rKey ? setLeaving(true) : finish(done))} aria-label={t('quiz.stop')}><X className="h-5 w-5" /></button>
        <div className="flex-1">{boss ? <ProgressBar value={1 - bossHp / boss.hp} color="bg-bad" label={t('boss.health')} /> : cfg.gameMode === 'time-attack' ? <Clock startTs={startTs} limit={timeLimit} onExpire={onExpire} variant="bar" label={t('quiz.progress')} /> : <ProgressBar value={total === Infinity ? 1 : progress} label={t('quiz.progress')} />}</div>
        <div className="flex shrink-0 items-center gap-1.5 text-sm font-bold sm:gap-3">
          {total !== Infinity && <span className="hidden text-muted sm:inline">{Math.min(n, total)}/{total}</span>}
          {usesLives && <span className="flex items-center gap-0.5 text-bad" aria-label={t('quiz.lives', { n: lives })}>{[0, 1, 2].map((i) => <Heart key={i} className={`h-4 w-4 ${i < lives ? 'fill-bad' : 'opacity-25'}`} />)}</span>}
          {cfg.gameMode === 'time-attack' ? <Clock startTs={startTs} limit={timeLimit} variant="text" />
            : cfg.gameMode !== 'untimed' ? <Clock startTs={startTs} variant="text" /> : null}
          <span className={`flex items-center gap-1 ${streak >= 3 ? 'text-warn' : 'text-muted'}`} aria-label={t('quiz.streak')}><Flame className="h-4 w-4" />{streak}</span>
          <span className="chip chip-on tabular-nums">{Math.round(scoreSum * 10) / 10}</span>
        </div>
      </div>

      <Modal open={leaving} onClose={() => setLeaving(false)} title={t('quiz.leaveTitle')}>
        <p className="text-sm text-muted">{t('quiz.leaveText', { n: done.length, total: cfg.count })}</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <button className="btn-primary" onClick={() => { const s = snapshot.current(); if (s) saveResume(s); onExit(); }}>{t('quiz.leaveLater')}</button>
          <button className="btn-secondary" onClick={() => { setLeaving(false); finish(done); }}>{t('quiz.leaveFinish')}</button>
        </div>
      </Modal>
      {saved && saved.done.length > 0 && done.length === saved.done.length && !answer && (
        <div className="mb-3 rounded-xl bg-accent/10 px-3 py-2 text-center text-sm font-semibold text-accent" role="status">{t('quiz.resumed', { n: saved.done.length + 1 })}</div>
      )}
      <RegionTag cfg={cfg} className="-mt-1 mb-3" />
      {ghost && <GhostBar ghost={ghost} startTs={startTs} mine={done} total={total} />}
      {boss && <BossHud boss={boss} hp={bossHp} hit={hit} />}
      <AnimatePresence mode="wait">
        <motion.div className="quiz-question" data-kind={current.kind} key={current.id} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
          {current.kind === 'map-point' && current.dagprik ? (
            <div className="mb-4 text-center" data-testid="dagprik-head">
              <div className="label flex items-center justify-center gap-1.5 text-accent"><MapPin className="h-3.5 w-3.5" />{t('dagprik.round', { n: current.dagprik.n, total: PINS, max: current.dagprik.max })}</div>
              <h2 className="h-display !mb-0 mt-1 text-2xl leading-tight sm:text-3xl">{current.title}</h2>
              <p className="mt-0.5 text-sm text-muted">{current.dagprik.clue}</p>
            </div>
          ) : <h2 className="h-display mb-5 text-center text-2xl leading-tight sm:text-3xl">{current.title}</h2>}
          {photoFailed ? (
            <div className="card mx-auto max-w-md p-6 text-center" role="alert">
              <p className="text-sm text-muted">{t('quiz.photoRetryText')}</p>
              <button className="btn-primary mt-4" onClick={() => { qStart.current = Date.now(); setPhotoFailed(false); }}>{t('quiz.photoRetry')}</button>
            </div>
          ) : <QuestionView q={current} onAnswer={onAnswer} answered={!!answer} practice={practice} difficulty={cfg.difficulty} regionFocus={regionFocus} physGeoms={physGeoms} onSkip={skip} showTarget={showTarget} given={answer} />}
          {answer && current.story && <StoryCard story={current.story} />}
        </motion.div>
      </AnimatePresence>

      {/* feedback */}
      <AnimatePresence>
        {answer && (
          <motion.div initial={reduced ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={`quiz-feedback sticky bottom-[72px] z-20 mt-5 flex flex-col gap-3 rounded-2xl border p-4 shadow-lift backdrop-blur sm:bottom-4 sm:flex-row sm:items-center ${answer.correct ? 'border-good/40 bg-surface/95' : answer.score > 0 ? 'border-warn/40 bg-surface/95' : 'border-bad/40 bg-surface/95'}`}
            role="status">
            <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${answer.correct ? 'bg-good/15 text-good' : answer.score > 0 ? 'bg-warn/15 text-warn' : 'bg-bad/15 text-bad'}`}>
              {answer.correct ? <Check className="h-6 w-6" /> : answer.score > 0 ? <Target className="h-6 w-6" /> : <X className="h-6 w-6" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-bold">
                {current.kind === 'map-point' && current.dagprik ? t('dagprik.points', { n: pinPoints(answer.score, current.dagprik.max), max: current.dagprik.max }) : answer.correct ? t('quiz.correct') : answer.score > 0 ? t('quiz.partial', { pct: Math.round(answer.score * 100) }) : t('quiz.wrong')}
                {answer.detail && current.kind !== 'estimate' && <span className="ml-2 font-semibold text-muted">· {answer.detail}</span>}
                {done[done.length - 1]?.xp > 0 && <span className="ml-2 text-sm font-bold text-accent">+{done[done.length - 1].xp} XP</span>}
              </div>
              {!answer.correct && answer.given && answer.given !== '—' && !answer.detail && (
                <div className="text-sm font-semibold text-bad" data-testid="quiz-given">{t('quiz.yourAnswer', { answer: answer.given })}</div>
              )}
              {!answer.correct && answer.expected && current.kind !== 'estimate' && !(current.kind === 'map-point' && (current.dagprik || current.photo)) && <div className="text-sm text-muted">{t('quiz.answerWas', { answer: answer.expected })}</div>}
              {current.explain && <div className="mt-0.5 text-sm text-muted">{current.explain}</div>}
            </div>
            <div className="flex max-w-[48%] shrink-0 flex-col gap-2 sm:max-w-none sm:flex-row sm:items-center">
              {!answer.correct && current.kind === 'map-click' && (
                <button type="button" className="btn-secondary min-h-[44px] px-3 py-2 text-sm" onClick={() => setShowTarget((n) => n + 1)} data-testid="quiz-show-target">
                  <MapPin className="h-4 w-4 shrink-0" />{t('quiz.showOnMap', { name: answer.expected })}
                </button>
              )}
              <button className="btn-primary shrink-0" onClick={next} autoFocus data-testid="quiz-next">
                {done.length >= total || (usesLives && lives <= 0) || (boss && bossHp <= 0) ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** An easy practice round must not defeat a boss, pass a journey stage, answer a challenge or earn an event stamp. */
const PLAIN_QUIZ: Partial<QuizConfig> = { level: undefined, boss: undefined, journey: undefined, event: undefined, challenge: undefined, ghost: undefined, seed: undefined, avoid: undefined };

interface Summary { xp: number; bonus: number; newRecord: boolean; prev: number | null; unlocked: string[]; level?: LevelOutcome; boss?: BossResult }

function Results({ cfg, done, summary, bestStreak, onExit, onRestart, embedded, ghost, outcome }: {
  cfg: QuizConfig; done: Done[]; summary: Summary; bestStreak: number;
  onExit: () => void; onRestart?: (c: QuizConfig) => void; embedded: boolean; ghost: ReturnType<typeof useGhost>; outcome?: ReactNode;
}) {
  const tx = useT();
  const { t } = tx;
  const n = done.length;
  const correct = done.filter((d) => d.r.correct).length;
  const levelDef = levelById(cfg.level);
  const nextLevel = levelDef && summary.level && (summary.level.stars > 0 || summary.level.prevStars > 0) ? levelsFor(levelDef.mode)[levelDef.n] ?? null : null;
  const acc = runAccuracy(done);
  const pins = dagprikPoints(done);
  const avgMs = n ? done.reduce((a, d) => a + d.r.ms, 0) / n : 0;
  const wrong = done.filter((d) => !d.r.correct);
  const bySkill = new Map<string, { n: number; s: number }>();
  for (const d of done) { const v = bySkill.get(d.q.skill) ?? { n: 0, s: 0 }; v.n++; v.s += d.r.score; bySkill.set(d.q.skill, v); }
  const weakest = [...bySkill].map(([k, v]) => ({ k, acc: v.s / v.n })).sort((a, b) => a.acc - b.acc).filter((x) => x.acc < 0.8);
  const wrongCountries = [...new Set(wrong.flatMap((d) => d.q.items.map((k) => k.split(':').slice(1).join(':'))).filter((id) => /^[A-Z]{3}$/.test(id)))];
  const [challenging, setChallenging] = useState(false);
  const [shared, setShared] = useState<string | null>(null);
  const share = async () => {
    if (cfg.dagprik) { setShared(await shareText(dagprikShare(pins, t('dagprik.title'), cfg.dagprik))); return; }
    const title = `${cfg.event ? `${t(`event.${cfg.event.split(':')[0]}` as never)} · ` : ''}${cfg.daily ? `${t('nav.daily')} ${cfg.daily}` : cfg.conquest ? t('conquest.title') : t(`mode.${cfg.mode}.name` as never)}${cfg.level ? ` · ${t('levels.level', { n: levelDef?.n ?? '' })}` : ''}`;
    const stars = summary.level ? '⭐'.repeat(summary.level.stars) || undefined : undefined;
    setShared(await shareText(resultText({ title, scores: done.map((d) => d.r.score), correct, total: n, accuracy: acc, extra: stars })));
  };
  const grade = resultGrade(acc, correct, n);
  // the daily challenge and the Dagprik count once a day; after a review round nothing is due any more
  const canReplay = !!onRestart && !cfg.daily && !cfg.dagprik && cfg.gameMode !== 'review';
  return (
    <div className="mx-auto max-w-4xl">
      <BackButton className="mb-1" />
      <Confetti show={summary.newRecord || acc >= 0.999} />
      <div className="card overflow-hidden">
        <div className="topo-bg relative bg-navy px-6 py-8 text-white sm:px-10">
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <Ring value={acc} size={128} stroke={10} color={acc >= 0.75 ? '#34c492' : acc >= 0.5 ? '#f0b84d' : '#f06e64'}>
              <div><div className="font-display text-3xl font-semibold"><AnimatedNumber value={acc * 100} format={(v) => `${Math.round(v)}%`} /></div><div className="text-[10px] font-bold uppercase tracking-widest text-white/60">{t('quiz.accuracy')}</div></div>
            </Ring>
            <div className="flex-1 text-center sm:text-left">
              <div className="label text-white/60">{cfg.event ? `${t(`event.${cfg.event.split(':')[0]}` as never)} · ` : ''}{cfg.daily ? t('nav.daily') : cfg.dagprik ? t('dagprik.title') : cfg.boss ? t(`boss.${cfg.boss}` as never) : cfg.conquest ? t('conquest.title') : t(`mode.${cfg.mode}.name` as never)}{cfg.level ? ` · ${t('levels.level', { n: levelDef?.n ?? '' })}` : ''}</div>
              <h2 className="h-display mt-1 text-3xl">{t(`result.${grade}` as never)}</h2>
              {summary.newRecord && <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sand/20 px-3 py-1 text-sm font-bold text-sand"><Trophy className="h-4 w-4" />{t('quiz.newRecord')}</div>}
            </div>
            <div className="text-center">
              <div className="font-display text-4xl font-semibold text-[#34c492]">+<AnimatedNumber value={summary.xp + summary.bonus} /> XP</div>
              {summary.bonus > 0 && <div className="text-xs text-white/60">{t('quiz.bonusXp', { n: summary.bonus })}</div>}
            </div>
          </div>
        </div>
        {/* right under the score, at the same place after every quiz: no scrolling to play again */}
        {canReplay && (
          <div className="flex flex-wrap gap-2 border-b border-line p-4 sm:px-5" data-testid="result-replay">
            {nextLevel && <button className="btn-primary flex-1 sm:flex-none" onClick={() => onRestart(levelConfig(nextLevel))} data-testid="next-level">{t('levels.goNext', { n: nextLevel.n })}<ArrowRight className="h-4 w-4" /></button>}
            <button className={`${nextLevel ? 'btn-secondary' : 'btn-primary'} flex-1 sm:flex-none`} onClick={() => onRestart(cfg)} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>
          </div>
        )}
        <div className="grid grid-cols-2 divide-line border-b border-line sm:grid-cols-4 sm:divide-x">
          {[
            [t('quiz.correctCount'), `${correct}/${n}`],
            [t('quiz.avgTime'), `${tx.num1(avgMs / 1000)} s`],
            [t('quiz.bestStreak'), String(bestStreak)],
            [t('quiz.duration'), (() => { const sec = Math.round(done.reduce((a, d) => a + d.r.ms, 0) / 1000); return sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min`; })()],
          ].map(([k, v]) => <div key={k} className="p-4 text-center"><div className="label">{k}</div><div className="mt-1 font-display text-2xl font-semibold">{v}</div></div>)}
        </div>
        {outcome && <div className="border-b border-line p-5">{outcome}</div>}
        {ghost && <GhostOutcome ghost={ghost} mine={done.map((d) => ({ ok: d.r.correct, at: d.at ?? 0 }))} />}
        {summary.level && cfg.level && <LevelOutcomePanel id={cfg.level} outcome={summary.level} />}
        {pins.length > 0 && <DagprikScore points={pins} className="border-b border-line p-5" />}
        <GuessMap results={done.map(d => d.r)} />
        {summary.boss && <BossOutcome result={summary.boss} onPlay={onRestart} />}
        {cfg.daily && <div className="border-b border-line p-5"><FriendsDaily day={cfg.daily} /></div>}
        {cfg.dagprik && <div className="border-b border-line p-5"><FriendsDagprik day={cfg.dagprik} /></div>}
        {cfg.challenge && <div className="border-b border-line p-5"><Suspense fallback={null}><ChallengeResult id={cfg.challenge} /></Suspense></div>}
        {challengeable(cfg) && cfg.seed && n > 0 && (
          <div className="border-b border-line p-5">
            {challenging
              ? <Suspense fallback={<Spinner />}><ChallengePicker quiz={challengeQuiz(cfg, cfg.seed)} result={{ correct, total: n, score: acc, ms: done.reduce((a, d) => a + d.r.ms, 0) }} /></Suspense>
              : <button className="btn-secondary" onClick={() => setChallenging(true)} data-testid="challenge-friend"><Swords className="h-4 w-4" />{t('challenge.button')}</button>}
            <p className="mt-2 text-xs text-muted">{t('challenge.hint')}</p>
          </div>
        )}
        {weakest.length > 0 && (
          <div className="border-b border-line p-5">
            <div className="label mb-2 flex items-center gap-1.5"><Zap className="h-3.5 w-3.5" />{t('quiz.improve')}</div>
            <ul className="space-y-1 text-sm">
              {weakest.map((w) => <li key={w.k}>• {t(`skill.${w.k}` as never)}: {Math.round(w.acc * 100)}% — {t(`tip.${w.k}` as never)}</li>)}
            </ul>
          </div>
        )}
        <MixupHint done={done} />
        <div className="flex flex-wrap gap-2 p-5">
          {!embedded && <button className="btn-secondary" onClick={onExit}><ChevronLeft className="h-4 w-4" />{t('common.back')}</button>}
          {embedded && <button className="btn-primary" onClick={onExit}>{t('common.continue')}</button>}
          <button className="btn-secondary" onClick={share} data-testid="share-result"><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
          {onRestart && wrongCountries.length > 0 && !cfg.daily && (
            <button className="btn-secondary" onClick={() => onRestart({ ...cfg, ...PLAIN_QUIZ, focusIds: wrongCountries, region: 'world', gameMode: 'practice', count: Math.min(10, Math.max(3, wrongCountries.length * 2)) })}>
              <Target className="h-4 w-4" />{t('quiz.practiceMistakes', { n: wrongCountries.length })}
            </button>
          )}
        </div>
      </div>

      {/* not inside a game or lesson that goes on by itself */}
      {(!embedded || cfg.daily || cfg.dagprik) && <NextUp mode={cfg.mode} replace={!embedded} />}

      <div className="mt-6">
        <h3 className="h-display mb-3 text-xl">{t('quiz.review')}</h3>
        <ol className="space-y-2">
          {done.map((d, i) => (
            <li key={d.q.id} className="card flex items-start gap-3 p-3.5">
              <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${d.r.correct ? 'bg-good/15 text-good' : d.r.score > 0 ? 'bg-warn/15 text-warn' : 'bg-bad/15 text-bad'}`}>{i + 1}</span>
              {d.q.kind === 'map-point' && d.q.photo && <img src={photoUrl(d.q.photo.file)} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold">{d.q.kind === 'map-point' && d.q.photo ? d.r.expected : d.q.title}</div>
                {d.q.kind === 'type' && d.q.prompt.type === 'clue' && <div className="text-muted">{d.q.prompt.text}</div>}
                <div className="text-muted">
                  {d.q.kind === 'map-point' && d.q.photo ? d.r.detail : d.r.correct ? <span className="text-good">{d.r.expected || d.r.given}</span> : <><span className="text-bad line-through decoration-1">{d.r.given || '—'}</span> → <span className="font-semibold text-ink">{d.r.expected}</span></>}
                  {d.r.detail && !(d.q.kind === 'map-point' && d.q.photo) && <span> · {d.r.detail}</span>}
                </div>
                {d.q.explain && !d.r.correct && <div className="mt-1 text-xs text-muted">{d.q.explain}</div>}
              </div>
              <span className="shrink-0 text-xs font-bold text-accent">+{d.xp}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Self-updating clock: elapsed time, or a countdown (text or progress bar) that calls onExpire once at zero. */
function Clock({ startTs, limit, onExpire, variant, label }: { startTs: number; limit?: number; onExpire?: () => void; variant: 'text' | 'bar'; label?: string }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), variant === 'bar' ? 250 : 1000);
    return () => clearInterval(id);
  }, [variant]);
  const elapsed = (now - startTs) / 1000;
  const left = limit ? Math.max(0, limit - elapsed) : 0;
  useEffect(() => {
    if (limit && left <= 0 && !fired.current && onExpire) { fired.current = true; onExpire(); }
  }, [left, limit, onExpire]);
  if (variant === 'bar') return <ProgressBar value={limit ? 1 - left / limit : 0} color={left < 10 ? 'bg-bad' : 'bg-accent'} label={label} />;
  if (limit) return <span className={`flex items-center gap-1 tabular-nums ${left < 10 ? 'text-bad' : ''}`}><Timer className="h-4 w-4" />{fmtTime(Math.ceil(left))}</span>;
  return <span className="flex items-center gap-1 tabular-nums text-muted"><Timer className="h-4 w-4" />{fmtTime(elapsed)}</span>;
}
