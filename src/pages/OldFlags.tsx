import { useState } from 'react';
import { ArrowRight, BookOpen, Check, Flag as FlagIcon, Images, Keyboard, RotateCcw, Share2, Shuffle, X, type LucideIcon } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { ALL_OLD, LOST_FLAGS, OLD_FLAGS, type LostFlag, type OldFlag } from '@/data/oldFlags';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGameRun, useGo } from '@/hooks/useGameRun';
import { BackButton, Confetti, CountryInput, Modal, PageHeader } from '@/components/ui';
import { GameBar, GameLevelResult, Halfway, LevelsOrFree, saveGameLevel, useLevelRun } from '@/components/GameLevels';
import { Flag } from '@/components/map/Silhouette';
import type { GameLevel, GameOutcome } from '@/lib/gameLevels';
import { OLD_FLAG_GAMES, flagKey, knownOldFlags, oldFlagLevel, oldFlagRound, oldFlagSrc, oldFlagXp, openOldFlag, packOldFlag, recentOldFlags, rememberOldFlags, type OldFlagGame, type OldFlagQuestion } from '@/lib/oldFlags';
import { freeKey, loadGame } from '@/lib/gameResume';
import { randomRng } from '@/lib/random';
import { scoreGrid, shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';

const ICONS: Record<OldFlagGame, LucideIcon> = { mix: Shuffle, pick: Images, type: Keyboard };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const isLost = (x: OldFlag | LostFlag): x is LostFlag => 'nl' in x;

function OldFlagImg({ id, className = '', alt }: { id: string; className?: string; alt: string }) {
  return <img src={oldFlagSrc(id)} alt={alt} decoding="async" className={`rounded-sm object-contain shadow-sm ring-1 ring-line ${className}`} />;
}

export default function OldFlagsPage() {
  const { t } = useT();
  const go = useGo();
  const [run, setRun] = useState<{ game: OldFlagGame; n: number } | null>(() => { const game = OLD_FLAG_GAMES.find((g) => g === go); return game && loadGame(freeKey('old-flags', game)) ? { game, n: 1 } : null; });
  const [album, setAlbum] = useState(false);
  useBackHandler((run || album) && (() => { setRun(null); setAlbum(false); }));
  const level = useLevelRun('old-flags', go);
  const records = useProgress((s) => s.records);
  if (level.run) return <Game key={`l${level.run.n}`} game="mix" level={{ def: level.run.def, onPlay: level.play, onLevels: level.stop }} onExit={level.stop} />;
  if (run) return <Game key={run.n} game={run.game} onRestart={() => setRun({ game: run.game, n: run.n + 1 })} onExit={() => setRun(null)} />;
  if (album) return <Album />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={t('nav.quizzes')} title={t('oldflags.title')} subtitle={t('oldflags.subtitle')} icon={<FlagIcon className="h-6 w-6" />} />
      <button type="button" onClick={() => setAlbum(true)} data-testid="old-flags-album" className="card mb-5 flex w-full items-center gap-3 p-4 text-left transition hover:border-accent/40 hover:shadow-lift">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sand/20 text-sand"><BookOpen className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block font-display text-base font-semibold">{t('oldflags.album')}</span><span className="block text-xs text-muted">{t('oldflags.albumText', { n: knownOldFlags(records), total: ALL_OLD.length })}</span></span>
        <ArrowRight className="h-5 w-5 shrink-0 text-muted" />
      </button>
      <LevelsOrFree game="old-flags" onPlay={level.play} place={(d) => t(`oldflags.level.${d.data.kind}`)} count={(d) => t('levels.questions', { n: d.count })}>
        <div className="grid gap-3 sm:grid-cols-3">
          {OLD_FLAG_GAMES.map((g) => {
            const I = ICONS[g];
            const best = records[`oldflags:best:${g}`]?.value;
            return (
              <button key={g} type="button" onClick={() => setRun({ game: g, n: 1 })} data-testid={`old-flags-${g}`} className="card flex items-center gap-3 p-4 text-left transition hover:border-accent/40 hover:shadow-lift sm:flex-col sm:items-start">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><I className="h-5 w-5" /></span>
                <span className="min-w-0"><span className="block font-display text-base font-semibold leading-tight">{t(`oldflags.game.${g}`)}</span><span className="mt-0.5 block text-xs text-muted">{t(`oldflags.game.${g}.text`)}</span>
                  <Halfway id={freeKey('old-flags', g)} className="mt-1" />
                  {best !== undefined && <span className="mt-1 block text-xs font-semibold text-faint">{t('draw.best', { pct: best })}</span>}</span>
              </button>
            );
          })}
        </div>
      </LevelsOrFree>
    </div>
  );
}

