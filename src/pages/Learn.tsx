import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Timer, Layers, Target, Map as MapIcon, Play, Lock, Check, Trash2, Plus, RotateCcw, Brain, Repeat, Sparkles, Flag as FlagIcon, Landmark, Shapes, MapPin, BookOpen, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useT } from '@/i18n';
import { useProgress, type Goal } from '@/state/progress';
import { itemKey, priority, strength } from '@/lib/srs';
import { regionPool } from '@/lib/quiz/engine';
import { itemMastered } from '@/lib/stats';
import { JOURNEY, stageUnlocked } from '@/lib/journey';
import { addDays, dayKey, daysBetween, shuffle } from '@/lib/random';
import { dueKeys } from '@/lib/quiz/review';
import { ReviewCard } from '@/components/ReviewCard';
import { MixupCard } from '@/components/quiz/MixupHint';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { checkAchievements } from '@/components/quiz/rewards';
import { PageHeader, ProgressBar, Seg, EmptyState, Ring } from '@/components/ui';
import { Flag, Silhouette } from '@/components/map/Silhouette';
import { WorldMap } from '@/components/map/WorldMap';
import type { QuizConfig, RegionId } from '@/lib/quiz/types';
import type { Country } from '@/data/types';
import { quizUrl } from '@/lib/quiz/url';

type Tab = 'session' | 'cards' | 'goals' | 'journey' | 'hot-cold';
const REGIONS: RegionId[] = ['world', 'europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'];

