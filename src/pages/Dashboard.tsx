import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Flame, Star, Trophy, Target, Brain, Globe2, Landmark, Flag as FlagIcon, CalendarDays, ArrowRight, Play, Sparkles, Clock, GraduationCap, History, Medal } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress, liveStreak, type QuizRecord } from '@/state/progress';
import { ReviewCard } from '@/components/ReviewCard';
import { LeagueCard } from '@/components/League';
import { EventBanner } from '@/components/EventBanner';
import { TournamentCard } from '@/components/Tournament';
import { ConquestCard } from '@/components/conquest/ConquestCard';
import { WrappedBanner } from '@/pages/Wrapped';
import { useSettings } from '@/state/settings';
import { computeStats, lastDays, recommendQuiz, countryOfDay, factOfDay } from '@/lib/stats';
import { levelFromXp, rankOf } from '@/lib/xp';
import { useToday } from '@/hooks/useToday';
import { dailyTheme } from '@/lib/quiz/daily';
import { FOG, WorldMap } from '@/components/map/WorldMap';
import { discoveryStats } from '@/lib/explore';
import { Flag } from '@/components/map/Silhouette';
import { AnimatedNumber, EmptyState, ProgressBar, Ring, Seg, StatCard } from '@/components/ui';
import { MASTERY_COLORS } from '@/lib/mapUtil';
import { quizUrl } from '@/lib/quiz/url';
import { countryFacts } from '@/lib/facts';

