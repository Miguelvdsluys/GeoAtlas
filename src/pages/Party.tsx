import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, PartyPopper, Plus, RotateCcw, Smartphone, Trash2, Users, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { BackButton, Confetti, PageHeader, ProgressBar, Seg } from '@/components/ui';
import { ModePicker, Podium, QuestionVisual } from '@/components/multiplayer/Extras';
import { Flag } from '@/components/map/Silhouette';
import type { MatchRound } from '@/lib/multiplayer';
import { ESTIMATE_SECONDS, MAX_PARTY, MIN_PLAYERS, PARTY_MODES, PARTY_SECONDS, PER_TURN, addAnswer, estimatePoints, isEstimate, partyGame, partyNames, partyPoints, partyScores, partySeconds, type PartyMode, type PartyPlayer, type PartyQuestion } from '@/lib/party';
import { estimateScore } from '@/lib/estimate';
import { EstimateResult, EstimateSlider } from '@/components/quiz/EstimateSlider';
import { PromptView } from '@/components/quiz/Questions';
import { sfx } from '@/lib/sound';
import { useBackHandler } from '@/hooks/useBackHandler';

const NAMES_KEY = 'geoatlas-party-names';
type Phase = 'handoff' | 'question' | 'turnEnd' | 'final';
interface Game { id: number; players: PartyPlayer[]; questions: PartyQuestion[][][]; turns: number; mode: PartyMode }

function savedNames(): string[] {
  try { const v = JSON.parse(localStorage.getItem(NAMES_KEY) || '[]'); return Array.isArray(v) && v.length >= MIN_PLAYERS ? v.slice(0, MAX_PARTY).map(String) : ['', '']; } catch { return ['', '']; }
}

export default function Party() {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const [names, setNames] = useState<string[]>(savedNames);
  const [mode, setMode] = useState<PartyMode>('mixed');
  const [turns, setTurns] = useState('2');
  const [game, setGame] = useState<Game | null>(null);

  const start = () => {
    const list = partyNames(names, (n) => t('party.player', { n }));
    try { localStorage.setItem(NAMES_KEY, JSON.stringify(names.map((n) => n.trim()))); } catch { /* optional */ }
    const n = Number(turns);
    setGame({
      id: Date.now(),
      players: list.map((name) => ({ name, score: 0, correct: 0, answered: 0, ms: 0 })),
      questions: partyGame(atlas, tx, mode, list.length, n, `party:${Date.now()}:${Math.random()}`), turns: n, mode,
    });
  };

  useBackHandler(!!game && (() => setGame(null)));
  // a new key starts a new game: without it "again" kept showing the final score of the last one
  if (game) return <PartyGame key={game.id} game={game} onExit={() => setGame(null)} onAgain={start} />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={t('nav.quizzes')} title={t('party.title')} subtitle={t('party.subtitle')} icon={<PartyPopper className="h-6 w-6" />} />
      <section className="card card-pad space-y-3">
        <h2 className="h-display flex items-center gap-2 text-xl"><Users className="h-5 w-5 text-accent" />{t('party.players')}</h2>
        {names.map((n, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised font-display font-bold">{i + 1}</span>
            <input className="input" value={n} maxLength={20} placeholder={t('party.player', { n: i + 1 })} aria-label={t('party.player', { n: i + 1 })}
              onChange={(e) => setNames((l) => l.map((x, j) => (j === i ? e.target.value : x)))} />
            {names.length > MIN_PLAYERS && <button className="btn-ghost h-9 w-9 shrink-0 p-0" onClick={() => setNames((l) => l.filter((_, j) => j !== i))} aria-label={t('common.remove')}><Trash2 className="h-4 w-4" /></button>}
          </div>
        ))}
        {names.length < MAX_PARTY && <button className="btn-secondary" onClick={() => setNames((l) => [...l, ''])} data-testid="party-add"><Plus className="h-4 w-4" />{t('party.addPlayer')}</button>}
      </section>
      <section className="card card-pad space-y-4">
        <div>
          <div className="label mb-2">{t('multi.game')}</div>
          <ModePicker value={mode} onChange={setMode} modes={PARTY_MODES} />
        </div>
        <div>
          <div className="label mb-2">{t('party.turns')}</div>
          <Seg value={turns} onChange={setTurns} options={['1', '2', '3'].map((v) => ({ value: v, label: t('party.turnsN', { n: v, q: Number(v) * PER_TURN }) }))} />
        </div>
        <p className="text-sm text-muted">{mode === 'estimate' ? t('party.rulesEstimate', { n: PER_TURN, s: ESTIMATE_SECONDS }) : t('party.rules', { n: PER_TURN, s: PARTY_SECONDS })}</p>
        <button className="btn-primary px-6 py-3 text-base" onClick={start} data-testid="party-start"><PartyPopper className="h-5 w-5" />{t('party.start')}</button>
      </section>
    </div>
  );
}

