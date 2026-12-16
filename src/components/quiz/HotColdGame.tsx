import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flag as FlagIcon, RotateCcw, Thermometer, Trophy, X } from 'lucide-react';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { WorldMap, type CountryMark } from '@/components/map/WorldMap';
import { Flag } from '@/components/map/Silhouette';
import { AnimatedNumber, Confetti, CountryInput, ProgressBar } from '@/components/ui';
import { ClueList } from '@/components/HotCold';
import { MAX_GUESSES, clueFor, freePool, nextTarget, roundPoints } from '@/lib/hotcold';
import { dayKey } from '@/lib/random';
import { sfx } from '@/lib/sound';
import { itemKey } from '@/lib/srs';
import type { QuizConfig } from '@/lib/quiz/types';
import { checkAchievements } from './rewards';

interface Round { id: string; guesses: number; hit: boolean }

/** XP per point in a warmer/colder quiz, and per solved country while practising. */
const XP_PER_POINT = 4;
const PRACTICE_XP = 5;

/**
 * Warmer/colder outside the daily puzzle. Practice (`gameMode: 'practice'`): endless random countries, unlimited
 * guesses, give up whenever you like. Quiz (any other game mode): `count` countries with six guesses each, points
 * for every solved country (six for a first-guess hit, one for the last try).
 */
