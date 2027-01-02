import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Keyboard, Landmark, MapPinned, MousePointerClick, RefreshCw, RotateCcw, Share2, Star, X, type LucideIcon } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGameRun, useGo } from '@/hooks/useGameRun';
import { BackButton, Confetti, PageHeader, Seg, Spinner, SuggestInput } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { RegionMap, type RegionMapHandle, type RegionMark } from '@/components/regions/RegionMap';
import {
  REGION_COUNTRIES, REGION_GAMES, SHORT_ROUND, askable, countryRegionStars, hasGame, regionCountry, regionKey, regionRound, regionStars, regionXp, spellings, useRegionMap,
  type Region, type RegionCountry, type RegionGame, type RegionMapData,
} from '@/lib/regions';
import { GameBar, GameLevelResult, Halfway, LevelsOrFree, saveGameLevel, useLevelRun } from '@/components/GameLevels';
import type { GameLevel, GameOutcome } from '@/lib/gameLevels';
import { clearGame, freeKey, loadGame } from '@/lib/gameResume';
import { randomRng, shuffle } from '@/lib/random';
import { scoreGrid, shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';

const GAME_ICON: Record<RegionGame, LucideIcon> = { find: MousePointerClick, name: Keyboard, capital: Landmark };
const Stars = ({ n, of = 3, size = 'h-3.5 w-3.5' }: { n: number; of?: number; size?: string }) => <span className="flex gap-0.5 text-warn" aria-label={`${n}/${of}`}>{Array.from({ length: of }, (_, i) => <Star key={i} className={`${size} ${i < n ? 'fill-current' : 'opacity-30'}`} />)}</span>;

export default function RegionsPage() {
  const [params] = useSearchParams();
  const c = regionCountry(params.get('c'));
  const go = useGo();
  const level = useLevelRun('regions', go);
  if (level.run) return <RegionLevel key={level.run.n} def={level.run.def} onPlay={level.play} onLevels={level.stop} />;
  return c ? <CountryRegions key={c.id} c={c} go={go} /> : <Start onPlay={level.play} />;
}

interface LevelProps { def: GameLevel<'regions'>; onPlay: (d: GameLevel<'regions'>) => void; onLevels: () => void }
/** A level: always the same regions, in another order each time. */
function RegionLevel(props: LevelProps) {
  const { c: id, game } = props.def.data;
  const { t } = useT();
  const { data, error, retry } = useRegionMap(id);
  if (data) return <RegionGameScreen c={regionCountry(id)!} data={data} play={{ game, size: 'level', n: 1 }} level={props} onExit={props.onLevels} onRestart={() => props.onPlay(props.def)} />;
  return <div className="grid min-h-[50vh] place-items-center p-6 text-center">{error
    ? <div><p className="text-sm text-muted">{t('regions.error')}</p><div className="mt-3 flex justify-center gap-2"><button className="btn-secondary" onClick={props.onLevels}>{t('levels.back')}</button><button className="btn-primary" onClick={retry}><RefreshCw className="h-4 w-4" />{t('app.retry')}</button></div></div>
    : <Spinner />}</div>;
}

function Start({ onPlay }: { onPlay: LevelProps['onPlay'] }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('regions.title')} subtitle={t('regions.subtitle')} icon={<MapPinned className="h-6 w-6" />} />
      <LevelsOrFree game="regions" onPlay={onPlay} place={(d) => name(atlas.byId.get(d.data.c))} kind={(d) => t(`regions.game.${d.data.game}`)} count={(d) => t('levels.questions', { n: d.count })}><CountryGrid /></LevelsOrFree>
    </div>
  );
}

