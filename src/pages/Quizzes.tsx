import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Play, Trophy, Search, Star, Lock } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { fmtDuration } from '@/components/quiz/LevelOutcome';
import { LevelIntro } from '@/components/quiz/LevelIntro';
import { useT } from '@/i18n';
import { useProgress, recordKey } from '@/state/progress';
import { Icon } from '@/components/Icon';
import { Modal, PageHeader, Seg } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { AllCountries } from '@/components/quiz/AllCountries';
import { MODE_META, type GameMode, type InputMode, type QuizConfig, type QuizModeId, type RegionId } from '@/lib/quiz/types';
import { configFromParams, quizUrl } from '@/lib/quiz/url';
import { canGoBack } from '@/lib/navRoutes';
import { nextQuestion, regionPool } from '@/lib/quiz/engine';
import { randomRng } from '@/lib/random';
import { isMinuteMode } from '@/lib/flagGames';
export { quizUrl };
import type { Difficulty } from '@/lib/xp';
import { levelsFor, levelUnlocked, modeStars, type LevelMode, levelNeeds, levelTheme } from '@/lib/levels';
import { BossList } from '@/components/quiz/Boss';
import { DrawCountryCard, FlagDrawCard, GamesRow, RegionsCard, TimeTravelCard } from '@/components/GamesRow';
import { FriendsAllCountries } from '@/components/FriendsBoard';

export const REGIONS: RegionId[] = ['world', 'europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania', 'weak', 'custom'];
const DIFFS: Difficulty[] = ['beginner', 'medium', 'advanced', 'expert', 'adaptive'];
const GAMEMODES: GameMode[] = ['normal', 'untimed', 'time-attack', 'survival', 'marathon', 'practice', 'record', 'mistakes'];
type Mode = Exclude<QuizModeId, 'learn'>;
/**
 * The quiz types in groups, from the basics everyone starts with to the mixed challenges at the end. Tegen de klok and
 * Wereldmeester mix every subject, so they come after the subjects themselves; Warmer of kouder is a guessing puzzle
 * like Mystery Country, not a basic quiz.
 * Everything about flags is together (Miguel's wish); Vlag tekenen has its own page and gets a card there too.
 */
export const QUIZ_GROUPS: { id: 'basics' | 'flags' | 'map' | 'facts' | 'photos' | 'challenges'; modes: Mode[] }[] = [
  { id: 'basics', modes: ['find-country', 'name-country', 'capitals', 'silhouettes', 'neighbors'] },
  { id: 'flags', modes: ['flags', 'flag-type', 'flag-match', 'flag-color', 'flag-map', 'flag-minute'] },
  { id: 'map', modes: ['pinpoint', 'physical', 'border', 'hop'] },
  { id: 'facts', modes: ['trivia', 'cities', 'estimate', 'higher-lower', 'ranking'] },
  { id: 'photos', modes: ['photo-pin', 'culture', 'skylines', 'landscape'] },
  { id: 'challenges', modes: ['mystery', 'hot-cold', 'blitz', 'master', 'all-countries'] },
];
/** All countries and One minute of flags are played against the clock, without levels. */
const hasLevels = (m: Mode) => m !== 'all-countries' && m !== 'flag-minute';
export const ORDER: Mode[] = QUIZ_GROUPS.flatMap((g) => g.modes);

/** History entries of quizzes that were played to the end. */
const finishedRuns = new Set<string>();

