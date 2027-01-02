import { useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, Check, Flag as FlagIcon, Hourglass, RotateCcw, Shuffle, Map as MapIcon, Share2, Type, X, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAtlas } from '@/data/atlas';
import { LOST_STATES, OLD_NAMES, type LostState } from '@/data/history';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGameRun, useGo } from '@/hooks/useGameRun';
import { BackButton, Confetti, CountryInput, Modal, PageHeader } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type CountryMark } from '@/components/map/WorldMap';
import { HISTORY_GAMES, historyRound, historyView, historyXp, levelRound, openHistory, packHistory, recentHistory, rememberHistory, stateKey, stateScore, statesSolved, subject, type HistoryGame, type HistoryQuestion } from '@/lib/history';
import { GameBar, GameLevelResult, Halfway, LevelsOrFree, saveGameLevel, useLevelRun } from '@/components/GameLevels';
import type { GameLevel, GameOutcome } from '@/lib/gameLevels';
import { freeKey, loadGame } from '@/lib/gameResume';
import { randomRng } from '@/lib/random';
import { scoreGrid, shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';

const ICONS: Record<HistoryGame, LucideIcon> = { mix: Shuffle, states: MapIcon, names: Type };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function TimeTravelPage() {
  const { t } = useT();
  const go = useGo();
  const [run, setRun] = useState<{ game: HistoryGame; n: number } | null>(() => { const game = HISTORY_GAMES.find((g) => g === go); return game && loadGame(freeKey('history', game)) ? { game, n: 1 } : null; });
  const [album, setAlbum] = useState(false);
  useBackHandler((run || album) && (() => { setRun(null); setAlbum(false); }));
  const level = useLevelRun('history', go);
  const records = useProgress((s) => s.records);
  if (level.run) return <HistoryGameScreen key={`l${level.run.n}`} game="mix" level={{ def: level.run.def, onPlay: level.play, onLevels: level.stop }} onExit={level.stop} />;
  if (run) return <HistoryGameScreen key={run.n} game={run.game} onRestart={() => setRun({ game: run.game, n: run.n + 1 })} onExit={() => setRun(null)} />;
  if (album) return <Album />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={t('nav.quizzes')} title={t('history.title')} subtitle={t('history.subtitle')} icon={<Hourglass className="h-6 w-6" />} />
      <LevelsOrFree game="history" onPlay={level.play} place={() => t('history.game.mix')} count={(d) => t('levels.questions', { n: d.count })}><div className="grid gap-3 sm:grid-cols-3">
        {HISTORY_GAMES.map((g) => {
          const I = ICONS[g];
          const best = records[`history:best:${g}`]?.value;
          return (
            <button key={g} type="button" onClick={() => setRun({ game: g, n: 1 })} data-testid={`history-${g}`} className="card flex items-center gap-3 p-4 text-left transition hover:border-accent/40 hover:shadow-lift sm:flex-col sm:items-start">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><I className="h-5 w-5" /></span>
              <span className="min-w-0"><span className="block font-display text-base font-semibold leading-tight">{t(`history.game.${g}`)}</span><span className="mt-0.5 block text-xs text-muted">{t(`history.game.${g}.text`)}</span>
                <Halfway id={freeKey('history', g)} className="mt-1" />
                {best !== undefined && <span className="mt-1 block text-xs font-semibold text-faint">{t('draw.best', { pct: best })}</span>}</span>
            </button>
          );
        })}
      </div></LevelsOrFree>
      <button type="button" onClick={() => setAlbum(true)} data-testid="history-album" className="card mt-3 flex w-full items-center gap-3 p-4 text-left transition hover:border-accent/40 hover:shadow-lift">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sand/20 text-sand"><BookOpen className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block font-display text-base font-semibold">{t('history.album')}</span><span className="block text-xs text-muted">{t('history.albumText', { n: statesSolved(records), total: LOST_STATES.length })}</span></span>
        <ArrowRight className="h-5 w-5 shrink-0 text-muted" />
      </button>
      <Link to="/old-flags" data-testid="history-old-flags" className="card mt-3 flex w-full items-center gap-3 p-4 text-left transition hover:border-accent/40 hover:shadow-lift">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><FlagIcon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block font-display text-base font-semibold">{t('oldflags.title')}</span><span className="block text-xs text-muted">{t('games.oldflags')}</span></span>
        <ArrowRight className="h-5 w-5 shrink-0 text-muted" />
      </Link>
    </div>
  );
}