export default function Learn() {
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'session';
  const setTab = (v: Tab) => setParams({ tab: v });
  return (
    <div>
      <PageHeader eyebrow={t('nav.learn')} title={t('learn.title')} subtitle={t('learn.subtitle')} />
      <div className="mb-6"><Seg<Tab> value={tab} onChange={setTab} options={[
        { value: 'session', label: <span className="flex items-center gap-1.5"><Timer className="h-3.5 w-3.5" />{t('learn.tab.session')}</span> },
        { value: 'hot-cold', label: t('hotcold.title') },
        { value: 'cards', label: <span className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" />{t('learn.tab.cards')}</span> },
        { value: 'goals', label: <span className="flex items-center gap-1.5"><Target className="h-3.5 w-3.5" />{t('learn.tab.goals')}</span> },
        { value: 'journey', label: <span className="flex items-center gap-1.5"><MapIcon className="h-3.5 w-3.5" />{t('learn.tab.journey')}</span> },
      ]} /></div>
      {tab === 'session' && <SessionTab />}
      {tab === 'hot-cold' && <HotColdPractice />}
      {tab === 'cards' && <FlashcardsTab initialRegion={(params.get('region') as RegionId) || 'world'} journeyStage={params.get('journey')} />}
      {tab === 'goals' && <GoalsTab />}
      {tab === 'journey' && <JourneyTab />}
    </div>
  );
}

// ----------------------------------------------------------------------------- smart session
function HotColdPractice() {
  const { t } = useT();
  const [region, setRegion] = useState<RegionId>('world');
  const [run, setRun] = useState(false);
  const [round, setRound] = useState(0);
  const cfg: QuizConfig = { mode: 'hot-cold', variant: 'default', region, difficulty: 'adaptive', gameMode: 'practice', count: 5, timeLimit: 0, input: 'auto' };
  if (run) return <QuizRunner key={round} cfg={cfg} embedded onExit={() => setRun(false)} onRestart={() => setRound((n) => n + 1)} />;
  return <div className="card card-pad space-y-4">
    <h2 className="h-display text-2xl">{t('hotcold.title')}</h2>
    <p className="text-sm text-muted">{t('hc.practiceIntro')}</p>
    <Seg value={region} onChange={setRegion} options={REGIONS.map((r) => ({ value: r, label: t(`region.${r}` as never) }))} />
    <button className="btn-primary" onClick={() => { setRound((n) => n + 1); setRun(true); }}><Play className="h-4 w-4" />{t('setup.start')}</button>
  </div>;
}

function SessionTab() {
  const atlas = useAtlas();
  const { t, num } = useT();
  const session = useProgress((s) => s.session);
  const setSession = useProgress((s) => s.setSession);
  const items = useProgress((s) => s.items);
  const [region, setRegion] = useState<RegionId>('world');
  const [run, setRun] = useState<QuizConfig | null>(null);
  const [round, setRound] = useState(0);
  // the chosen length, to do the same session again (a finished session is no longer stored)
  const length = useRef(5);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const now = Date.now();
  const due = dueKeys(atlas, items, now).length;
  const learnt = Object.values(items).filter((s) => strength(s) >= 0.6).length;
  const weak = Object.entries(items).filter(([, s]) => s.n >= 2 && strength(s) < 0.42).length;
  const fresh = atlas.playable.length * 4 - Object.keys(items).filter((k) => /^(loc|cap|flag|shape):/.test(k)).length;

  const start = (minutes: number, resume = false) => {
    const elapsed = resume && session ? session.elapsedMs : 0;
    const remaining = Math.max(30, Math.round(minutes * 60 - elapsed / 1000));
    const r = resume && session ? (session.region as RegionId) : region;
    length.current = minutes;
    setRegion(r);
    setRound((n) => n + 1);
    setSession({ id: resume && session ? session.id : String(Date.now()), minutes, startedAt: Date.now() - elapsed, elapsedMs: elapsed, answered: resume ? session?.answered ?? 0 : 0, correct: resume ? session?.correct ?? 0 : 0, region: r });
    setRun({ mode: 'learn', variant: 'mixed', region: r, difficulty: 'adaptive', gameMode: 'time-attack', count: 0, timeLimit: remaining, input: 'auto' });
  };
  useEffect(() => {
    if (!run) return;
    const began = Date.now();
    const base = useProgress.getState().session?.elapsedMs ?? 0;
    tick.current = setInterval(() => {
      const s = useProgress.getState().session;
      if (s) setSession({ ...s, elapsedMs: base + (Date.now() - began) });
    }, 5000);
    return () => { if (tick.current) clearInterval(tick.current); };
  }, [run, setSession]);

  if (run) return <QuizRunner key={round} cfg={run} embedded onExit={() => setRun(null)} onFinished={() => setSession(null)}
    onRestart={(c) => { if (c.focusIds) { setRun(c); setRound((n) => n + 1); } else start(length.current); }} />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="card card-pad">
        <h2 className="h-display text-2xl">{t('learn.sessionTitle')}</h2>
        <p className="mt-1 text-sm text-muted">{t('learn.sessionText')}</p>
        {session && (
          <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-accent/40 bg-accent/5 p-4">
            <Ring value={session.elapsedMs / (session.minutes * 60000)} size={56} stroke={6}><span className="text-[11px] font-bold">{Math.round(session.elapsedMs / 60000)}m</span></Ring>
            <div className="flex-1"><div className="font-semibold">{t('learn.resumeTitle')}</div><div className="text-sm text-muted">{t('learn.resumeText', { done: Math.round(session.elapsedMs / 60000), total: session.minutes })}</div></div>
            <button className="btn-primary" onClick={() => start(session.minutes, true)}><Play className="h-4 w-4" />{t('common.continue')}</button>
            <button className="btn-ghost" onClick={() => setSession(null)}>{t('learn.discard')}</button>
          </div>
        )}
        <div className="label mb-2 mt-6">{t('setup.region')}</div>
        <Seg value={region} onChange={setRegion} options={REGIONS.map((r) => ({ value: r, label: t(`region.${r}` as never) }))} />
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[5, 10, 15].map((m) => (
            <button key={m} onClick={() => start(m)} className="group rounded-2xl border-2 border-line p-5 text-left transition hover:-translate-y-0.5 hover:border-accent hover:shadow-card">
              <div className="font-display text-3xl font-semibold">{m}<span className="text-base text-muted"> min</span></div>
              <div className="mt-1 text-sm text-muted">{t(`learn.len.${m}` as never)}</div>
              <div className="mt-3 flex items-center gap-1 text-sm font-semibold text-accent opacity-0 transition group-hover:opacity-100"><Play className="h-4 w-4" />{t('setup.start')}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <div className="card card-pad">
          <h3 className="label mb-3">{t('learn.memory')}</h3>
          <dl className="grid grid-cols-2 gap-4">
            <div><dt className="flex items-center gap-1.5 text-xs text-muted"><Repeat className="h-3.5 w-3.5" />{t('learn.due')}</dt><dd className="stat-value">{num(due)}</dd></div>
            <div><dt className="flex items-center gap-1.5 text-xs text-muted"><Brain className="h-3.5 w-3.5" />{t('learn.learnt')}</dt><dd className="stat-value">{num(learnt)}</dd></div>
            <div><dt className="flex items-center gap-1.5 text-xs text-muted"><Target className="h-3.5 w-3.5" />{t('learn.weak')}</dt><dd className="stat-value">{num(weak)}</dd></div>
            <div><dt className="flex items-center gap-1.5 text-xs text-muted"><Sparkles className="h-3.5 w-3.5" />{t('learn.new')}</dt><dd className="stat-value">{num(Math.max(0, fresh))}</dd></div>
          </dl>
        </div>
        <ReviewCard min={1} />
        <MixupCard />
        <div className="card card-pad text-sm text-muted">
          <h3 className="label mb-2">{t('learn.howTitle')}</h3>
          <p>{t('learn.how')}</p>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------- flashcards
type Deck = 'cap' | 'flag' | 'loc' | 'shape';
const DECK_ICON: Record<Deck, React.ReactNode> = { cap: <Landmark className="h-4 w-4" />, flag: <FlagIcon className="h-4 w-4" />, loc: <MapPin className="h-4 w-4" />, shape: <Shapes className="h-4 w-4" /> };

function FlashcardsTab({ initialRegion, journeyStage }: { initialRegion: RegionId; journeyStage: string | null }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const items = useProgress((s) => s.items);
  const recordAnswer = useProgress((s) => s.recordAnswer);
  const [deck, setDeck] = useState<Deck>('cap');
  const [region, setRegion] = useState<RegionId>(initialRegion);
  const [queue, setQueue] = useState<Country[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [shownAt, setShownAt] = useState(Date.now());
  const [tally, setTally] = useState({ again: 0, good: 0 });
  const pool = useMemo(() => regionPool(atlas, { region }), [atlas, region]);
  const dueCount = pool.filter((c) => { const s = items[itemKey(deck, c.id)]; return !s || !s.n || s.due <= Date.now(); }).length;

  useBackHandler(!!queue && (() => setQueue(null)));
  const begin = () => {
    const now = Date.now();
    const sorted = shuffle(pool).sort((a, b) => priority(items[itemKey(deck, b.id)], now) - priority(items[itemKey(deck, a.id)], now));
    setQueue(sorted.slice(0, 20));
    setIdx(0); setFlipped(false); setShownAt(Date.now()); setTally({ again: 0, good: 0 });
  };
  const rate = (score: number) => {
    if (!queue) return;
    const c = queue[idx];
    const ms = score >= 1 ? 2500 : Date.now() - shownAt;
    recordAnswer(itemKey(deck, c.id), { score, ms, hints: 0 });
    useProgress.getState().addXp(score >= 0.5 ? 2 : 1);
    setTally((x) => ({ again: x.again + (score < 0.5 ? 1 : 0), good: x.good + (score >= 0.5 ? 1 : 0) }));
    let q = queue;
    if (score < 0.5) q = [...queue, c]; // see it again in this session
    setQueue(q);
    if (idx + 1 >= q.length) {
      setQueue(null);
      if (journeyStage) useProgress.getState().setJourney(journeyStage, 1, true);
      checkAchievements(atlas);
      return;
    }
    setIdx(idx + 1); setFlipped(false); setShownAt(Date.now());
  };
  useEffect(() => {
    if (!queue) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === ' ') { e.preventDefault(); setFlipped((f) => !f); }
      if (flipped && ['1', '2', '3', '4'].includes(e.key)) rate([0, 0.5, 1, 1][Number(e.key) - 1]);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  if (!queue) {
    return (
      <div className="card card-pad max-w-3xl">
        <h2 className="h-display text-2xl">{t('cards.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('cards.text')}</p>
        {tally.good + tally.again > 0 && <div className="mt-4 rounded-xl bg-good/10 p-3 text-sm font-semibold text-good">{t('cards.done', { good: tally.good, again: tally.again })}</div>}
        <div className="label mb-2 mt-6">{t('cards.deck')}</div>
        <Seg<Deck> value={deck} onChange={setDeck} options={(['cap', 'flag', 'loc', 'shape'] as Deck[]).map((d) => ({ value: d, label: <span className="flex items-center gap-1.5">{DECK_ICON[d]}{t(`cards.deck.${d}` as never)}</span> }))} />
        <div className="label mb-2 mt-5">{t('setup.region')}</div>
        <Seg value={region} onChange={setRegion} options={REGIONS.map((r) => ({ value: r, label: t(`region.${r}` as never) }))} />
        <div className="mt-6 flex items-center gap-4">
          <button className="btn-primary" onClick={begin}><BookOpen className="h-4 w-4" />{t('cards.start')}</button>
          <span className="text-sm text-muted">{t('cards.dueInfo', { n: dueCount, total: pool.length })}</span>
        </div>
      </div>
    );
  }
  const c = queue[idx];
  const front = deck === 'cap' ? (
    <div className="text-center"><Flag code={c.cca2} className="mx-auto mb-4 h-16 w-24" /><div className="label">{t('cards.capitalOf')}</div><div className="h-display mt-1 text-3xl">{tx.name(c)}</div></div>
  ) : deck === 'flag' ? (
    <div className="text-center"><Flag code={c.cca2} className="mx-auto h-36 w-52 shadow-lift" /><div className="label mt-4">{t('cards.whichCountry')}</div></div>
  ) : deck === 'shape' ? (
    <div className="text-center"><div className="mx-auto h-48 w-48 text-ink"><Silhouette id={c.id} size={200} /></div><div className="label mt-2">{t('cards.whichCountry')}</div></div>
  ) : (
    <div className="h-full w-full"><div className="h-[260px] overflow-hidden rounded-xl"><WorldMap layer="plain" quiz interactive={false} marks={{ [c.id]: 'target' }} focusIds={[c.id, ...c.borders]} focusMaxZoom={10} showLabels={false} /></div><div className="label mt-3 text-center">{t('cards.whichCountry')}</div></div>
  );
  const back = (
    <div className="text-center">
      <Flag code={c.cca2} className="mx-auto mb-3 h-12 w-[4.5rem]" />
      <div className="h-display text-3xl">{deck === 'cap' ? tx.capitals(c) : tx.name(c)}</div>
      <div className="mt-1 text-sm text-muted">{deck === 'cap' ? tx.name(c) : `${tx.capitals(c)} · ${tx.continent(c.continent)}`}</div>
    </div>
  );
  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-3 flex items-center gap-3"><button type="button" className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={() => setQueue(null)} aria-label={t('cards.stop')}><X className="h-5 w-5" /></button><ProgressBar value={idx / queue.length} /><span className="shrink-0 text-sm font-semibold text-muted">{idx + 1}/{queue.length}</span></div>
      <div className="relative h-[380px] [perspective:1200px]">
        <motion.button type="button" onClick={() => setFlipped(!flipped)} animate={{ rotateY: flipped ? 180 : 0 }} transition={{ duration: 0.5, ease: [0.4, 0.1, 0.2, 1] }}
          className="absolute inset-0 rounded-3xl [transform-style:preserve-3d]" aria-label={t('cards.flip')}>
          <div className="card absolute inset-0 grid place-items-center p-6 [backface-visibility:hidden]">{front}<span className="absolute bottom-3 text-xs text-faint">{t('cards.tapToFlip')}</span></div>
          <div className="card topo-bg absolute inset-0 grid place-items-center p-6 [backface-visibility:hidden] [transform:rotateY(180deg)]">{back}</div>
        </motion.button>
      </div>
      <div className={`mt-4 grid grid-cols-4 gap-2 transition ${flipped ? '' : 'pointer-events-none opacity-40'}`}>
        {[{ k: 'again', s: 0, c: 'border-bad/50 text-bad' }, { k: 'hard', s: 0.5, c: 'border-warn/50 text-warn' }, { k: 'good', s: 1, c: 'border-accent/50 text-accent' }, { k: 'easy', s: 1, c: 'border-good/50 text-good' }].map((b, i) => (
          <button key={b.k} onClick={() => rate(b.s)} className={`rounded-xl border-2 bg-surface py-2.5 text-sm font-bold ${b.c}`}><span className="kbd mr-1 hidden sm:inline">{i + 1}</span>{t(`cards.${b.k}` as never)}</button>
        ))}
      </div>
      <div className="mt-3 flex justify-between text-xs text-muted">
        <button className="hover:text-ink" onClick={() => setQueue(null)}>{t('cards.stop')}</button>
        <span>{t('cards.keys')}</span>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------- goals
function GoalsTab() {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const p = useProgress();
  const [skill, setSkill] = useState<Goal['skill']>('cap');
  const [region, setRegion] = useState<RegionId>('europe');
  const [days, setDays] = useState(30);
  const today = dayKey();
  const progressOf = (g: Goal) => {
    const pool = regionPool(atlas, { region: g.region as RegionId });
    const done = pool.filter((c) => itemMastered(p, itemKey(g.skill, c.id))).length;
    return { done, total: pool.length };
  };
  useEffect(() => {
    for (const g of p.goals) if (!g.completedDay) { const pr = progressOf(g); if (pr.done >= pr.total) p.completeGoal(g.id, today); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.items]);
  const modeFor: Record<Goal['skill'], string> = { cap: 'capitals', flag: 'flags', loc: 'find-country', shape: 'silhouettes' };
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
      <div className="card card-pad h-fit">
        <h2 className="h-display text-2xl">{t('goals.new')}</h2>
        <p className="mt-1 text-sm text-muted">{t('goals.text')}</p>
        <div className="label mb-2 mt-5">{t('goals.what')}</div>
        <Seg<Goal['skill']> value={skill} onChange={setSkill} options={(['cap', 'flag', 'loc', 'shape'] as Goal['skill'][]).map((s) => ({ value: s, label: t(`cards.deck.${s}` as never) }))} />
        <div className="label mb-2 mt-4">{t('setup.region')}</div>
        <Seg value={region} onChange={setRegion} options={REGIONS.map((r) => ({ value: r, label: t(`region.${r}` as never) }))} />
        <div className="label mb-2 mt-4">{t('goals.within')}</div>
        <Seg value={String(days)} onChange={(v) => setDays(Number(v))} options={[7, 14, 30, 60, 90].map((d) => ({ value: String(d), label: t('goals.days', { n: d }) }))} />
        <div className="mt-4 rounded-xl bg-raised p-3 text-sm">{t('goals.preview', { what: t(`goals.what.${skill}` as never), region: t(`region.${region}` as never), n: days })}</div>
        <button className="btn-primary mt-4 w-full" onClick={() => p.addGoal({ id: String(Date.now()), skill, region, createdDay: today, deadline: addDays(today, days) })}><Plus className="h-4 w-4" />{t('goals.add')}</button>
      </div>
      <div className="space-y-3">
        {p.goals.length === 0 && <EmptyState icon={<Target className="h-5 w-5" />} title={t('goals.empty')} text={t('goals.emptyText')} />}
        {p.goals.map((g) => {
          const pr = progressOf(g);
          const left = daysBetween(today, g.deadline);
          const totalDays = Math.max(1, daysBetween(g.createdDay, g.deadline));
          const expected = Math.min(1, (totalDays - left) / totalDays);
          const pct = pr.done / pr.total;
          const status = g.completedDay ? 'done' : left < 0 ? 'late' : pct >= expected ? 'ontrack' : 'behind';
          return (
            <div key={g.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-display text-lg font-semibold">{t('goals.title', { what: t(`goals.what.${g.skill}` as never), region: t(`region.${g.region}` as never) })}</div>
                  <div className="text-sm text-muted">{g.completedDay ? t('goals.completedOn', { date: tx.date(g.completedDay) }) : left >= 0 ? t('goals.left', { n: left, date: tx.date(g.deadline) }) : t('goals.expired')}</div>
                </div>
                <span className={`chip ${status === 'done' || status === 'ontrack' ? 'border-good/40 bg-good/10 text-good' : status === 'behind' ? 'border-warn/40 bg-warn/10 text-warn' : 'border-bad/40 bg-bad/10 text-bad'}`}>{t(`goals.status.${status}` as never)}</span>
              </div>
              <div className="mt-4 flex items-center gap-3"><ProgressBar value={pct} /><span className="shrink-0 text-sm font-bold">{pr.done}/{pr.total}</span></div>
              <div className="mt-4 flex gap-2">
                {!g.completedDay && <Link to={quizUrl({ mode: modeFor[g.skill] as never, region: g.region as never, difficulty: 'adaptive', count: 10 })} className="btn-primary px-3 py-2 text-xs"><Play className="h-3.5 w-3.5" />{t('goals.practice')}</Link>}
                <button className="btn-ghost px-3 py-2 text-xs" onClick={() => p.removeGoal(g.id)}><Trash2 className="h-3.5 w-3.5" />{t('common.remove')}</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------- journey
function JourneyTab() {
  const { t } = useT();
  const journey = useProgress((s) => s.journey);
  const STAGE_ICON: Record<string, React.ReactNode> = { lesson: <BookOpen className="h-5 w-5" />, locate: <MapPin className="h-5 w-5" />, capitals: <Landmark className="h-5 w-5" />, flags: <FlagIcon className="h-5 w-5" />, shapes: <Shapes className="h-5 w-5" />, challenge: <Target className="h-5 w-5" /> };
  return (
    <div className="space-y-6">
      {JOURNEY.map((ch, ci) => {
        const doneCount = ch.stages.filter((s) => journey[s.id]?.done).length;
        const open = stageUnlocked(journey, ci, 0);
        return (
          <section key={ch.region} className={`card overflow-hidden ${open ? '' : 'opacity-70'}`}>
            <div className="flex items-center justify-between gap-3 border-b border-line bg-raised/50 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy font-display font-semibold text-sand">{ci + 1}</span>
                <div><h2 className="h-display text-xl">{t(`region.${ch.region}` as never)}</h2><div className="text-xs text-muted">{t('journey.progress', { n: doneCount, total: ch.stages.length })}</div></div>
              </div>
              {!open && <Lock className="h-5 w-5 text-faint" />}
            </div>
            <ol className="relative grid gap-3 p-5 sm:grid-cols-3 lg:grid-cols-6">
              {ch.stages.map((s, si) => {
                const unlocked = stageUnlocked(journey, ci, si);
                const st = journey[s.id];
                const href = s.type === 'lesson' ? `/learn?tab=cards&region=${ch.region}&journey=${encodeURIComponent(s.id)}` : quizUrl({ ...s.config, mode: s.config.mode!, region: ch.region, difficulty: 'medium', journey: s.id });
                const inner = (
                  <>
                    <span className={`grid h-11 w-11 place-items-center rounded-full border-2 ${st?.done ? 'border-good bg-good text-white' : unlocked ? 'border-accent text-accent' : 'border-line text-faint'}`}>{st?.done ? <Check className="h-5 w-5" /> : unlocked ? STAGE_ICON[s.type] : <Lock className="h-4 w-4" />}</span>
                    <span className="mt-2 text-sm font-semibold">{t(`journey.stage.${s.type}` as never)}</span>
                    <span className="text-[11px] text-muted">{st ? t('journey.best', { pct: Math.round(st.best * 100) }) : s.pass ? t('journey.pass', { pct: Math.round(s.pass * 100) }) : t('journey.lesson')}</span>
                  </>
                );
                return (
                  <li key={s.id}>
                    {unlocked ? <Link to={href} className="flex flex-col items-center rounded-2xl p-3 text-center transition hover:bg-raised">{inner}</Link> : <div className="flex flex-col items-center p-3 text-center">{inner}</div>}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <p className="flex items-center gap-1.5 text-xs text-muted"><RotateCcw className="h-3.5 w-3.5" />{t('journey.note')}</p>
    </div>
  );
}