export default function Quizzes() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useT();
  const records = useProgress((s) => s.records);
  const counters = useProgress((s) => s.counters);
  const levels = useProgress((s) => s.levels) ?? {};
  // ?levels=<mode> opens that quiz type's levels straight away (e.g. from the daily Grenshoppen page)
  const [setup, setSetup] = useState<Mode | null>(() => { const m = params.get('levels') as Mode | null; return m && ORDER.includes(m) ? m : null; });
  const [runKey, setRunKey] = useState(0);
  const running = params.get('start') === '1' ? configFromParams(params) : null;

  const loc = useLocation();
  const start = (cfg: QuizConfig) => { setSetup(null); setRunKey((k) => k + 1); navigate(quizUrl(cfg), { replace: !!running, state: { fromApp: true } }); };
  // a quiz goes back one step (to the page it was started from), so it is not still waiting behind it in the
  // history; when it was the first page opened (a shared link) it goes to the quiz list
  const exit = () => { if ((loc.state as { fromApp?: boolean } | null)?.fromApp || canGoBack()) navigate(-1); else setParams({}, { replace: true }); };
  // Coming back to a quiz that is already finished (say from a link on its results): don't start it all over, go on to
  // the page before it.
  const shownRun = useRef('');
  const revisited = !!running && shownRun.current !== loc.key && finishedRuns.has(loc.key);
  if (running && !revisited) shownRun.current = loc.key;
  const passedOn = useRef('');
  useEffect(() => { if (revisited && passedOn.current !== loc.key) { passedOn.current = loc.key; exit(); } }, [revisited]); // eslint-disable-line react-hooks/exhaustive-deps
  const markDone = () => { finishedRuns.add(loc.key); };
  // leaving a level (its close button or the phone's back button) returns to that quiz type's level overview,
  // not to the list of all quiz types
  const lastLevel = useRef<Mode | null>(null);
  const levelMode = running?.level && hasLevels(running.mode as Mode) ? (running.mode as Mode) : null;
  useEffect(() => {
    if (levelMode) lastLevel.current = levelMode;
    else if (!running && lastLevel.current) { setSetup(lastLevel.current); lastLevel.current = null; }
  }, [levelMode, !running]); // eslint-disable-line react-hooks/exhaustive-deps

  if (revisited) return null;
  if (running) {
    return running.mode === 'all-countries'
      ? <AllCountries key={runKey + params.toString()} cfg={running} onExit={exit} onRestart={start} onFinished={markDone} />
      : <QuizRunner key={runKey + params.toString()} cfg={running} onExit={exit} onRestart={start} onFinished={markDone} />;
  }

  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('quizzes.title')} subtitle={t('quizzes.subtitle')} />
      {QUIZ_GROUPS.map((g) => (
      <section key={g.id} className="mb-6" aria-labelledby={`quiz-group-${g.id}`} data-testid={`quiz-group-${g.id}`}>
      <h2 id={`quiz-group-${g.id}`} className="h-display mb-1 text-xl">{t(`quizzes.group.${g.id}` as never)}</h2>
      <p className="mb-3 text-sm text-muted">{t(`quizzes.group.${g.id}.text` as never)}</p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
        {g.modes.map((m, i) => {
          const best = Object.entries(records).filter(([k]) => k.startsWith(`quiz:${m}:`) || (m === 'all-countries' && k.startsWith('all:'))).reduce((a, [, v]) => Math.max(a, v.value), 0);
          const plays = counters[`mode:${m}`] || 0;
          const st = hasLevels(m) ? modeStars(levels, m as LevelMode) : null;
          return (
            <motion.button key={m} type="button" onClick={() => setSetup(m)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.02, 0.25) }}
              title={t(`mode.${m}.desc` as never)} data-testid={`mode-${m}`}
              className="card group flex min-h-[124px] flex-col p-3 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift sm:p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sand transition group-hover:bg-accent group-hover:text-white"><Icon name={MODE_META[m].icon} size={18} /></span>
                {st
                  ? <span className="flex items-center gap-0.5 text-[11px] font-bold text-warn" title={t('levels.progress', { done: st.done, total: st.total })}><Star className="h-3 w-3 fill-current" />{st.stars}/{st.max}</span>
                  : best > 0 && <span className="flex items-center gap-0.5 text-[11px] font-bold text-sand"><Trophy className="h-3 w-3" />{best}</span>}
              </div>
              <div className="mt-2.5 font-display text-[15px] font-semibold leading-tight">{t(`mode.${m}.name` as never)}</div>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted">{t(`mode.${m}.short` as never)}</p>
              <div className="mt-auto pt-2.5">
                {st ? <div className="h-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-warn" style={{ width: `${(st.stars / st.max) * 100}%` }} /></div>
                  : <div className="text-[11px] font-semibold text-faint">{t('quizzes.played', { n: plays })}</div>}
              </div>
            </motion.button>
          );
        })}
        {g.id === 'flags' && <FlagDrawCard />}
        {g.id === 'map' && <><RegionsCard /><DrawCountryCard /></>}
        {g.id === 'facts' && <TimeTravelCard />}
      </div>
      </section>
      ))}
      <BossList onStart={start} />
      <GamesRow />
      {setup && <QuizSetup mode={setup} onClose={() => { setSetup(null); if (params.has('levels')) setParams({}, { replace: true }); }} onStart={start} />}
    </div>
  );
}