function PartyGame({ game, onExit, onAgain }: { game: Game; onExit: () => void; onAgain: () => void }) {
  const { t, lang } = useT();
  const [players, setPlayers] = useState(game.players);
  const [turn, setTurn] = useState(0);
  const [who, setWho] = useState(0);
  const [qi, setQi] = useState(0);
  const [phase, setPhase] = useState<Phase>('handoff');
  const [picked, setPicked] = useState<number | null>(null);
  const [turnLog, setTurnLog] = useState<{ correct: boolean; points: number }[]>([]);
  /** The estimate on the slider: null until it is touched. */
  const [guess, setGuess] = useState<number | null>(null);
  const [left, setLeft] = useState(PARTY_SECONDS);
  const qStart = useRef(Date.now());
  useGameScreen(phase !== 'final');

  const q = game.questions[turn]?.[who]?.[qi];
  const round: MatchRound | null = useMemo(() => (q && !isEstimate(q) ? { ...q, index: qi, correct: null, target: null, startedAt: null, revealedAt: null } : null), [q, qi]);

  const seconds = q ? partySeconds(q) : PARTY_SECONDS;
  const expire = useRef<() => void>(() => {});
  // time up: a number that is already on the slider counts
  expire.current = () => (q && isEstimate(q) ? estimate() : answer(-1));
  useEffect(() => {
    if (phase !== 'question' || picked !== null) return;
    const id = setInterval(() => {
      const s = Math.max(0, seconds - Math.floor((Date.now() - qStart.current) / 1000));
      setLeft(s);
      if (s === 0) expire.current();
    }, 250);
    return () => clearInterval(id);
  }, [phase, picked, qi]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (i: number) => {
    if (!q || isEstimate(q) || picked !== null) return;
    const ms = Date.now() - qStart.current;
    const ok = i === q.correct;
    setPicked(i);
    if (ok) sfx.correct(); else sfx.wrong();
    setPlayers((ps) => ps.map((p, j) => (j === who ? addAnswer(p, ok, ms) : p)));
    setTurnLog((l) => [...l, { correct: ok, points: partyPoints(ok, ms) }]);
  };
  const estimate = () => {
    if (!q || !isEstimate(q) || picked !== null) return;
    const ms = Date.now() - qStart.current;
    const { score, correct } = guess === null ? { score: 0, correct: false } : estimateScore(q, guess);
    const points = estimatePoints(score, correct, ms);
    setPicked(guess === null ? -1 : 0);
    if (correct) sfx.correct(); else sfx.wrong();
    setPlayers((ps) => ps.map((p, j) => (j === who ? addAnswer(p, correct, ms, points, ESTIMATE_SECONDS) : p)));
    setTurnLog((l) => [...l, { correct, points }]);
  };
  const next = () => {
    if (qi + 1 < PER_TURN && game.questions[turn][who][qi + 1]) {
      setQi(qi + 1); setPicked(null); setGuess(null); setLeft(partySeconds(game.questions[turn][who][qi + 1])); qStart.current = Date.now();
    } else setPhase('turnEnd');
  };
  const nextPlayer = () => {
    setTurnLog([]); setQi(0); setPicked(null); setGuess(null);
    if (who + 1 < players.length) { setWho(who + 1); setPhase('handoff'); return; }
    if (turn + 1 < game.turns) { setTurn(turn + 1); setWho(0); setPhase('handoff'); return; }
    setPhase('final');
    sfx.finish();
    useProgress.getState().bumpCounter('party:played');
  };
  const begin = () => { setPhase('question'); setLeft(seconds); qStart.current = Date.now(); };

  const me = players[who];
  const header = (
    <div className="mb-4 flex items-center gap-3">
      <button className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={onExit} aria-label={t('quiz.stop')}><X className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1 text-sm font-semibold text-muted">{t('party.round', { n: turn + 1, total: game.turns })}</div>
      <ol className="flex gap-1.5 overflow-x-auto">
        {players.map((p, i) => <li key={i} className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${i === who && phase !== 'final' ? 'bg-accent text-white' : 'bg-raised'}`}>{p.name} · {p.score}</li>)}
      </ol>
    </div>
  );

  if (phase === 'final') {
    const scores = partyScores(players);
    return (
      <div className="mx-auto max-w-3xl" data-testid="party-final">
        <Confetti show />
        <BackButton className="mb-1" />
        <section className="card card-pad space-y-4 text-center">
          <h2 className="h-display text-3xl">{t('party.winner', { name: scores.filter((s) => s.rank === 1).map((s) => s.name).join(' & ') })}</h2>
          <Podium scores={scores} />
          <ol className="space-y-1.5 text-left">
            {scores.map((s) => <li key={s.uid} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm"><span className="w-5 font-bold">{s.rank}</span><span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span><span className="text-muted">{t('party.correctN', { n: s.correct, total: s.answered })}</span><span className="w-14 text-right font-bold text-accent">{s.score}</span></li>)}
          </ol>
          <div className="flex flex-wrap justify-center gap-2">
            <button className="btn-primary" onClick={onAgain}><RotateCcw className="h-4 w-4" />{t('party.again')}</button>
            <button className="btn-secondary" onClick={onExit}>{t('party.newGame')}</button>
          </div>
        </section>
      </div>
    );
  }

  if (phase === 'handoff') {
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        <motion.section key={`${turn}-${who}`} className="card card-pad grid min-h-[50vh] place-items-center text-center" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} data-testid="party-handoff">
          <div className="space-y-4">
            <Smartphone className="mx-auto h-12 w-12 text-accent" />
            <p className="text-muted">{t('party.passTo')}</p>
            <h2 className="h-display text-4xl">{me.name}</h2>
            <button className="btn-primary px-6 py-3 text-base" onClick={begin} data-testid="party-go">{t('party.ready', { name: me.name })}<ArrowRight className="h-5 w-5" /></button>
          </div>
        </motion.section>
      </div>
    );
  }

  if (phase === 'turnEnd') {
    const pts = turnLog.reduce((a, l) => a + l.points, 0);
    const last = who + 1 >= players.length && turn + 1 >= game.turns;
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        <section className="card card-pad space-y-4 text-center" data-testid="party-turn-end">
          <h2 className="h-display text-2xl">{t('party.turnDone', { name: me.name })}</h2>
          <div className="flex justify-center gap-1.5 text-2xl">{turnLog.map((l, i) => <span key={i}>{l.correct ? '🟩' : '🟥'}</span>)}</div>
          <p className="text-lg font-semibold">{t('party.turnScore', { n: turnLog.filter((l) => l.correct).length, total: turnLog.length, pts })}</p>
          <button className="btn-primary" onClick={nextPlayer} data-testid="party-next-player">
            {last ? t('party.showWinner') : t('party.nextPlayer', { name: who + 1 < players.length ? players[who + 1].name : players[0].name })}<ArrowRight className="h-4 w-4" />
          </button>
        </section>
      </div>
    );
  }

  if (!q) return null;
  const last = turnLog[turnLog.length - 1];
  return (
    <div className="mx-auto max-w-3xl">
      {header}
      <section className="card card-pad space-y-4" data-testid="party-question">
        <div className="flex items-center justify-between gap-3">
          <span className="label">{me.name} · {qi + 1}/{PER_TURN}</span>
          <span className={`rounded-full px-3 py-1 font-mono font-bold ${left <= 5 ? 'bg-bad/10 text-bad' : 'bg-accent/10 text-accent'}`} role="timer">{left}s</span>
        </div>
        <ProgressBar value={1 - left / seconds} color={left <= 5 ? 'bg-bad' : 'bg-accent'} />
        {isEstimate(q) ? (
          <>
            <h2 className="h-display text-2xl">{q.title}</h2>
            {(q.prompt?.type === 'flag' || q.prompt?.type === 'photo') && <div className="party-prompt"><PromptView prompt={q.prompt} /></div>}
            {picked === null ? (
              <>
                <EstimateSlider q={q} value={guess} onChange={setGuess} onSubmit={estimate} label={q.title} />
                <button className="btn-primary min-h-[48px] w-full text-base" disabled={guess === null} onClick={estimate} data-testid="estimate-submit"><Check className="h-5 w-5" />{guess === null ? t('est.start') : t('est.submit')}</button>
              </>
            ) : (
              <>
                <EstimateResult q={q} value={guess} />
                {q.explain && <p className="text-sm text-muted">{q.explain}</p>}
              </>
            )}
          </>
        ) : round && (<>
        <h2 className="h-display text-2xl">{q.prompt[lang]}</h2>
        <QuestionVisual round={round} />
        <div className="grid gap-3 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const shown = picked !== null;
            return (
              <button key={i} disabled={shown} onClick={() => answer(i)}
                className={`rounded-2xl border-2 p-4 text-left text-base font-semibold transition ${shown && i === q.correct ? 'border-accent bg-accent/10' : shown && i === picked ? 'border-bad bg-bad/10' : 'border-line hover:border-accent/50'} disabled:cursor-default`}>
                <span className="mr-2 text-muted">{String.fromCharCode(65 + i)}.</span>
                {q.kind === 'flag-pick' ? <Flag code={o.nl} alt={String.fromCharCode(65 + i)} className="inline-block h-12 w-auto rounded align-middle shadow-sm" /> : o[lang]}
                {shown && i === q.correct && <Check className="ml-2 inline h-4 w-4 text-accent" />}
              </button>
            );
          })}
        </div>
        </>)}
        {picked !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className={`font-bold ${last?.correct ? 'text-good' : last?.points ? 'text-warn' : 'text-bad'}`}>{last?.correct ? `${t('quiz.correct')} +${last.points}` : last?.points ? `${t('est.near')} +${last.points}` : picked === -1 ? t('multi.timeUp') : t('quiz.wrong')}</span>
            <button className="btn-primary" onClick={next} autoFocus data-testid="party-next">{t('quiz.next')}<ArrowRight className="h-4 w-4" /></button>
          </div>
        )}
      </section>
    </div>
  );
}