/** What there is to know about a flag, with today's flag next to it. */
function Facts({ x }: { x: OldFlag | LostFlag }) {
  const atlas = useAtlas();
  const { t, lang, name } = useT();
  const c = atlas.byId.get(x.c);
  return (
    <div className="text-sm">
      <div className="flex items-end gap-4">
        <figure><OldFlagImg id={x.id} alt={t('oldflags.alt')} className="h-16 w-auto max-w-32" /><figcaption className="mt-1 text-xs tabular-nums text-muted">{x.from}–{x.to}</figcaption></figure>
        {!isLost(x) && <figure><Flag code={c?.cca2} className="h-16 w-auto rounded-sm" /><figcaption className="mt-1 text-xs text-muted">{t('oldflags.now')}</figcaption></figure>}
      </div>
      <p className="mt-2"><b>{isLost(x) ? cap(x[lang]) : name(c)}.</b> {x.note[lang]}</p>
    </div>
  );
}

/** All old flags, to look through. */
function Album() {
  const atlas = useAtlas();
  const { t, lang, name } = useT();
  const records = useProgress((s) => s.records);
  const [open, setOpen] = useState<OldFlag | LostFlag | null>(null);
  const label = (x: OldFlag | LostFlag) => (isLost(x) ? cap(x[lang]) : name(atlas.byId.get(x.c)));
  const list = (flags: (OldFlag | LostFlag)[]) => (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {flags.slice().sort((a, b) => label(a).localeCompare(label(b), lang) || a.from - b.from).map((x) => (
        <li key={x.id}><button type="button" onClick={() => setOpen(x)} data-testid={`old-flag-${x.id}`} className="card flex h-full w-full flex-col p-3 text-left transition hover:border-accent/40">
          <span className="grid h-20 w-full place-items-center"><OldFlagImg id={x.id} alt="" className="max-h-20 w-auto max-w-full" /></span>
          <span className="mt-2 flex w-full items-start justify-between gap-1"><span className="min-w-0 hyphens-auto break-words text-sm font-semibold leading-tight">{label(x)}</span>{records[flagKey(x.id)] && <Check className="h-4 w-4 shrink-0 text-good" aria-label={t('oldflags.known')} />}</span>
          <span className="text-xs tabular-nums text-muted">{x.from}–{x.to}</span>
        </button></li>
      ))}
    </ul>
  );
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={t('oldflags.title')} title={t('oldflags.album')} icon={<BookOpen className="h-6 w-6" />} />
      {list(OLD_FLAGS)}
      <h2 className="h-display mb-3 mt-6 text-xl">{t('oldflags.lostTitle')}</h2>
      {list(LOST_FLAGS)}
      <p className="mt-5 text-xs text-faint">{t('oldflags.source')}</p>
      <div className="mt-5"><BackButton /></div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? label(open) : ''}>{open && <Facts x={open} />}</Modal>
    </div>
  );
}

interface Given { q: OldFlagQuestion; ok: boolean; /** the wrong answer, in words */ said: string; key: string }
interface LevelProps { def: GameLevel<'old-flags'>; onPlay: (d: GameLevel<'old-flags'>) => void; onLevels: () => void }