export function QuizSetup({ mode, onClose, onStart, initial }: { mode: Mode; onClose: () => void; onStart: (c: QuizConfig) => void; initial?: Partial<QuizConfig> }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const meta = MODE_META[mode];
  const records = useProgress((s) => s.records);
  const mistakes = useProgress((s) => s.mistakes);
  const [cfg, setCfg] = useState<QuizConfig>({
    mode, variant: meta.variants[0], region: 'world', difficulty: 'medium', gameMode: isMinuteMode(mode) ? 'time-attack' : 'normal', count: meta.defaultCount || 10,
    timeLimit: mode === 'all-countries' ? 600 : isMinuteMode(mode) ? 60 : 90, input: 'auto', customIds: [], ...initial,
  });
  const [search, setSearch] = useState('');
  const set = (p: Partial<QuizConfig>) => setCfg((c) => ({ ...c, ...p }));
  const isAll = mode === 'all-countries';
  const [tab, setTab] = useState<'levels' | 'free'>(!hasLevels(mode) || initial ? 'free' : 'levels');
  // the level whose intro is open; going back (back button, Escape) first returns to the level overview
  const [picked, setPicked] = useState<string | null>(null);
  const recKey = recordKey(mode, cfg.region, cfg.difficulty, cfg.gameMode);
  const record = isAll ? records[`all:${cfg.region}:${cfg.timeLimit}`]?.value : records[recKey]?.value;
  const allTotal = useMemo(() => (isAll ? regionPool(atlas, cfg).length : 0), [isAll, atlas, cfg]);
  const customList = useMemo(() => atlas.playable.filter((c) => !search || tx.name(c).toLowerCase().includes(search.toLowerCase())).sort((a, b) => tx.name(a).localeCompare(tx.name(b))), [atlas, search, tx]);
  const items = useProgress((s) => s.items);
  // Regions where this quiz (with the chosen variant and difficulty) has no questions at all, such as Border Challenge
  // in Oceania (no land borders) or euro questions outside Europe: greyed out instead of starting an empty quiz.
  // Pinpoint needs the physical map shapes to judge this, so it is left out (every region has places to pin).
  const emptyRegions = useMemo(() => {
    const out = new Set<RegionId>();
    if (mode === 'pinpoint' || mode === 'all-countries') return out;
    for (const region of REGIONS) {
      if (region === 'weak' || region === 'custom') continue;
      const test: QuizConfig = { ...cfg, region, gameMode: 'normal', level: undefined, seed: undefined, daily: undefined };
      if (!nextQuestion({ atlas, physGeoms: null, items, mistakes: [], tx, rng: randomRng(), cfg: test, used: new Set(), index: 0 })) out.add(region);
    }
    return out;
  }, [atlas, items, tx, mode, cfg.variant, cfg.difficulty]); // eslint-disable-line react-hooks/exhaustive-deps
  const regionEmpty = emptyRegions.has(cfg.region);
  const canStart = !regionEmpty && (cfg.region !== 'custom' || (cfg.customIds?.length ?? 0) >= 3);
  return (
    <Modal open onClose={() => (picked && tab === 'levels' ? setPicked(null) : onClose())} title={t(`mode.${mode}.name` as never)} wide>
      <p className="-mt-2 mb-5 text-sm text-muted">{t(`mode.${mode}.desc` as never)}</p>
      {hasLevels(mode) && (
        <div className="mb-5">
          <Seg value={tab} onChange={setTab} options={[{ value: 'levels', label: t('levels.tab') }, { value: 'free', label: t('levels.free') }]} />
        </div>
      )}
      {tab === 'levels' && hasLevels(mode) ? <LevelPicker mode={mode as LevelMode} onStart={onStart} picked={picked} onPick={setPicked} /> : (<>
      <div className="space-y-5">
        {meta.variants.length > 1 && (
          <Field label={t('setup.variant')}>
            <Seg value={cfg.variant} onChange={(v) => set({ variant: v })} options={meta.variants.map((v) => ({ value: v, label: t(`variant.${v}` as never) }))} />
          </Field>
        )}
        <Field label={t('setup.region')}>
          <Seg value={cfg.region} onChange={(v) => set({ region: v })} options={REGIONS.filter((r) => !isAll || (r !== 'weak')).map((r) => ({ value: r, label: t(`region.${r}` as never), disabled: emptyRegions.has(r) && r !== cfg.region, title: emptyRegions.has(r) ? t('setup.noQuestions') : undefined }))} />
          {regionEmpty && <p className="mt-2 text-xs text-warn" data-testid="region-empty">{t('setup.noQuestions')}</p>}
          {cfg.region === 'custom' && (
            <div className="mt-3 rounded-xl border border-line p-3">
              <div className="mb-2 flex items-center gap-2">
                <Search className="h-4 w-4 text-faint" />
                <input className="input py-1.5" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('common.search')} aria-label={t('common.search')} />
                <span className="chip shrink-0">{cfg.customIds?.length ?? 0}</span>
              </div>
              <div className="thin-scroll grid max-h-48 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-3">
                {customList.map((c) => {
                  const on = cfg.customIds?.includes(c.id);
                  return (
                    <label key={c.id} className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs ${on ? 'bg-accent/10 font-semibold' : 'hover:bg-raised'}`}>
                      <input type="checkbox" checked={!!on} onChange={() => set({ customIds: on ? cfg.customIds!.filter((x) => x !== c.id) : [...(cfg.customIds ?? []), c.id] })} className="accent-[rgb(var(--accent))]" />
                      <Flag code={c.cca2} className="h-3 w-4" />{tx.name(c)}
                    </label>
                  );
                })}
              </div>
              {!canStart && <p className="mt-2 text-xs text-warn">{t('setup.minCustom')}</p>}
            </div>
          )}
        </Field>
        {!isAll && (
          <Field label={t('setup.difficulty')} help={t(`diff.${cfg.difficulty}.help` as never)}>
            <Seg value={cfg.difficulty} onChange={(v) => set({ difficulty: v })} options={DIFFS.map((d) => ({ value: d, label: t(`diff.${d}` as never) }))} />
          </Field>
        )}
        {!isAll && !isMinuteMode(mode) && (
          <Field label={t('setup.gameMode')} help={t(`game.${cfg.gameMode}.help` as never)}>
            <Seg value={cfg.gameMode} onChange={(v) => set({ gameMode: v })} options={GAMEMODES.map((g) => ({ value: g, label: t(`game.${g}` as never) }))} />
            {cfg.gameMode === 'mistakes' && mistakes.length === 0 && <p className="mt-2 text-xs text-warn">{t('setup.noMistakes')}</p>}
            {cfg.gameMode === 'record' && <p className="mt-2 text-xs text-muted">{record ? t('setup.recordToBeat', { n: record }) : t('setup.noRecord')}</p>}
          </Field>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          {!isAll && !['time-attack', 'survival', 'marathon'].includes(cfg.gameMode) && (
            <Field label={t('setup.count')}>
              <Seg value={String(cfg.count)} onChange={(v) => set({ count: Number(v) })} options={(mode === 'border' || mode === 'mystery' || mode === 'neighbors' || mode === 'flag-match' ? [3, 5, 8] : [5, 10, 15, 20]).map((n) => ({ value: String(n), label: String(n) }))} />
            </Field>
          )}
          {(isAll || (cfg.gameMode === 'time-attack' && mode !== 'flag-minute')) && (
            <Field label={t('setup.time')}>
              <Seg value={String(cfg.timeLimit)} onChange={(v) => set({ timeLimit: Number(v) })} options={(isAll ? [300, 600, 900, 1200] : [60, 90, 120, 180]).map((n) => ({ value: String(n), label: n >= 120 && n % 60 === 0 ? `${n / 60} min` : `${n} s` }))} />
            </Field>
          )}
          {meta.input && !['click', 'match', 'country-to-flag'].includes(cfg.variant) && (
            <Field label={t('setup.input')}>
              <Seg<InputMode> value={cfg.input} onChange={(v) => set({ input: v })} options={(['auto', 'choice', 'type'] as InputMode[]).map((v) => ({ value: v, label: t(`input.${v}` as never) }))} />
            </Field>
          )}
        </div>
      </div>
      {isAll && <div className="mt-6"><FriendsAllCountries region={cfg.region} limit={cfg.timeLimit} total={allTotal} /></div>}
      <div className="mt-7 flex items-center justify-between gap-3">
        {record ? <span className="flex items-center gap-1.5 text-sm font-semibold text-sand"><Trophy className="h-4 w-4" />{t('setup.yourRecord', { n: record })}</span> : <span />}
        <button className="btn-primary px-6" disabled={!canStart} onClick={() => onStart(cfg)}><Play className="h-4 w-4" />{t('setup.start')}</button>
      </div>
      </>)}
    </Modal>
  );
}

function Field({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-2">{label}</div>
      {children}
      {help && <p className="mt-1.5 text-xs text-muted">{help}</p>}
    </div>
  );
}

const TIER_STYLE: Record<string, string> = { beginner: 'bg-good', medium: 'bg-accent', advanced: 'bg-warn', expert: 'bg-bad' };

/** The levels of a quiz type, grouped by difficulty: locked until the previous one is passed, with the stars earned so far. Picking one first shows its intro. */
function LevelPicker({ mode, onStart, picked, onPick: setPicked }: { mode: LevelMode; onStart: (c: QuizConfig) => void; picked: string | null; onPick: (id: string | null) => void }) {
  const { t } = useT();
  const levels = useProgress((s) => s.levels) ?? {};
  const defs = levelsFor(mode);
  const st = modeStars(levels, mode);
  const levelPlace = (d: (typeof defs)[number]) => `${t(`region.${d.region}` as never)}${d.pool ? ` · ${t('levels.top', { n: d.pool })}` : ''}`;
  const chosen = defs.find((d) => d.id === picked);
  // where you are: the first level without a star in the highest difficulty you passed a level of, or else after it
  // (or anywhere, once you are at the end). A long ladder opens there.
  const reached = [...defs].reverse().find((d) => levels[d.id]?.stars)?.tier ?? defs[0].tier;
  const from = defs.findIndex((d) => d.tier === reached);
  const current = defs.find((d, i) => i >= from && !levels[d.id]?.stars) ?? defs.find((d) => !levels[d.id]?.stars);
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!chosen && current && current.n > 4) currentRef.current?.scrollIntoView?.({ block: 'center' }); }, [!chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  if (chosen) return <LevelIntro def={chosen} onStart={onStart} onBack={() => setPicked(null)} />;
  return (
    <div>
      <div className="mb-3 flex items-start justify-between gap-4 text-sm">
        <span className="text-muted">{t('levels.intro')}</span>
        <span className="flex shrink-0 items-center gap-1 font-semibold text-warn"><Star className="h-4 w-4 fill-current" />{st.stars}/{st.max}</span>
      </div>
      <p className="mb-3 text-xs font-semibold text-muted">{t('levels.progress', { done: st.done, total: st.total })}</p>
      {(['beginner', 'medium', 'advanced', 'expert'] as const).map((tier) => { const list = defs.filter((d) => d.tier === tier); return (
      <section key={tier} className="mb-5" aria-label={t(`diff.${tier}` as never)}>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><span className={`h-2.5 w-2.5 rounded-full ${TIER_STYLE[tier]}`} />{t(`diff.${tier}` as never)}
        <span className="font-normal text-muted">{list.filter((d) => levels[d.id]?.stars).length}/{list.length}</span></h3>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {list.map((d) => {
          const open = levelUnlocked(levels, d);
          const res = levels[d.id];
          return (
            <li key={d.id}>
              <button type="button" ref={d === current ? currentRef : undefined} disabled={!open} onClick={() => setPicked(d.id)}
                className={`relative flex h-full w-full flex-col items-start gap-1 overflow-hidden rounded-2xl border p-3 pt-4 text-left transition ${open ? `${d === current ? 'border-accent' : 'border-line'} bg-surface hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-lift` : 'cursor-not-allowed border-line/60 bg-raised/60 opacity-60'}`}
                aria-label={`${t('levels.level', { n: d.n })}: ${levelPlace(d)}${levelTheme(d) ? `, ${t(`variant.${levelTheme(d)}` as never)}` : ''}, ${t(`diff.${d.tier}` as never)}${open ? '' : ` (${t('levels.locked')})`}`}>
                <span className={`absolute inset-x-0 top-0 h-1 ${TIER_STYLE[d.tier]}`} />
                <span className="flex w-full items-center justify-between">
                  <span className="font-display text-2xl font-semibold">{d.n}</span>
                  {open ? <span className="flex text-warn">{[1, 2, 3].map((s) => <Star key={s} className={`h-3.5 w-3.5 ${s <= (res?.stars ?? 0) ? 'fill-current' : 'opacity-25'}`} />)}</span> : <Lock className="h-4 w-4 text-faint" />}
                </span>
                <span className="text-xs font-semibold">{levelPlace(d)}</span>
                {(d.master || levelTheme(d)) && <span className="text-[11px] text-muted">{d.master ? t('levels.master') : t(`variant.${levelTheme(d)}` as never)}</span>}
                <span className="text-[11px] text-muted">{t('levels.need', { n: levelNeeds(d)[0], total: d.count })}</span>
                {res && <span className="text-[11px] font-semibold text-accent">{t('levels.bestCount', { n: Math.round(res.best * d.count), total: d.count })}{res.ms ? ` · ${fmtDuration(res.ms)}` : ''}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      </section>
      ); })}
    </div>
  );
}
