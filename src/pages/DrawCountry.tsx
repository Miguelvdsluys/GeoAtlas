import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, PencilLine, RotateCcw, Share2, Star, Trash2, Undo2 } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGameRun, useGo } from '@/hooks/useGameRun';
import { BackButton, Confetti, CountryInput, PageHeader } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import {
  DRAW_LEVELS, countryOutline, decodeDrawing, drawPool, drawRound, drawScore, drawStars, drawXp, encodeDrawing, normalise, recentDrawn, rememberDrawn, type DrawLevel, type Outline, type Pt,
} from '@/lib/drawCountry';
import { GameBar, GameLevelResult, Halfway, LevelsOrFree, saveGameLevel, useLevelRun } from '@/components/GameLevels';
import type { GameLevel, GameOutcome } from '@/lib/gameLevels';
import { freeKey, loadGame } from '@/lib/gameResume';
import { randomRng, shuffle } from '@/lib/random';
import { APP_URL, shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';

const SIZE = 400;
const pathOf = (r: Pt[], close = true) => (r.length ? `M${r.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join('L')}${close ? 'Z' : ''}` : '');
const dOf = (o: Outline) => o.map((r) => pathOf(r)).join('');

/** One or two outlines laid on top of each other, each made equally large. */
function Overlay({ drawing, real, className = '', label }: { drawing?: Outline; real?: Outline; className?: string; label: string }) {
  const { d, r, box } = useMemo(() => {
    const d = drawing ? normalise(drawing) : [], r = real ? normalise(real) : [];
    const pts = [...d, ...r].flat();
    const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    const s = Math.max(x1 - x0, y1 - y0) * 1.1;
    return { d, r, box: [(x0 + x1 - s) / 2, (y0 + y1 - s) / 2, s, s].map((v) => v.toFixed(3)).join(' ') };
  }, [drawing, real]);
  return (
    <svg viewBox={box} className={className} role="img" aria-label={label}>
      {real && <path d={dOf(r)} className="draw-reveal fill-good/35 stroke-good" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
      {drawing && <path d={dOf(d)} className={real ? 'fill-accent/10 stroke-ink' : 'fill-accent/25 stroke-ink'} strokeWidth={2} strokeDasharray={real ? '5 4' : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
    </svg>
  );
}

/** The sheet you draw on with your finger or the mouse. Every line closes itself into a shape. */
function Sheet({ strokes, onChange, label }: { strokes: Outline; onChange: (o: Outline) => void; label: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [line, setLine] = useState<Pt[] | null>(null);
  const lineRef = useRef<Pt[] | null>(null);
  const pointer = useRef<number | null>(null);
  const at = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect();
    const c = (v: number) => Math.max(0, Math.min(SIZE, v));
    return [c(((e.clientX - r.left) / (r.width || 1)) * SIZE), c(((e.clientY - r.top) / (r.height || 1)) * SIZE)];
  };
  const put = (l: Pt[] | null) => { lineRef.current = l; setLine(l); };
  const end = (e: React.PointerEvent) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    const l = lineRef.current;
    put(null);
    if (!l || l.length < 4) return;
    const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]);
    // a tap or a tiny scratch is not a shape
    if (Math.max(...xs) - Math.min(...xs) < 6 && Math.max(...ys) - Math.min(...ys) < 6) return;
    onChange([...strokes, l]);
  };
  return (
    <svg ref={ref} viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto block aspect-square w-full max-w-[min(30rem,58vh)] cursor-crosshair touch-none select-none rounded-xl border-2 border-dashed border-line bg-raised" role="img" aria-label={label} data-testid="draw-sheet"
      onPointerDown={(e) => { if (pointer.current !== null) return; e.preventDefault(); pointer.current = e.pointerId; try { ref.current?.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } put([at(e)]); }}
      onPointerMove={(e) => {
        if (pointer.current !== e.pointerId || !lineRef.current) return;
        const p = at(e), last = lineRef.current[lineRef.current.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 2.5) put([...lineRef.current, p]);
      }}
      onPointerUp={end} onPointerCancel={(e) => { if (pointer.current === e.pointerId) { pointer.current = null; put(null); } }}>
      <path d={dOf(strokes)} className="fill-accent/25 stroke-ink" strokeWidth={2.5} strokeLinejoin="round" />
      {line && <path d={pathOf(line, false)} className="fill-none stroke-accent" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

const Stars = ({ n, size = 'h-4 w-4' }: { n: number; size?: string }) => <span className="flex gap-0.5 text-warn" aria-label={`${n}/3`}>{[0, 1, 2].map((i) => <Star key={i} className={`${size} ${i < n ? 'fill-current' : 'opacity-25'}`} />)}</span>;

export default function DrawCountryPage() {
  const atlas = useAtlas();
  const [params] = useSearchParams();
  const code = params.get('d');
  const guess = useMemo(() => decodeDrawing(atlas, code), [atlas, code]);
  const go = useGo();
  const [run, setRun] = useState<{ level: DrawLevel; seed: string } | null>(() => { const level = DRAW_LEVELS.find((l) => l === go); return level && loadGame(freeKey('draw', level)) ? { level, seed: String(Date.now()) } : null; });
  useBackHandler(!!run && (() => setRun(null)));
  const lvl = useLevelRun('draw', go);
  if (lvl.run) return <DrawGame key={`l${lvl.run.n}`} level="easy" seed="" ladder={{ def: lvl.run.def, onPlay: lvl.play, onLevels: lvl.stop }} onExit={lvl.stop} />;
  if (code && !run) return <GuessDrawing key={code} guess={guess} />;
  if (run) return <DrawGame key={run.seed} level={run.level} seed={run.seed} onRestart={() => setRun({ level: run.level, seed: String(Date.now()) })} onExit={() => setRun(null)} />;
  return <Start onPlay={lvl.play} onStart={(level) => setRun({ level, seed: String(Date.now()) })} />;
}

function Start({ onPlay, onStart }: { onPlay: LadderProps['onPlay']; onStart: (l: DrawLevel) => void }) {
  const atlas = useAtlas();
  const { t } = useT();
  const records = useProgress((s) => s.records);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={t('nav.quizzes')} title={t('draw.title')} subtitle={t('draw.subtitle')} icon={<PencilLine className="h-6 w-6" />} />
      <LevelsOrFree game="draw" onPlay={onPlay} place={(d) => t(`region.${d.data.region}` as never)} count={(d) => t('gameLevels.drawings', { n: d.count })}><div className="grid gap-3 sm:grid-cols-3">
        {DRAW_LEVELS.map((l) => {
          const best = records[`draw:best:${l}`]?.value;
          return (
            <button key={l} type="button" onClick={() => onStart(l)} data-testid={`draw-${l}`} className="card p-4 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift">
              <span className="block font-display text-lg font-semibold">{t(`draw.level.${l}`)}</span>
              <span className="mt-0.5 block text-sm text-muted">{t(`draw.level.${l}.text`)}</span>
              <Halfway id={freeKey('draw', l)} className="mt-2" />
              <span className="mt-2 block text-xs font-semibold text-faint">{best !== undefined ? t('draw.best', { pct: best }) : t('draw.pool', { n: drawPool(atlas, l).length })}</span>
            </button>
          );
        })}
      </div></LevelsOrFree>
      <p className="mt-5 text-sm text-muted">{t('draw.how')}</p>
    </div>
  );
}

interface Drawn { id: string; drawing: Outline; score: number }

interface LadderProps { def: GameLevel<'draw'>; onPlay: (d: GameLevel<'draw'>) => void; onLevels: () => void }
function DrawGame({ level, seed, ladder, onRestart, onExit }: { level: DrawLevel; seed: string; /** one of the fixed levels, instead of a drawn round */ ladder?: LadderProps; onRestart?: () => void; onExit: () => void }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const run = useGameRun<string, Drawn, Outline>(ladder ? ladder.def.id : freeKey('draw', level), {
    fresh: () => (ladder ? shuffle(ladder.def.data.ask, randomRng()) : drawRound(atlas, seed, level, recentDrawn())), pack: (x) => x, open: (x) => { if (!atlas.byId.has(x)) throw new Error(x); return x; },
    save: ({ drawing, score }) => ({ drawing: drawing.map((r) => r.map(([x, y]) => [Math.round(x), Math.round(y)])), score }), restore: (id, a: Omit<Drawn, 'id'>) => ({ ...a, id }), draft: [],
  });
  const { round, given: played, setGiven: setPlayed, i, done, draft: strokes, setDraft: setStrokes } = run;
  const [out, setOut] = useState<GameOutcome | null>(null);
  const revealed = played.length > i;
  useGameScreen(!done, i);
  const id = round[i];
  const country = atlas.byId.get(id ?? '');

  const check = () => {
    if (revealed || !strokes.length) return;
    const score = drawScore(strokes, countryOutline(atlas, id));
    const list = [...played, { id, drawing: strokes, score }];
    setPlayed(list);
    rememberDrawn(id);
    if (score >= 0.65) sfx.correct(); else sfx.wrong();
    const st = useProgress.getState();
    if (score >= 0.85) st.bumpCounter('draw:great');
    st.setRecord('draw:top', Math.round(score * 100));
    if (list.length === round.length) finish(list, false);
    else checkAchievements(atlas);
  };
  /** Counts the round. `early`: stopped before the last drawing; in a level the others then count as 0%. */
  const finish = (list: Drawn[], early: boolean) => {
    run.finish(early);
    const st = useProgress.getState();
    const avg = list.reduce((n, p) => n + p.score, 0) / (ladder ? round.length : list.length);
    st.addGameResult(list.reduce((n, p) => n + drawXp(p.score), 0), { 'draw:rounds': 1 });
    if (ladder) setOut(saveGameLevel(ladder.def, avg));
    else if (!early) st.setRecord(`draw:best:${level}`, Math.round(avg * 100));
    if (early) sfx.finish();
    checkAchievements(atlas);
  };
  const next = () => { if (i + 1 >= round.length) sfx.finish(); run.next(); };

  if (done) {
    const avg = played.reduce((n, p) => n + p.score, 0) / (ladder ? round.length : played.length);
    return (
      <div className="mx-auto max-w-3xl">
        <Confetti show={avg >= 0.85} />
        <PageHeader eyebrow={t('nav.quizzes')} title={t('draw.title')} icon={<PencilLine className="h-6 w-6" />} />
        <div className="card p-5 sm:p-6" data-testid="draw-result">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><div className="label">{t('draw.average')}</div><div className="stat-value">{Math.round(avg * 100)}%</div></div>
            <div className="flex flex-col items-end gap-1">{!ladder && <Stars n={drawStars(avg)} size="h-7 w-7" />}<span className="font-display text-xl font-semibold text-accent">+{played.reduce((n, p) => n + drawXp(p.score), 0)} XP</span></div>
          </div>
          {!ladder && <button className="btn-primary mt-4" onClick={onRestart} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>}
        </div>
        {ladder && out && <GameLevelResult def={ladder.def} out={out} onPlay={ladder.onPlay} onLevels={ladder.onLevels} />}
        <h2 className="h-display mb-2 mt-6 text-xl">{t('draw.yours')}</h2>
        <p className="mb-3 text-sm text-muted">{t('draw.shareText')}</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {played.map((p) => (
            <li key={p.id} className="card p-3">
              <Overlay drawing={p.drawing} real={countryOutline(atlas, p.id)} className="aspect-square w-full" label={t('draw.compare', { name: name(atlas.byId.get(p.id)) })} />
              <div className="mt-1 truncate text-sm font-semibold">{name(atlas.byId.get(p.id))}</div>
              <div className="flex items-center justify-between text-xs text-muted"><span>{Math.round(p.score * 100)}%</span><Stars n={drawStars(p.score)} size="h-3.5 w-3.5" /></div>
              <ShareDrawing p={p} />
            </li>
          ))}
        </ul>
        <div className="mt-5"><BackButton /></div>
      </div>
    );
  }
  const last = played[i];
  return (
    <div className="mx-auto max-w-3xl">
      <GameBar answered={played.length} total={round.length} at={Math.min(i + 1, round.length)} resumedAt={run.resumedAt} testId="draw-stop" onExit={onExit} onFinish={() => finish(played, true)} />
      <h1 className="h-display flex items-center gap-2.5 text-2xl sm:text-3xl" data-testid="draw-question" data-id={id}><Flag code={country?.cca2} className="h-6 w-9 shrink-0 rounded-sm" />{t('draw.question', { name: name(country) })}</h1>
      <div className="card mt-3 p-3 sm:p-5">
        {revealed && last
          ? <Overlay drawing={last.drawing} real={countryOutline(atlas, id)} className="mx-auto block aspect-square w-full max-w-[min(30rem,52vh)]" label={t('draw.compare', { name: name(country) })} />
          : <Sheet strokes={strokes} onChange={setStrokes} label={t('draw.sheet')} />}
        {revealed && last ? (
          <div className="mt-3 flex flex-wrap items-center gap-3" role="status" data-testid="draw-feedback">
            <div className="min-w-0 flex-1">
              <div className="text-lg font-bold">{t('draw.match', { pct: Math.round(last.score * 100) })}</div>
              <div className="flex items-center gap-2 text-sm"><Stars n={drawStars(last.score)} /><span className="text-accent">+{drawXp(last.score)} XP</span></div>
              <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted"><span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-good/50" />{t('draw.real')}</span><span><span className="mr-1 inline-block w-4 border-t-2 border-dashed border-ink align-middle" />{t('draw.mine')}</span></div>
            </div>
            <button className="btn-primary" onClick={next} data-testid="draw-next">{i + 1 >= round.length ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" /></button>
          </div>
        ) : (
          <>
            <p className="mt-3 text-center text-sm text-muted">{t('draw.hint')}</p>
            <div className="mt-3 flex items-center gap-2">
              <button className="btn-secondary" disabled={!strokes.length} onClick={() => setStrokes(strokes.slice(0, -1))} aria-label={t('draw.undo')}><Undo2 className="h-4 w-4" /></button>
              <button className="btn-secondary" disabled={!strokes.length} onClick={() => setStrokes([])} aria-label={t('draw.clear')}><Trash2 className="h-4 w-4" /></button>
              <button className="btn-primary ml-auto" disabled={!strokes.length} onClick={check} data-testid="draw-check"><Check className="h-4 w-4" />{t('draw.done')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Sends a link with the drawing; the friend has to guess which country it is. */
function ShareDrawing({ p }: { p: Drawn }) {
  const { t } = useT();
  const [state, setState] = useState<string | null>(null);
  const share = async () => setState(await shareText(`✏️ GeoAtlas · ${t('draw.challenge')}`, `${APP_URL}/draw-country?d=${encodeDrawing(p.id, p.drawing)}`));
  return <button className="btn-secondary mt-2 w-full px-2 text-xs" onClick={share} data-testid={`share-${p.id}`}><Share2 className="h-3.5 w-3.5" />{state === 'copied' ? t('share.copied') : t('draw.share')}</button>;
}

/** Opened from a friend's link: which country did they draw? */
function GuessDrawing({ guess }: { guess: ReturnType<typeof decodeDrawing> }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const [, setParams] = useSearchParams();
  const [tries, setTries] = useState<string[]>([]);
  const [over, setOver] = useState<'right' | 'shown' | null>(null);
  const toGame = () => setParams({}, { replace: true });
  if (!guess) return (
    <div className="mx-auto max-w-xl"><PageHeader title={t('draw.title')} icon={<PencilLine className="h-6 w-6" />} />
      <div className="card p-5"><p className="text-muted">{t('draw.badLink')}</p><button className="btn-primary mt-4" onClick={toGame}>{t('draw.tryIt')}</button></div></div>
  );
  const real = countryOutline(atlas, guess.id);
  return (
    <div className="mx-auto max-w-xl">
      <Confetti show={over === 'right'} />
      <PageHeader eyebrow={t('draw.title')} title={t('draw.guessTitle')} subtitle={t('draw.guessText')} icon={<PencilLine className="h-6 w-6" />} />
      <div className="card p-4">
        <Overlay drawing={guess.drawing} real={over ? real : undefined} className="mx-auto block aspect-square w-full max-w-[min(24rem,42vh)]" label={t('draw.friendDrawing')} />
        {over ? (
          <div className="mt-3" role="status" data-testid="guess-result">
            <div className="flex items-center gap-2 text-lg font-bold"><Flag code={atlas.byId.get(guess.id)?.cca2} className="h-5 w-8 rounded-sm" />{t(over === 'right' ? 'draw.guessedRight' : 'draw.itWas', { name: name(atlas.byId.get(guess.id)) })}</div>
            <p className="text-sm text-muted">{t('draw.match', { pct: Math.round(drawScore(guess.drawing, real) * 100) })}</p>
            <button className="btn-primary mt-4" onClick={toGame}><PencilLine className="h-4 w-4" />{t('draw.tryIt')}</button>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {tries.length > 0 && <p className="text-sm font-semibold text-bad" role="status">{t('draw.notIt', { name: tries.map((x) => name(atlas.byId.get(x))).join(', ') })}</p>}
            <CountryInput dropUp exclude={new Set(tries)} onPick={(c) => { if (c.id === guess.id) { sfx.correct(); setOver('right'); } else { sfx.wrong(); setTries([...tries, c.id]); } }} />
            <button className="btn-ghost text-sm" onClick={() => setOver('shown')}>{t('draw.giveUp')}</button>
          </div>
        )}
      </div>
    </div>
  );
}