export function HotColdGame({ cfg, onExit, onRestart }: { cfg: QuizConfig; onExit: () => void; onRestart: (c: QuizConfig) => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const practice = cfg.gameMode === 'practice';
  const total = practice ? Infinity : Math.max(1, cfg.count || 5);
  const pool = useMemo(() => freePool(atlas, cfg), [atlas, cfg]);
  const [target, setTarget] = useState(() => nextTarget(pool, []));
  const [guesses, setGuesses] = useState<string[]>([]);
  const [gaveUp, setGaveUp] = useState(false);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [result, setResult] = useState<{ xp: number; record: boolean; points: number } | null>(null);
  const start = useRef(Date.now());
  const roundStart = useRef(Date.now());
  const roundDone = guesses.includes(target.id) || gaveUp || (!practice && guesses.length >= MAX_GUESSES);
  useGameScreen(!result, rounds.length);

  const byId = (id: string) => atlas.byId.get(id);
  const clues = guesses.map((id) => byId(id)).filter((c) => !!c).map((c) => ({ c: c!, clue: clueFor(c!, target) }));
  const exclude = useMemo(() => new Set(guesses), [guesses]);
  const points = rounds.reduce((a, r) => a + roundPoints(r.guesses, r.hit), 0);
  const solvedCount = rounds.filter((r) => r.hit).length;

  const endRound = (gs: string[], hit: boolean) => {
    const r: Round = { id: target.id, guesses: gs.length, hit };
    setRounds((rs) => [...rs, r]);
    const st = useProgress.getState();
    st.recordAnswer(itemKey('loc', target.id), { score: hit ? roundPoints(gs.length, true) / MAX_GUESSES : 0, ms: Date.now() - roundStart.current, hints: 0 });
    if (practice) st.addGameResult(hit ? PRACTICE_XP : 0, { 'hotcold:practice': 1, ...(hit ? { 'hotcold:practiceSolved': 1 } : {}) });
  };
  const guess = (id: string) => {
    if (roundDone || guesses.includes(id)) return;
    const gs = [...guesses, id];
    setGuesses(gs);
    const hit = id === target.id;
    if (hit) sfx.correct(); else sfx.wrong();
    if (hit || (!practice && gs.length >= MAX_GUESSES)) endRound(gs, hit);
  };
  const giveUp = () => {
    if (roundDone) return;
    setGaveUp(true);
    endRound(guesses, false);
  };
  const next = () => {
    if (!practice && rounds.length >= total) return finish();
    setTarget(nextTarget(pool, rounds.map((r) => r.id)));
    setGuesses([]);
    setGaveUp(false);
    roundStart.current = Date.now();
  };
  const finish = () => {
    const max = rounds.length * MAX_GUESSES;
    const xp = points * XP_PER_POINT + (rounds.length >= 5 && solvedCount === rounds.length ? 25 : 0);
    const st = useProgress.getState();
    const { newRecord } = st.finishQuiz({
      id: `${start.current}`, mode: 'hot-cold', region: cfg.region, difficulty: cfg.difficulty, gameMode: cfg.gameMode, ts: Date.now(), day: dayKey(),
      questions: rounds.length, correct: solvedCount, score: max ? points / max : 0, points, xp, durationMs: Date.now() - start.current, mistakes: [],
    });
    st.addXp(xp);
    checkAchievements(atlas);
    sfx.finish();
    setResult({ xp, record: newRecord, points });
  };

  const marks = useMemo(() => {
    const m: Record<string, CountryMark> = {};
    guesses.forEach((id) => (m[id] = 'wrong'));
    m[target.id] = guesses.includes(target.id) ? 'correct' : 'target';
    return m;
  }, [guesses, target]);
  const lastRound = rounds[rounds.length - 1];

  if (result) {
    return (
      <div className="mx-auto max-w-2xl" data-testid="hotcold-result">
        <Confetti show={result.record} />
        <div className="card card-pad text-center">
          <div className="label">{t('mode.hot-cold.name')}</div>
          <div className="h-display mt-1 text-3xl">{t('hotcold.quizResult', { n: result.points, max: rounds.length * MAX_GUESSES })}</div>
          <p className="mt-1 text-sm text-muted">{t('hotcold.quizSolved', { n: solvedCount, total: rounds.length })}</p>
          {result.record && <div className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-sand"><Trophy className="h-4 w-4" />{t('quiz.newRecord')}</div>}
          <div className="mt-3 font-display text-3xl font-semibold text-accent">+<AnimatedNumber value={result.xp} /> XP</div>
          <ol className="mt-5 space-y-1.5 text-left">
            {rounds.map((r, i) => {
              const c = byId(r.id);
              return (
                <li key={`${r.id}${i}`} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
                  <Flag code={c?.cca2} className="h-4 w-6 shrink-0 rounded-sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{name(c)}</span>
                  <span className="text-muted">{r.hit ? t('hotcold.inGuesses', { n: r.guesses }) : t('hotcold.notSolved')}</span>
                  <span className={`w-10 text-right font-bold tabular-nums ${r.hit ? 'text-good' : 'text-bad'}`}>+{roundPoints(r.guesses, r.hit)}</span>
                </li>
              );
            })}
          </ol>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button className="btn-secondary" onClick={onExit}><ChevronLeft className="h-4 w-4" />{t('common.back')}</button>
            <button className="btn-secondary" onClick={() => onRestart({ ...cfg, gameMode: 'practice' })}><Thermometer className="h-4 w-4" />{t('hotcold.toPractice')}</button>
            <button className="btn-primary" onClick={() => onRestart(cfg)}><RotateCcw className="h-4 w-4" />{t('hotcold.again')}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl" data-testid="hotcold-game">
      <div className="mb-4 flex items-center gap-3">
        <button className="btn-ghost h-10 w-10 p-0" onClick={() => (practice || !rounds.length ? onExit() : finish())} aria-label={t('quiz.stop')}><X className="h-5 w-5" /></button>
        <div className="flex-1">
          {practice
            ? <span className="text-sm font-semibold text-muted">{t('hotcold.practiceStats', { n: solvedCount, total: rounds.length })}</span>
            : <ProgressBar value={rounds.length / total} />}
        </div>
        {!practice && <span className="font-display text-xl font-semibold tabular-nums">{Math.min(rounds.length + (roundDone ? 0 : 1), total)}<span className="text-muted">/{total}</span></span>}
        {!practice && <span className="chip tabular-nums">{t('hotcold.points', { n: points })}</span>}
      </div>
      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warn/15 text-warn"><Thermometer className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="h-display text-xl">{practice ? t('hotcold.practiceTitle') : t('mode.hot-cold.name')}</h2>
            <p className="text-sm text-muted">{practice ? t('hotcold.practiceIntro', { region: t(`region.${cfg.region}` as never) }) : t('hotcold.quizIntro', { n: MAX_GUESSES })}</p>
          </div>
          <span className="chip shrink-0 tabular-nums">{practice ? guesses.length : `${guesses.length}/${MAX_GUESSES}`}</span>
        </div>
        <ClueList clues={clues} />
        <div className="mt-4">
          {roundDone ? (
            <div className="flex flex-wrap items-center gap-3" data-testid="hotcold-round-done">
              <Flag code={target.cca2} className="h-8 w-12 rounded" />
              <div className="min-w-0 flex-1">
                <div className="font-bold">{lastRound?.hit ? t('hotcold.won', { n: lastRound.guesses }) : t('hotcold.lost')}</div>
                <div className="text-sm text-muted">{t('hotcold.answer', { name: name(target) })}{!practice ? ` · +${roundPoints(lastRound?.guesses ?? 0, !!lastRound?.hit)}` : ''}</div>
              </div>
              <button className="btn-primary" onClick={next} autoFocus data-testid="hotcold-next">
                {!practice && rounds.length >= total ? t('quiz.results') : t('hotcold.nextCountry')}<ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <CountryInput onPick={(c) => guess(c.id)} exclude={exclude} placeholder={t('hotcold.placeholder')} autoFocus />
              {practice && guesses.length > 0 && (
                <button className="btn-ghost text-xs" onClick={giveUp}><FlagIcon className="h-3.5 w-3.5" />{t('hotcold.giveUp')}</button>
              )}
            </div>
          )}
        </div>
      </section>
      {guesses.length > 0 && (
        <div className="mt-4 h-[40vh] min-h-[260px] overflow-hidden rounded-2xl border border-line">
          <WorldMap layer="plain" quiz={!roundDone} marks={roundDone ? marks : Object.fromEntries(guesses.map((id) => [id, 'wrong' as CountryMark]))} focusIds={roundDone ? [...guesses, target.id] : guesses} showLabels={roundDone} />
        </div>
      )}
      {practice && rounds.length > 0 && (
        <p className="mt-3 text-center text-xs text-muted">{t('hotcold.practiceXp', { n: PRACTICE_XP })}</p>
      )}
    </div>
  );
}