const stateMarks = (s: LostState): Record<string, CountryMark> => ({ ...Object.fromEntries((s.partly ?? []).map((id) => [id, 'hint' as const])), ...Object.fromEntries(s.now.map((id) => [id, 'correct' as const])) });

/** All former countries and names, to read through. */
function Album() {
  const atlas = useAtlas();
  const { t, lang, name } = useT();
  const records = useProgress((s) => s.records);
  const [open, setOpen] = useState<LostState | null>(null);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={t('history.title')} title={t('history.album')} icon={<BookOpen className="h-6 w-6" />} />
      <ul className="grid gap-2 sm:grid-cols-2">
        {LOST_STATES.map((s) => (
          <li key={s.id}><button type="button" onClick={() => setOpen(s)} data-testid={`album-${s.id}`} className="card flex w-full items-center gap-3 p-3 text-left transition hover:border-accent/40">
            <span className="min-w-0 flex-1"><span className="block font-semibold leading-tight">{cap(s[lang])}</span><span className="text-xs text-muted">{s.from}–{s.to}</span></span>
            {(records[stateKey(s.id)]?.value ?? 0) >= 100 && <Check className="h-4 w-4 shrink-0 text-good" aria-label={t('history.solved')} />}
          </button></li>
        ))}
      </ul>
      <h2 className="h-display mb-2 mt-6 text-xl">{t('history.oldNames')}</h2>
      <ul className="card divide-y divide-line text-sm">
        {OLD_NAMES.map((o) => <li key={o.c} className="flex items-center gap-3 px-4 py-2.5"><Flag code={atlas.byId.get(o.c)?.cca2} className="h-4 w-6 shrink-0 rounded-sm" /><span className="min-w-0 flex-1">{cap(o[lang])} <span className="text-muted">→ {name(atlas.byId.get(o.c))}</span></span><span className="shrink-0 text-xs tabular-nums text-faint">{o.until}</span></li>)}
      </ul>
      <div className="mt-5"><BackButton /></div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? cap(open[lang]) : ''} wide>
        {open && <><div className="h-64 overflow-hidden rounded-xl sm:h-80"><WorldMap layer="plain" marks={stateMarks(open)} focusIds={open.id === 'ussr' ? historyView(atlas, open) : open.now} focusMaxZoom={7} /></div><StateFacts s={open} /></>}
      </Modal>
    </div>
  );
}

function StateFacts({ s }: { s: LostState }) {
  const atlas = useAtlas();
  const { t, lang, name } = useT();
  const names = (ids: string[]) => ids.map((id) => name(atlas.byId.get(id))).join(', ');
  return (
    <div className="mt-3 space-y-1.5 text-sm">
      <p><b>{s.from}–{s.to}.</b> {s.story[lang]}</p>
      <p className="text-muted"><span className="mr-1 inline-block h-2.5 w-4 rounded-sm" style={{ background: 'var(--good-fill)' }} />{t('history.now', { names: names(s.now) })}</p>
      {!!s.partly?.length && <p className="text-muted"><span className="mr-1 inline-block h-2.5 w-4 rounded-sm" style={{ background: 'var(--hint-fill)' }} />{t('history.partly', { names: names(s.partly) })}</p>}
    </div>
  );
}

interface Given { q: HistoryQuestion; score: number; text: string }