function CountryGrid() {
  const atlas = useAtlas();
  const { name, t } = useT();
  const [, setParams] = useSearchParams();
  const records = useProgress((s) => s.records);
  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {REGION_COUNTRIES.map((c) => {
          const country = atlas.byId.get(c.id);
          const s = countryRegionStars(records, c);
          return (
            <button key={c.id} type="button" onClick={() => setParams({ c: c.id })} data-testid={`regions-${c.id}`} className="card flex flex-col items-start p-3 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift sm:p-4">
              <Flag code={country?.cca2} className="h-8 w-12 rounded-md" />
              <span className="mt-2.5 hyphens-auto break-words font-display text-[15px] font-semibold leading-tight">{name(country)}</span>
              <span className="mt-0.5 text-xs text-muted">{c.n} {t(`regions.kind.${c.kind}` as never)}</span>
              <span className="mt-auto flex items-center gap-1 pt-2.5 text-[11px] font-bold text-warn"><Star className={`h-3.5 w-3.5 ${s.stars ? 'fill-current' : 'opacity-30'}`} />{s.stars}/{s.max}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A round: a level, all regions, a short round, or only the ones you missed (`only`). */
interface Play { game: RegionGame; size: 'level' | 'all' | 'short' | 'missed'; only?: Region[]; n: number }
const SIZES = ['all', 'short', 'missed'] as const;
const roundKey = (c: RegionCountry, game: RegionGame, size: Play['size']) => freeKey('regions', `${c.id}:${game}:${size}`);

function CountryRegions({ c, go }: { c: RegionCountry; go: string | null }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const { data, error, retry } = useRegionMap(c.id);
  const records = useProgress((s) => s.records);
  const [selected, setSelected] = useState<Region | null>(null);
  const [short, setShort] = useState(false);
  const [run, setRun] = useState<Play | null>(() => {
    const [g, s] = (go ?? '').split(':');
    const game = REGION_GAMES.find((x) => x === g), size = SIZES.find((x) => x === s);
    return game && size && loadGame(roundKey(c, game, size)) ? { game, size, n: 1 } : null;
  });
  useBackHandler(!!run && (() => setRun(null)));
  const country = atlas.byId.get(c.id);
  const kind = t(`regions.kind.${c.kind}` as never);
  const sizeOf = (game: RegionGame): Play['size'] => (short && data && askable(data.regions, game).length > SHORT_ROUND ? 'short' : 'all');
  const start = (game: RegionGame, size = sizeOf(game)) => setRun({ game, size, n: (run?.n ?? 0) + 1 });
  /** Only what you missed: a new round, whatever you were still practising. */
  const practise = (game: RegionGame, only: Region[]) => { clearGame(roundKey(c, game, 'missed')); setRun({ game, size: 'missed', only, n: (run?.n ?? 0) + 1 }); };
  if (run && data) return <RegionGameScreen key={run.n} c={c} data={data} play={run} onExit={() => setRun(null)} onRestart={() => start(run.game, run.size === 'missed' ? undefined : run.size)} onMissed={(l) => practise(run.game, l)} />;
  return (
    <div>
      <PageHeader eyebrow={t('regions.title')} title={name(country)} subtitle={t('regions.explore', { n: c.n, kind })} icon={<Flag code={country?.cca2} className="h-6 w-9 rounded-sm" />} />
      <div className="card overflow-hidden">
        {data ? <RegionMap data={data} names="all" capitals="all" selected={selected?.id} marks={selected ? { [selected.id]: 'target' } : undefined} onPick={(r) => setSelected(r.id === selected?.id ? null : r)} className="h-[52vh] min-h-[300px]" ariaLabel={t('regions.mapOf', { country: name(country) })} />
          : error ? <div className="grid h-[52vh] min-h-[300px] place-items-center p-6 text-center"><div><p className="text-sm text-muted">{t('regions.error')}</p><button className="btn-primary mt-3" onClick={retry}><RefreshCw className="h-4 w-4" />{t('app.retry')}</button></div></div>
            : <div className="grid h-[52vh] min-h-[300px] place-items-center"><Spinner /></div>}
        <div className="border-t border-line px-4 py-3 text-sm" aria-live="polite" data-testid="region-info">{selected ? <RegionFact r={selected} /> : <span className="text-muted">{t('regions.tapHint')}</span>}</div>
      </div>
      {c.n > SHORT_ROUND && <div className="mt-5"><Seg value={short ? 'short' : 'all'} onChange={(v) => setShort(v === 'short')} options={[{ value: 'all', label: t('regions.all', { n: c.n }) }, { value: 'short', label: t('regions.short', { n: SHORT_ROUND }) }]} />{short && <p className="mt-2 text-xs text-muted">{t('regions.shortHint')}</p>}</div>}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {REGION_GAMES.filter((g) => hasGame(c, g)).map((g) => {
          const best = records[regionKey(c.id, g)]?.value;
          const Icon = GAME_ICON[g];
          return (
            <button key={g} type="button" disabled={!data} onClick={() => start(g)} data-testid={`region-game-${g}`} className="card flex items-center gap-3 p-4 text-left transition hover:border-accent/40 hover:shadow-lift disabled:opacity-60">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-semibold leading-tight">{t(`regions.game.${g}`)}</span>
                <span className="mt-0.5 block text-xs text-muted">{t(`regions.game.${g}.text`)}</span>
                <Halfway id={roundKey(c, g, sizeOf(g))} className="mt-1" />
                <span className="mt-1.5 flex items-center gap-2 text-xs font-semibold text-muted"><Stars n={regionStars(best)} />{best !== undefined && `${best}%`}</span>
              </span>
            </button>
          );
        })}
      </div>
      {REGION_GAMES.filter((g) => loadGame(roundKey(c, g, 'missed'))).map((g) => (
        <button key={g} type="button" disabled={!data} onClick={() => start(g, 'missed')} data-testid={`region-missed-${g}`} className="card mt-3 flex w-full items-center gap-3 p-4 text-left transition hover:border-accent/40 hover:shadow-lift">
          <RefreshCw className="h-5 w-5 shrink-0 text-accent" /><span className="min-w-0 flex-1"><span className="block font-semibold">{t('regions.practising')} · {t(`regions.game.${g}`)}</span><Halfway id={roundKey(c, g, 'missed')} /></span>
        </button>
      ))}
      <p className="mt-6 text-xs text-faint">{t('regions.source')}</p>
    </div>
  );
}

function RegionFact({ r }: { r: Region }) {
  const { t, lang } = useT();
  return <span><b>{r[lang]}</b>{r.cap && <span className="text-muted"> · {t('regions.capitalIs', { name: r.cap[lang] })}</span>}</span>;
}

interface Answer { r: Region; ok: boolean }

function RegionGameScreen({ c, data, play, level, onExit, onRestart, onMissed }: { c: RegionCountry; data: RegionMapData; play: Play; level?: LevelProps; onExit: () => void; onRestart: () => void; onMissed?: (l: Region[]) => void }) {
  const atlas = useAtlas();
  const { t, name, lang } = useT();
  const { game } = play, full = play.size === 'all';
  const byId = (id: string) => { const r = data.regions.find((x) => x.id === id); if (!r) throw new Error(id); return r; };
  const run = useGameRun<Region, Answer, null>(level ? level.def.id : roundKey(c, game, play.size), {
    fresh: () => (level ? shuffle(level.def.data.ask, randomRng()).map(byId) : play.only ?? regionRound(data.regions, game, play.size === 'short', randomRng())), pack: (x) => x.id, open: byId,
    save: (a) => a.ok, restore: (x, ok: boolean) => ({ r: x, ok }), draft: null,
  });
  const { round: list, given: answers, setGiven: setAnswers, i, done } = run;
  /** Asked now: `picked` is what you answered, undefined while you still have to. */
  const [picked, setPicked] = useState<{ r: Region | null } | undefined>();
  const [saved, setSaved] = useState<{ xp: number; pct: number; total: number; whole: boolean; record: boolean; level?: GameOutcome } | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const map = useRef<RegionMapHandle>(null);
  const r = list[i];
  useGameScreen(!done);
  const ok = !!picked && picked.r?.id === r?.id;
  const correct = answers.filter((a) => a.ok).length;

  // when you have to name a region, the map shows it from close enough
  useEffect(() => { if (game === 'name' && r) { const id = setTimeout(() => map.current?.show(r), 60); return () => clearTimeout(id); } }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => {
    setPicked(undefined);
    run.next();
    if (game !== 'name') map.current?.reset();
  };
  const nextRef = useRef(next);
  nextRef.current = next;
  // a good answer goes on by itself, after a mistake you first look where it was
  useEffect(() => {
    if (!picked || !ok) return;
    const id = setTimeout(() => nextRef.current(), 900);
    return () => clearTimeout(id);
  }, [picked, ok]);

  const answer = (p: Region | null) => {
    if (picked || done) return;
    const good = p?.id === r.id;
    setPicked({ r: p });
    const all = [...answers, { r, ok: good }];
    setAnswers(all);
    if (good) sfx.correct(); else { sfx.wrong(); map.current?.show(r); }
    if (all.length === list.length) finish(all, false);
  };
  /** Counts the round. `early`: stopped before the last question; in a level the open questions then count as wrong. */
  const finish = (all: Answer[], early: boolean) => {
    run.finish(early);
    const whole = full && !early, total = level ? list.length : all.length;
    const n = all.filter((a) => a.ok).length;
    const pct = Math.floor((n / total) * 100);
    const xp = regionXp(n, all.length, game, whole);
    const st = useProgress.getState();
    st.addGameResult(xp, { 'regions:rounds': 1, ...(whole && n === all.length ? { 'regions:perfect': 1 } : {}) });
    const record = whole && st.setRecord(regionKey(c.id, game), pct);
    setSaved({ xp, pct, total, whole, record, level: level && saveGameLevel(level.def, n / total) });
    checkAchievements(atlas);
  };
  useEffect(() => { if (done) sfx.finish(); }, [done]);

  const marks = useMemo(() => {
    const m: Record<string, RegionMark> = {};
    for (const a of answers) m[a.r.id] = a.ok ? 'done' : 'missed';
    if (done) return m;
    if (game === 'name' && !picked) m[r.id] = 'target';
    if (picked) { if (!ok && picked.r && game !== 'name') m[picked.r.id] = 'wrong'; m[r.id] = ok ? 'correct' : 'target'; }
    return m;
  }, [answers, picked, ok, r, game, done]);
  const known = useMemo(() => new Set([...answers.map((a) => a.r.id), ...(picked?.r && game !== 'name' ? [picked.r.id] : [])]), [answers, picked, game]);
  const country = name(atlas.byId.get(c.id));

  if (done && saved) {
    const missed = answers.filter((a) => !a.ok).map((a) => a.r);
    const stars = regionStars(saved.pct);
    const share = async () => setShared(await shareText(`🗺️ GeoAtlas · ${country}: ${t(`regions.game.${game}`)}${level ? ` · ${t('levels.level', { n: level.def.n })}` : ''}\n${correct}/${saved.total} · ${saved.pct}%${answers.length <= 50 ? `\n${scoreGrid(answers.map((a) => (a.ok ? 1 : 0)))}` : ''}`));
    return (
      <div className="mx-auto max-w-3xl">
        <Confetti show={correct === saved.total && (saved.whole || !!level)} />
        <PageHeader eyebrow={t('regions.title')} title={`${country} · ${t(`regions.game.${game}`)}`} icon={<MapPinned className="h-6 w-6" />} />
        <div className="card p-5 sm:p-6" data-testid="region-result">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="stat-value">{correct}/{saved.total}</div><div className="text-sm text-muted">{correct < saved.total ? `${saved.pct}%` : t('result.perfect')}{saved.record && ` · ${t('regions.record')}`}</div></div>
            <div className="flex flex-col items-end gap-1">{saved.whole && <Stars n={stars} size="h-7 w-7" />}<span className="font-display text-xl font-semibold text-accent">+{saved.xp} XP</span></div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {!level && <button className="btn-primary" onClick={onRestart} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>}
            {onMissed && missed.length > 0 && <button className="btn-secondary" onClick={() => onMissed(missed)} data-testid="region-missed"><RefreshCw className="h-4 w-4" />{t('regions.practise', { n: missed.length })}</button>}
            <button className="btn-secondary" onClick={share}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
            {!level && <button className="btn-secondary" onClick={onExit}>{t('regions.backTo', { country })}</button>}
          </div>
        </div>
        {level && saved.level && <GameLevelResult def={level.def} out={saved.level} onPlay={level.onPlay} onLevels={level.onLevels} />}
        <div className="card mt-4 overflow-hidden"><RegionMap data={data} marks={marks} names="all" capitals={game === 'capital' ? 'all' : undefined} className="h-[46vh] min-h-[280px]" ariaLabel={t('regions.mapOf', { country })} /></div>
        {missed.length > 0 && (
          <div className="card mt-4 p-4"><div className="label mb-2">{t('regions.missed')}</div>
            <ul className="grid gap-1.5 text-sm sm:grid-cols-2">{missed.map((m) => <li key={m.id}><RegionFact r={m} /></li>)}</ul></div>
        )}
        <div className="mt-4"><BackButton /></div>
      </div>
    );
  }
  if (done) return null;
  return (
    <div className="mx-auto max-w-4xl" data-testid="region-play">
      <GameBar answered={answers.length} total={list.length} at={Math.min(i + 1, list.length)} resumedAt={run.resumedAt} testId="region-stop" onExit={onExit} onFinish={() => finish(answers, true)} />
      <h1 className="h-display mb-3 text-xl sm:text-2xl" data-testid="region-question">
        {game === 'find' ? t('regions.q.find', { name: r[lang] }) : game === 'name' ? t('regions.q.name') : t('regions.q.capital', { name: r.cap?.[lang] ?? '' })}
      </h1>
      <div className="card overflow-hidden">
        <RegionMap ref={map} data={data} marks={marks} names={known} onPick={game === 'name' || picked ? undefined : answer} className={game === 'name' ? 'h-[42vh] min-h-[240px]' : 'h-[58vh] min-h-[320px]'} ariaLabel={t('regions.mapOf', { country })} />
      </div>
      <div className="mt-3 min-h-[3.5rem]">
        {picked ? (
          <div className={`flex items-center gap-3 rounded-xl p-3 ${ok ? 'bg-good/15' : 'bg-bad/15'}`} role="status" data-testid="region-feedback">
            {ok ? <Check className="h-5 w-5 shrink-0 text-good" /> : <X className="h-5 w-5 shrink-0 text-bad" />}
            <div className="min-w-0 flex-1 text-sm">
              {!ok && picked.r && <div className="text-muted">{t(game === 'name' ? 'regions.youTyped' : 'regions.youTapped', { name: picked.r[lang] })}</div>}
              <RegionFact r={r} />
            </div>
            <button className="btn-primary shrink-0" onClick={next} data-testid="region-next">{i + 1 >= list.length ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" /></button>
          </div>
        ) : game === 'name' ? (
          <div className="space-y-2">
            <SuggestInput key={i} items={data.regions} spell={spellings} exclude={known} render={(x) => <span className="font-medium">{x[lang]}</span>} onPick={(x) => answer(x)} placeholder={t('regions.type')} button={t('quiz.check')} dropUp />
            <button type="button" className="btn-ghost text-sm" onClick={() => answer(null)}>{t('regions.dontKnow')}</button>
          </div>
        ) : <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted">{t('regions.zoomHint')}</p><button type="button" className="btn-ghost shrink-0 text-sm" onClick={() => answer(null)}>{t('regions.dontKnow')}</button></div>}
      </div>
    </div>
  );
}