function Game({ game, level, onRestart, onExit }: { game: OldFlagGame; level?: LevelProps; onRestart?: () => void; onExit: () => void }) {
  const atlas = useAtlas();
  const { t, lang, name } = useT();
  const run = useGameRun<OldFlagQuestion, Given, null>(level ? level.def.id : freeKey('old-flags', game), {
    fresh: () => (level ? oldFlagLevel(level.def.data.ask, randomRng()) : oldFlagRound(atlas, game, randomRng(), recentOldFlags())), pack: packOldFlag, open: openOldFlag,
    save: ({ ok, said, key }) => ({ ok, said, key }), restore: (q, a: Omit<Given, 'q'>) => ({ ...a, q }), draft: null,
  });
  const { round, given, setGiven, i, done } = run;
  const [out, setOut] = useState<GameOutcome | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const q = round[i];
  const answer = given[i];
  useGameScreen(!done, i);
  const country = (id: string) => name(atlas.byId.get(id));
  const title = (x: OldFlag | LostFlag) => (isLost(x) ? cap(x[lang]) : country(x.c));
  const xp = given.reduce((n, g) => n + (g.ok ? oldFlagXp(g.q) : 0), 0);

  const give = (ok: boolean, key = '', said = '') => {
    if (answer) return;
    const list = [...given, { q, ok, key, said }];
    setGiven(list);
    if (ok) sfx.correct(); else sfx.wrong();
    const st = useProgress.getState();
    if (ok) st.setRecord(flagKey(q.flag.id), 1);
    if (list.length === round.length) finish(list, false);
  };
  /** Counts the round. `early`: stopped before the last question; in a level the open questions then count as wrong. */
  const finish = (list: Given[], early: boolean) => {
    run.finish(early);
    const st = useProgress.getState();
    const right = list.filter((g) => g.ok).length;
    st.addGameResult(list.reduce((n, g) => n + (g.ok ? oldFlagXp(g.q) : 0), 0), { 'oldflags:rounds': 1, ...(game === 'type' && !early && right === list.length ? { 'oldflags:flawless': 1 } : {}) });
    if (level) setOut(saveGameLevel(level.def, right / round.length));
    else { rememberOldFlags(list.map((g) => g.q.flag.id)); if (!early) st.setRecord(`oldflags:best:${game}`, Math.round((right / list.length) * 100)); }
    if (early) sfx.finish();
    checkAchievements(atlas);
  };
  const next = () => { if (i + 1 >= round.length) sfx.finish(); run.next(); };

  if (done) {
    const right = given.filter((g) => g.ok).length;
    const total = level ? round.length : given.length;
    const pct = Math.round((right / total) * 100);
    const share = async () => setShared(await shareText(`🏳️ GeoAtlas · ${t('oldflags.title')}${level ? ` · ${t('levels.level', { n: level.def.n })}` : ''}\n${right}/${total} · ${pct}%\n${scoreGrid(given.map((g) => (g.ok ? 1 : 0)))}`));
    return (
      <div className="mx-auto max-w-3xl">
        <Confetti show={right === total} />
        <PageHeader eyebrow={t('nav.quizzes')} title={t('oldflags.title')} icon={<FlagIcon className="h-6 w-6" />} />
        <div className="card p-5 sm:p-6" data-testid="old-flags-result">
          <div className="flex items-end justify-between gap-3"><div><div className="stat-value">{pct}%</div><div className="text-sm text-muted">{t('levels.score', { n: right, total })}</div></div><div className="font-display text-xl font-semibold text-accent">+{xp} XP</div></div>
          <div className="mt-4 flex flex-wrap gap-2">
            {!level && <button className="btn-primary" onClick={onRestart} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>}
            <button className="btn-secondary" onClick={share}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
          </div>
        </div>
        {level && out && <GameLevelResult def={level.def} out={out} onPlay={level.onPlay} onLevels={level.onLevels} />}
        <ul className="card mt-4 divide-y divide-line text-sm">
          {given.map((g, n) => (
            <li key={n} className="flex items-center gap-3 px-4 py-3">{g.ok ? <Check className="h-4 w-4 shrink-0 text-good" /> : <X className="h-4 w-4 shrink-0 text-bad" />}
              <OldFlagImg id={g.q.flag.id} alt="" className="h-7 w-10 shrink-0" /><span><b>{title(g.q.flag)}</b> <span className="text-muted">{g.q.flag.from}–{g.q.flag.to}</span></span></li>
          ))}
        </ul>
        <div className="mt-5"><BackButton /></div>
      </div>
    );
  }

  const tone = (right: boolean, key: string) => (answer && right ? 'border-good bg-good/15' : answer?.key === key && answer ? 'border-bad bg-bad/15' : 'border-line bg-surface enabled:hover:border-accent');
  const choice = (key: string, label: string, right: boolean) => (
    <button key={key} type="button" disabled={!!answer} onClick={() => give(right, key, label)} data-right={right || undefined} className={`rounded-xl border-2 p-4 text-center font-semibold transition ${tone(right, key)}`}>{label}</button>
  );
  return (
    <div className="mx-auto max-w-3xl" data-testid="old-flags-play" data-kind={q.k}>
      <GameBar answered={given.length} total={round.length} at={Math.min(i + 1, round.length)} resumedAt={run.resumedAt} testId="old-flags-stop" onExit={onExit} onFinish={() => finish(given, true)} />
      <h1 className="h-display mb-4 text-xl sm:text-2xl">{q.k === 'old' ? t('oldflags.q.old', { name: country(q.flag.c) }) : t(`oldflags.q.${q.k}`)}</h1>
      {q.k === 'old'
        ? <div className="grid grid-cols-2 gap-3">{q.options.map((x, n) => (
            <button key={x.id} type="button" disabled={!!answer} onClick={() => give(x === q.flag, x.id, country(x.c))} data-right={x === q.flag || undefined} aria-label={t('oldflags.option', { n: n + 1 })} className={`flex flex-col items-center justify-center rounded-xl border-2 p-3 transition ${tone(x === q.flag, x.id)}`}>
              <span className="grid h-24 w-full place-items-center sm:h-32"><OldFlagImg id={x.id} alt="" className="max-h-full w-auto max-w-full" /></span>
              {answer && <span className="mt-2 text-xs font-semibold">{country(x.c)}</span>}
            </button>))}</div>
        : <>
          <div className="card mb-4 flex flex-col items-center p-5"><OldFlagImg key={q.flag.id} id={q.flag.id} alt={t('oldflags.alt')} className="max-h-[26vh] w-auto max-w-full" /><span className="mt-3 text-sm font-semibold tabular-nums text-muted">{q.flag.from}–{q.flag.to}</span></div>
          {q.k === 'lost' ? <div className="grid grid-cols-2 gap-3">{q.options.map((x) => choice(x.id, cap(x[lang]), x === q.flag))}</div>
            : q.options ? <div className="grid grid-cols-2 gap-3">{q.options.map((id) => choice(id, country(id), id === q.flag.c))}</div>
              : !answer && <div className="space-y-2"><CountryInput key={i} onPick={(c) => give(c.id === q.flag.c, c.id, name(c))} dropUp /><button type="button" className="btn-ghost text-sm" onClick={() => give(false)}>{t('regions.dontKnow')}</button></div>}
        </>}
      {answer && (
        <div className={`mt-3 rounded-xl p-4 ${answer.ok ? 'bg-good/15' : 'bg-bad/15'}`} role="status" data-testid="old-flags-feedback">
          <div className="mb-2 flex items-center gap-2 font-bold">{answer.ok ? <Check className="h-5 w-5 text-good" /> : <X className="h-5 w-5 text-bad" />}{t(answer.ok ? 'quiz.correct' : 'quiz.wrong')}</div>
          {!answer.ok && q.k === 'now' && !q.options && answer.said && <p className="mb-2 text-sm text-muted">{t('regions.youTyped', { name: answer.said })}</p>}
          <Facts x={q.flag} />
          <div className="mt-3 flex justify-end"><button className="btn-primary w-full sm:w-auto" onClick={next} data-testid="old-flags-next">{i + 1 >= round.length ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" /></button></div>
        </div>
      )}
    </div>
  );
}