interface LevelProps { def: GameLevel<'history'>; onPlay: (d: GameLevel<'history'>) => void; onLevels: () => void }
function HistoryGameScreen({ game, level, onRestart, onExit }: { game: HistoryGame; level?: LevelProps; onRestart?: () => void; onExit: () => void }) {
  const atlas = useAtlas();
  const { t, lang, name } = useT();
  const run = useGameRun<HistoryQuestion, Given, string[]>(level ? level.def.id : freeKey('history', game), {
    fresh: () => (level ? levelRound(level.def.data.ask, randomRng()) : historyRound(game, randomRng(), recentHistory())), pack: packHistory, open: openHistory,
    save: ({ score, text }) => ({ score, text }), restore: (q, a: Omit<Given, 'q'>) => ({ ...a, q }), draft: [],
  });
  const { round, given, setGiven, i, done, draft: tapped, setDraft: setTapped } = run;
  const [out, setOut] = useState<GameOutcome | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const q = round[i];
  const answer = given[i];
  useGameScreen(!done, i);

  const give = (score: number, text = '') => {
    if (answer) return;
    const list = [...given, { q, score, text }];
    setGiven(list);
    if (score >= 0.999) sfx.correct(); else sfx.wrong();
    const st = useProgress.getState();
    if (q.k === 'state') st.setRecord(stateKey(q.state.id), Math.round(score * 100));
    if (list.length === round.length) finish(list, false);
  };
  /** Counts the round. `early`: stopped before the last question; in a level the open questions then count as wrong. */
  const finish = (list: Given[], early: boolean) => {
    run.finish(early);
    const st = useProgress.getState();
    if (!level) rememberHistory(list.map((g) => subject(g.q)));
    st.addGameResult(list.reduce((n, g) => n + historyXp(g.score), 0), {
      'history:rounds': 1, 'history:names': list.filter((g) => g.q.k === 'name' && g.score === 1).length, ...(game === 'mix' && !level && !early && list.every((g) => g.score >= 0.999) ? { 'history:flawless': 1 } : {}),
    });
    const score = list.reduce((n, g) => n + g.score, 0) / (level ? round.length : list.length);
    if (level) setOut(saveGameLevel(level.def, score));
    else if (!early) st.setRecord(`history:best:${game}`, Math.round(score * 100));
    if (early) sfx.finish();
    checkAchievements(atlas);
  };
  const next = () => { if (i + 1 >= round.length) sfx.finish(); run.next(); };
  const title = (x: HistoryQuestion) => (x.k === 'name' ? x.name[lang] : x.k === 'city' ? x.city.old[lang] : x.state[lang]);

  if (done) {
    const right = given.filter((g) => g.score >= 0.999).length;
    const total = level ? round.length : given.length;
    const pct = Math.round((given.reduce((n, g) => n + g.score, 0) / total) * 100);
    const share = async () => setShared(await shareText(`⏳ GeoAtlas · ${t('history.title')}${level ? ` · ${t('levels.level', { n: level.def.n })}` : ''}\n${right}/${total} · ${pct}%\n${scoreGrid(given.map((g) => g.score))}`));
    return (
      <div className="mx-auto max-w-3xl">
        <Confetti show={right === total} />
        <PageHeader eyebrow={t('nav.quizzes')} title={t('history.title')} icon={<Hourglass className="h-6 w-6" />} />
        <div className="card p-5 sm:p-6" data-testid="history-result">
          <div className="flex items-end justify-between gap-3"><div><div className="stat-value">{pct}%</div><div className="text-sm text-muted">{t('history.right', { n: right, total })}</div></div><div className="font-display text-xl font-semibold text-accent">+{given.reduce((n, g) => n + historyXp(g.score), 0)} XP</div></div>
          <div className="mt-4 flex flex-wrap gap-2">
            {!level && <button className="btn-primary" onClick={onRestart} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>}
            <button className="btn-secondary" onClick={share}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
          </div>
        </div>
        {level && out && <GameLevelResult def={level.def} out={out} onPlay={level.onPlay} onLevels={level.onLevels} />}
        <ul className="card mt-4 divide-y divide-line text-sm">
          {given.map((g, n) => (
            <li key={n} className="flex items-start gap-3 px-4 py-3">{g.score >= 0.999 ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-good" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-bad" />}
              <span><b>{cap(title(g.q))}</b> <span className="text-muted">{g.q.k === 'name' ? `→ ${name(atlas.byId.get(g.q.name.c))}` : g.q.k === 'city' ? `→ ${g.q.city.now[lang]}` : g.q.k === 'year' ? `→ ${g.q.state.to}` : `${Math.round(g.score * 100)}%`}</span></span></li>
          ))}
        </ul>
        <div className="mt-5"><BackButton /></div>
      </div>
    );
  }

  const nextButton = <button className="btn-primary w-full sm:w-auto" onClick={next} data-testid="history-next">{i + 1 >= round.length ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" /></button>;
  const verdict = (children: ReactNode) => answer && (
    <div className={`mt-3 rounded-xl p-4 ${answer.score >= 0.999 ? 'bg-good/15' : answer.score > 0 ? 'bg-warn/15' : 'bg-bad/15'}`} role="status" data-testid="history-feedback">
      <div className="mb-1 flex items-center gap-2 font-bold">{answer.score >= 0.999 ? <Check className="h-5 w-5 text-good" /> : <X className="h-5 w-5 text-bad" />}
        {answer.score >= 0.999 ? t('quiz.correct') : answer.score > 0 ? t('quiz.partial', { pct: Math.round(answer.score * 100) }) : t('quiz.wrong')}</div>
      {children}
      <div className="mt-3 flex justify-end">{nextButton}</div>
    </div>
  );
  const choice = (key: string, label: string, right: boolean) => (
    <button key={key} type="button" disabled={!!answer} onClick={() => give(right ? 1 : 0, key)} data-right={right || undefined}
      className={`rounded-xl border-2 p-4 text-center font-semibold transition ${answer && right ? 'border-good bg-good/15' : answer?.text === key ? 'border-bad bg-bad/15' : 'border-line bg-surface enabled:hover:border-accent'}`}>{label}</button>
  );

  const marks: Record<string, CountryMark> = {};
  if (q.k === 'state') {
    if (!answer) for (const id of tapped) marks[id] = 'chosen';
    else {
      for (const id of q.state.partly ?? []) marks[id] = 'hint';
      for (const id of q.state.now) marks[id] = tapped.includes(id) ? 'correct' : 'target';
      for (const id of tapped) if (!marks[id]) marks[id] = 'wrong';
    }
  }
  return (
    <div className="mx-auto max-w-3xl" data-testid="history-play" data-kind={q.k}>
      <GameBar answered={given.length} total={round.length} at={Math.min(i + 1, round.length)} resumedAt={run.resumedAt} testId="history-stop" onExit={onExit} onFinish={() => finish(given, true)} />
      {q.k === 'state' && <>
        <h1 className="h-display text-xl sm:text-2xl">{t('history.q.state', { name: q.state[lang] })}</h1>
        <p className="mb-3 mt-1 text-sm text-muted">{q.state.from}–{q.state.to} · {t('history.tapN', { n: q.state.now.length })}</p>
        <div className="card h-[48vh] min-h-[280px] overflow-hidden"><WorldMap key={q.state.id} layer="plain" quiz={!answer} marks={marks} showLabels={!!answer} focusIds={historyView(atlas, q.state)}
          onCountryClick={(id) => { if (!answer && atlas.playable.some((c) => c.id === id)) setTapped((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])); }} /></div>
        {!answer && <div className="mt-3 flex items-center justify-between gap-3"><span className="text-sm font-semibold tabular-nums">{t('history.chosen', { n: tapped.length, total: q.state.now.length })}</span><button className="btn-primary" disabled={!tapped.length} onClick={() => give(stateScore(q.state, tapped))} data-testid="history-check"><Check className="h-4 w-4" />{t('quiz.check')}</button></div>}
        {verdict(<StateFacts s={q.state} />)}
      </>}
      {q.k === 'year' && <>
        <h1 className="h-display mb-4 text-xl sm:text-2xl">{t('history.q.year', { name: q.state[lang] })}</h1>
        <div className="grid grid-cols-2 gap-3">{q.options.map((y) => choice(String(y), String(y), y === q.state.to))}</div>
        {verdict(<StateFacts s={q.state} />)}
      </>}
      {q.k === 'city' && <>
        <h1 className="h-display mb-4 text-xl sm:text-2xl">{t('history.q.city', { name: q.city.old[lang] })}</h1>
        <div className="grid grid-cols-2 gap-3">{q.options.map((c) => choice(c.old.en, c.now[lang], c === q.city))}</div>
        {verdict(<p className="text-sm">{t('history.cityFact', { old: q.city.old[lang], now: q.city.now[lang], country: name(atlas.byId.get(q.city.c)), year: q.city.until })}</p>)}
      </>}
      {q.k === 'name' && <>
        <h1 className="h-display mb-4 text-xl sm:text-2xl">{t('history.q.name', { name: q.name[lang] })}</h1>
        {!answer && <div className="space-y-2"><CountryInput key={i} onPick={(c) => give(c.id === q.name.c ? 1 : 0, c.id)} /><button type="button" className="btn-ghost text-sm" onClick={() => give(0)}>{t('regions.dontKnow')}</button></div>}
        {verdict(<div className="text-sm">
          {answer && answer.score < 1 && answer.text && <p className="text-muted">{t('regions.youTyped', { name: name(atlas.byId.get(answer.text)) })}</p>}
          <p className="flex items-center gap-2 text-base font-semibold"><Flag code={atlas.byId.get(q.name.c)?.cca2} className="h-4 w-6 rounded-sm" />{name(atlas.byId.get(q.name.c))}</p>
          <p className="mt-1">{t('history.until', { name: cap(q.name[lang]), year: q.name.until })} {q.name.note[lang]}</p>
          <div className="mt-3 h-44 overflow-hidden rounded-xl"><WorldMap layer="plain" marks={{ [q.name.c]: 'correct' }} focusIds={[q.name.c, ...(atlas.byId.get(q.name.c)?.borders ?? [])]} focusMaxZoom={6} interactive={false} /></div>
        </div>)}
      </>}
    </div>
  );
}