export default function Dashboard() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const navigate = useNavigate();
  const p = useProgress();
  const weeklyGoal = useSettings((s) => s.weeklyGoalXp);
  const stats = useMemo(() => computeStats(p, atlas), [p, atlas]);
  const [mapLayer, setMapLayer] = useState<'knowledge' | 'explore'>('knowledge');
  const discovered = useMemo(() => discoveryStats(atlas, p.items), [atlas, p.items]);
  const week = useMemo(() => lastDays(p, 7), [p]);
  const rec = useMemo(() => recommendQuiz(p, atlas), [p, atlas]);
  const today = useToday();
  const daily = p.daily[today];
  const theme = dailyTheme(today);
  const cod = countryOfDay(atlas, today);
  const codFacts = useMemo(() => countryFacts(atlas, cod, tx).slice(0, 2), [atlas, cod, tx]);
  const fact = factOfDay(today);
  const { level, progress, into, span } = levelFromXp(p.xp);
  const rank = rankOf(level);
  const streak = liveStreak(p.streak);
  const weekXp = week.reduce((a, d) => a + d.xp, 0);
  const hour = new Date().getHours();
  const greet = hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const records = [
    { k: t('records.answerStreak'), v: p.records['answers:streak']?.value },
    { k: t('records.dayStreak'), v: p.streak.best || undefined },
    { k: t('records.allCountries'), v: Math.max(0, ...Object.entries(p.records).filter(([k]) => k.startsWith('all:')).map(([, v]) => v.value)) || undefined },
    { k: t('records.bestDaily'), v: Object.values(p.daily).length ? `${Math.round(Math.max(...Object.values(p.daily).map((d) => d.score)) * 100)}%` : undefined },
  ];

  return (
    <div className="space-y-6">
      <EventBanner day={today} show="open" />
      <WrappedBanner />
      {/* daily challenge, prominent until it is done today */}
      {!daily && (
        <section className="card relative overflow-hidden border-sand/40 bg-sand/10 p-5 sm:p-6" aria-label={t('nav.daily')}>
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sand/20 text-sand"><CalendarDays className="h-7 w-7" /></span>
            <div className="min-w-0 flex-1 basis-48">
              <div className="label">{t('nav.daily')} · {t(`dailyTheme.${theme.id}` as never)}</div>
              <h2 className="font-display text-xl font-semibold leading-tight">{t('dash.dailyHeroTitle')}</h2>
              <p className="mt-0.5 text-sm text-muted">{t('dash.dailyTodo', { n: theme.modes.length })}</p>
            </div>
            <Link to="/daily" className="btn-primary w-full sm:w-auto"><Play className="h-4 w-4" />{t('dash.dailyHeroCta')}</Link>
          </div>
        </section>
      )}

      {/* hero */}
      <section className="card relative overflow-hidden bg-navy text-white">
        <div className="topo-bg absolute inset-0 opacity-60" />
        <div className="relative grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <div className="label text-white/50">{t(`greet.${greet}` as never)}</div>
            <h1 className="h-display mt-2 text-3xl leading-tight sm:text-4xl">{t('dash.title')}</h1>
            <p className="mt-2 max-w-lg text-white/65">{stats.answers ? t('dash.subtitle', { n: stats.practised, total: atlas.playable.length }) : t('dash.subtitleNew')}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to={quizUrl(rec.cfg)} className="btn-primary grow sm:grow-0"><Play className="h-4 w-4" />{t('dash.recommendedCta')}</Link>
              <Link to="/learn" className="btn grow sm:grow-0 border border-white/15 bg-white/5 text-white hover:bg-white/10"><GraduationCap className="h-4 w-4" />{p.session ? t('dash.continueLearning') : t('dash.startLearning')}</Link>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white/[0.06] p-4 backdrop-blur sm:gap-5 sm:p-5">
            <Ring value={progress} size={84} stroke={8} color="#34c492">
              <div><div className="font-display text-2xl font-semibold">{level}</div><div className="text-[9px] font-bold uppercase tracking-widest text-white/50">{t('common.level')}</div></div>
            </Ring>
            <div className="min-w-[8.5rem] flex-1">
              <div className="font-display text-lg font-semibold leading-tight text-sand [hyphens:auto] sm:text-xl">{t(`rank.${rank.id}` as never)}</div>
              <div className="text-sm text-white/60">{t('dash.toNext', { n: tx.num(span - into) })}</div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold">
                <span className="flex items-center gap-1"><Star className="h-4 w-4 text-sand" /><AnimatedNumber value={p.xp} format={(v) => tx.num(Math.round(v))} /> XP</span>
                <span className={`flex items-center gap-1 ${streak ? 'text-warn' : 'text-white/40'}`}><Flame className="h-4 w-4" />{t('dash.streakDays', { n: streak })}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* stat row */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={<Brain className="h-5 w-5" />} label={t('dash.knowledge')} value={<AnimatedNumber value={stats.knowledge * 100} format={(v) => `${Math.round(v)}%`} />} sub={t('dash.knowledgeSub')} />
        <StatCard icon={<Target className="h-5 w-5" />} label={t('dash.accuracy')} value={stats.answers ? <AnimatedNumber value={stats.accuracy * 100} format={(v) => `${Math.round(v)}%`} /> : '—'} sub={t('dash.answers', { n: tx.num(stats.answers) })} />
        <StatCard icon={<Trophy className="h-5 w-5" />} label={t('dash.quizzes')} value={<AnimatedNumber value={p.counters.quizzes || 0} />} sub={t('dash.perfect', { n: p.counters.perfect || 0 })} accent="text-sand" />
        <StatCard icon={<Flame className="h-5 w-5" />} label={t('dash.streak')} value={streak} sub={<>{t('dash.bestStreak', { n: p.streak.best })}{(p.streak.freezes ?? 0) > 0 && <span className="ml-1 whitespace-nowrap text-sky-400" title={t('freeze.title')}>· ❄ {p.streak.freezes}</span>}</>} accent="text-warn" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {/* knowledge map */}
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
            <div>
              <h2 className="h-display text-xl">{mapLayer === 'explore' ? t('layer.explore') : t('dash.mapTitle')}</h2>
              <p className="text-sm text-muted">{mapLayer === 'explore' ? t('explore.count', { n: discovered.discovered, total: discovered.total }) : t('dash.mapSub')}</p>
            </div>
            <Seg value={mapLayer} onChange={setMapLayer} ariaLabel={t('dash.mapTitle')} options={[{ value: 'knowledge', label: t('dash.mapKnowledge') }, { value: 'explore', label: t('dash.mapExplore') }]} />
            <div className="flex flex-wrap gap-3 text-xs">
              {[
                { icon: <Globe2 className="h-3.5 w-3.5" />, k: t('dash.mCountries'), v: stats.masteredCountries },
                { icon: <Landmark className="h-3.5 w-3.5" />, k: t('dash.mCapitals'), v: stats.masteredCapitals },
                { icon: <FlagIcon className="h-3.5 w-3.5" />, k: t('dash.mFlags'), v: stats.masteredFlags },
              ].map((x) => <span key={x.k} className="chip">{x.icon}<b className="text-ink">{x.v}</b>/{atlas.playable.length} {x.k}</span>)}
            </div>
          </div>
          <div className="h-[300px] sm:h-[380px]">
            <WorldMap layer={mapLayer} showLabels={false} onCountryClick={(id) => navigate(`/atlas?c=${id}&layer=${mapLayer}`)} />
          </div>
          <div className="flex flex-wrap gap-3 border-t border-line px-5 py-3 text-[11px] text-muted">
            {mapLayer === 'explore'
              ? ([['var(--pol-1)', 'explore.discovered'], [`color-mix(in srgb, var(--pol-1) 40%, ${FOG})`, 'explore.seen'], [FOG, 'explore.fog']] as const).map(([bg, k]) => <span key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: bg }} />{t(k)}</span>)
              : [0, 1, 2, 3, 4].map((l) => <span key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: MASTERY_COLORS[l] }} />{t(`mastery.${l}` as never)}</span>)}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {/* daily (once done; until then it is the banner at the top) */}
          {/* daily and events that are done today: small, below the map's side */}
          {daily && <Link to="/daily" className="card group flex items-center gap-3 px-4 py-3 transition hover:shadow-lift">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sand/15 text-sand"><CalendarDays className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{t('nav.daily')} · {t(`dailyTheme.${theme.id}` as never)}</div>
              <div className="text-xs text-muted">{t('dash.dailyDone', { pct: Math.round(daily.score * 100) })}</div>
            </div>
            <ArrowRight className="h-4 w-4 text-faint transition group-hover:translate-x-1 group-hover:text-accent" />
          </Link>}
          <ReviewCard min={5} />
          <EventBanner day={today} show="done" />
          <LeagueCard />
          <TournamentCard />
          <ConquestCard />
          {/* recommendation */}
          <div className="card p-5">
            <div className="label mb-1 flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5 text-accent" />{t('dash.recommended')}</div>
            <div className="font-display text-lg font-semibold">{t(`mode.${rec.cfg.mode}.name` as never)} · {t(`region.${rec.cfg.region ?? 'world'}` as never)}</div>
            <p className="mt-1 text-sm text-muted">{rec.reason === 'start' ? t('rec.start') : rec.reason === 'mistakes' ? t('rec.mistakes', { n: p.mistakes.length }) : rec.reason === 'skill' ? t('rec.skill', { skill: t(`skill.${rec.skill}` as never) }) : t('rec.continent', { continent: tx.continent(rec.continent!) })}</p>
            <Link to={quizUrl(rec.cfg)} className="btn-primary mt-4 w-full"><Play className="h-4 w-4" />{t('setup.start')}</Link>
          </div>
          {/* weekly chart */}
          <div className="card p-5">
            <div className="mb-1 flex items-center justify-between">
              <div className="label">{t('dash.week')}</div>
              <span className="text-xs font-semibold text-muted">{tx.num(weekXp)} / {tx.num(weeklyGoal)} XP</span>
            </div>
            <ProgressBar value={weekXp / weeklyGoal} className="mb-3" />
            <WeekBars week={week} today={today} />
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        {/* continents */}
        <div className="card p-5">
          <h2 className="h-display mb-4 text-xl">{t('dash.continents')}</h2>
          <ul className="space-y-3.5">
            {stats.continents.map((c) => (
              <li key={c.id}>
                <Link to={quizUrl({ mode: 'find-country', region: c.id as never, difficulty: 'adaptive', count: 10 })} className="group block">
                  <div className="mb-1 flex justify-between text-sm"><span className="font-semibold group-hover:text-accent">{tx.continent(c.id)}</span><span className="text-muted">{c.mastered}/{c.total} · {Math.round(c.value * 100)}%</span></div>
                  <ProgressBar value={c.value} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {/* country of the day */}
        <Link to={`/atlas?c=${cod.id}`} className="card group overflow-hidden transition hover:shadow-lift">
          <div className="flex items-center gap-4 p-5">
            <Flag code={cod.cca2} className="h-12 w-[4.5rem]" />
            <div className="min-w-0">
              <div className="label">{t('dash.cod')}</div>
              <div className="font-display text-xl font-semibold group-hover:text-accent">{name(cod)}</div>
              <div className="text-sm text-muted">{tx.capitals(cod)} · {tx.continent(cod.continent)}</div>
            </div>
          </div>
          <dl className="grid grid-cols-3 border-y border-line text-center">
            <div className="p-3"><dt className="label">{t('panel.population')}</dt><dd className="mt-1 font-semibold">{cod.population ? tx.compact(cod.population.value) : '—'}</dd></div>
            <div className="border-x border-line p-3"><dt className="label">{t('panel.area')}</dt><dd className="mt-1 font-semibold">{cod.area ? tx.compact(cod.area) : '—'} km²</dd></div>
            <div className="p-3"><dt className="label">{t('panel.neighbors')}</dt><dd className="mt-1 font-semibold">{cod.borders.length}</dd></div>
          </dl>
          <ul className="space-y-1.5 p-5 text-sm text-muted">{(codFacts.length ? codFacts : [t('dash.codFallback', { country: name(cod), highest: cod.highest?.name ?? '—' })]).map((f) => <li key={f} className="flex gap-2"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sand" />{f}</li>)}</ul>
        </Link>
        {/* fact */}
        <div className="card topo-bg flex flex-col p-5">
          <div className="label mb-2">{t('dash.fact')}</div>
          <p className="font-display text-lg leading-snug">“{fact[tx.lang]}”</p>
          {fact.link && <Link to={`/atlas?c=${fact.link}`} className="mt-auto pt-4 text-sm font-semibold text-accent hover:underline">{t('dash.showOnMap')} →</Link>}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="h-display flex items-center gap-2 text-xl"><History className="h-5 w-5 text-muted" />{t('dash.recent')}</h2><Link to="/progress" className="text-sm font-semibold text-accent hover:underline">{t('dash.allHistory')}</Link></div>
          {p.quizzes.length === 0 ? (
            <EmptyState icon={<Play className="h-5 w-5" />} title={t('dash.noQuizzes')} text={t('dash.noQuizzesText')} action={<Link to="/quizzes" className="btn-primary">{t('nav.quizzes')}</Link>} />
          ) : (
            <ul className="divide-y divide-line">
              {p.quizzes.slice(0, 6).map((q) => (
                <motion.li key={q.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 py-2.5">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-bold ${q.score >= 0.8 ? 'bg-good/15 text-good' : q.score >= 0.5 ? 'bg-warn/15 text-warn' : 'bg-bad/15 text-bad'}`}>{Math.round(q.score * 100)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{q.mode === 'daily' ? t('nav.daily') : t(`mode.${q.mode}.name` as never)}</div>
                    <div className="truncate text-xs text-muted">{t(`region.${q.region}` as never)} · {t(`diff.${q.difficulty}` as never)} · {tx.date(q.ts, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                  <span className="text-xs font-bold text-accent">+{q.xp} XP</span>
                  {canReplay(q) && <Link to={quizUrl({ mode: q.mode as never, region: q.region as never, difficulty: q.difficulty, gameMode: q.gameMode as never })} className="btn-ghost h-8 w-8 p-0" aria-label={t('quiz.playAgain')}><Play className="h-4 w-4" /></Link>}
                </motion.li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <h2 className="h-display mb-3 flex items-center gap-2 text-xl"><Medal className="h-5 w-5 text-sand" />{t('dash.records')}</h2>
          <dl className="divide-y divide-line">
            {records.map((r) => <div key={r.k} className="flex items-center justify-between py-2.5 text-sm"><dt className="text-muted">{r.k}</dt><dd className="font-display text-lg font-semibold">{r.v ?? '—'}</dd></div>)}
            <div className="flex items-center justify-between py-2.5 text-sm"><dt className="text-muted">{t('dash.avgSpeed')}</dt><dd className="flex items-center gap-1 font-display text-lg font-semibold"><Clock className="h-4 w-4 text-faint" />{stats.answers ? `${tx.num1(stats.avgMs / 1000)} s` : '—'}</dd></div>
          </dl>
        </div>
      </section>
    </div>
  );
}

/** Quizzes that can be started again from their stored settings (not a boss, own country list or review round). */
const canReplay = (q: QuizRecord) => q.mode !== 'daily' && q.mode !== 'dagprik' && q.mode !== 'boss' && q.mode !== 'conquest' && q.region !== 'custom' && q.gameMode !== 'review';

/** Lightweight 7-day XP chart (plain SVG/HTML, keeps the charting library out of the start-up bundle). */
function WeekBars({ week, today }: { week: { day: string; xp: number; answers: number }[]; today: string }) {
  const tx = useT();
  const max = Math.max(10, ...week.map((d) => d.xp));
  return (
    <div className="flex h-36 items-end gap-2" role="img" aria-label={tx.t('dash.week')}>
      {week.map((d) => (
        <div key={d.day} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${tx.date(d.day, { weekday: 'long', day: 'numeric', month: 'short' })}: ${d.xp} XP`}>
          <span className="text-[10px] font-bold text-muted opacity-0 transition group-hover:opacity-100">{d.xp}</span>
          <motion.div className={`w-full rounded-t-md rounded-b-sm ${d.day === today ? 'bg-accent' : 'bg-ocean/55'}`}
            initial={{ height: 0 }} animate={{ height: `${Math.max(d.xp ? 6 : 2, (d.xp / max) * 100)}%` }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} />
          <span className="text-[11px] text-muted">{tx.date(d.day, { weekday: 'short' })}</span>
        </div>
      ))}
    </div>
  );
}
