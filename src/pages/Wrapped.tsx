import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CalendarHeart, ChevronLeft, ChevronRight, Share2, Sparkles, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress, progressSnapshot } from '@/state/progress';
import { useAuth } from '@/state/auth';
import { useReducedMotion } from '@/state/settings';
import { Flag } from '@/components/map/Silhouette';
import { computeWrapped, wrappedSeason, wrappedYear, wrappedYears, type Wrapped } from '@/lib/wrapped';
import { shareText } from '@/lib/share';

interface Slide { id: string; bg: string; content: ReactNode }

export default function WrappedPage() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, num, name } = tx;
  const [params] = useSearchParams();
  const year = Number(params.get('year')) || wrappedYear();
  const updatedAt = useProgress((s) => s.updatedAt);
  const user = useAuth((s) => s.user);
  const w = useMemo(() => computeWrapped(progressSnapshot(), atlas, year), [atlas, year, updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [shared, setShared] = useState<string | null>(null);
  const reduced = useReducedMotion();

  const big = (v: ReactNode, label: string) => <div><div className="font-display text-5xl font-semibold leading-none sm:text-6xl">{v}</div><div className="mt-2 text-white/70">{label}</div></div>;
  const slides: Slide[] = useMemo(() => {
    const s: Slide[] = [];
    s.push({ id: 'intro', bg: 'from-[#0b1b2b] to-[#1d4e89]', content: <>
      <Sparkles className="h-10 w-10 text-sand" />
      <div className="label mt-6 text-white/60">GeoAtlas</div>
      <h1 className="h-display mt-2 text-5xl">{t('wrapped.introTitle', { year })}</h1>
      <p className="mt-4 max-w-sm text-lg text-white/75">{user?.name ? t('wrapped.introName', { name: user.name }) : t('wrapped.intro')}</p>
    </> });
    if (!w.days) {
      s.push({ id: 'empty', bg: 'from-[#1d4e89] to-[#0b1b2b]', content: <p className="text-xl">{t('wrapped.empty', { year })}</p> });
      return s;
    }
    s.push({ id: 'time', bg: 'from-[#1d4e89] to-[#2a9d8f]', content: <>
      <p className="text-lg text-white/75">{t('wrapped.timeLead')}</p>
      <div className="mt-6 grid gap-6">{big(num(w.days), t('wrapped.days'))}{big(num(w.minutes), t('wrapped.minutes'))}{big(num(w.xp), 'XP')}</div>
    </> });
    s.push({ id: 'answers', bg: 'from-[#2a9d8f] to-[#264653]', content: <>
      <p className="text-lg text-white/75">{t('wrapped.answersLead')}</p>
      <div className="mt-6 grid gap-6">{big(num(w.answers), t('wrapped.answers'))}{big(`${w.answers ? Math.round((w.correct / w.answers) * 100) : 0}%`, t('wrapped.accuracy'))}{big(num(w.quizzes), t('wrapped.quizzes'))}</div>
    </> });
    s.push({ id: 'streak', bg: 'from-[#e76f51] to-[#9c2f4a]', content: <>
      <p className="text-lg text-white/75">{t('wrapped.streakLead')}</p>
      <div className="mt-6 grid gap-6">
        {big(num(w.longestRun), t('wrapped.run'))}
        {w.bestDay && big(tx.date(w.bestDay.day, { day: 'numeric', month: 'long' }), t('wrapped.bestDay', { xp: num(w.bestDay.xp) }))}
        {w.bestMonth && big(tx.date(`${year}-${String(w.bestMonth.month).padStart(2, '0')}-15`, { month: 'long' }), t('wrapped.bestMonth'))}
      </div>
    </> });
    s.push({ id: 'persona', bg: 'from-[#6d3fc0] to-[#1d4e89]', content: <>
      <p className="text-lg text-white/75">{t('wrapped.personaLead')}</p>
      <h2 className="h-display mt-6 text-5xl text-sand">{w.persona.startsWith('cont:') ? t('wrapped.persona.cont', { continent: tx.continent(w.persona.slice(5)) }) : t(`wrapped.persona.${w.persona}` as never)}</h2>
      <p className="mt-4 max-w-sm text-white/75">{w.persona.startsWith('cont:') ? t('wrapped.personaText.cont') : t(`wrapped.personaText.${w.persona}` as never)}</p>
      {w.topMode && <p className="mt-6 text-white/80">{t('wrapped.topMode', { mode: t(`mode.${w.topMode.mode}.name` as never), n: w.topMode.n })}</p>}
    </> });
    const hard = w.hardest ? atlas.byId.get(w.hardest.id) : null;
    s.push({ id: 'knowledge', bg: 'from-[#264653] to-[#2a9d8f]', content: <>
      <p className="text-lg text-white/75">{t('wrapped.knownLead', { year })}</p>
      <div className="mt-6">{big(`${w.known}/${atlas.playable.length}`, t('wrapped.known'))}</div>
      {w.topContinent && <p className="mt-6 text-white/80">{t('wrapped.topContinent', { continent: tx.continent(w.topContinent) })}</p>}
      {hard && <div className="mt-8 flex items-center gap-3 rounded-2xl bg-white/10 p-4"><Flag code={hard.cca2} className="h-8 w-12 rounded" /><div><div className="label text-white/60">{t('wrapped.hardest')}</div><div className="font-display text-xl font-semibold">{name(hard)}</div><div className="text-sm text-white/65">{t('wrapped.hardestN', { n: w.hardest!.n })}</div></div></div>}
    </> });
    s.push({ id: 'games', bg: 'from-[#f4a261] to-[#e76f51]', content: <>
      <p className="text-lg text-white/80">{t('wrapped.gamesLead')}</p>
      <div className="mt-6 grid gap-6">
        {big(num(w.daily.n), t('wrapped.daily', { pct: Math.round(w.daily.avg * 100) }))}
        {big(num(w.hotcold), t('wrapped.hotcold'))}
        {big(num(w.badges), t('wrapped.badges'))}
      </div>
    </> });
    if (w.travelTotal) s.push({ id: 'travel', bg: 'from-[#0077b6] to-[#00b4d8]', content: <>
      <p className="text-lg text-white/80">{t('wrapped.travelLead')}</p>
      <div className="mt-6 grid gap-6">{big(num(w.travelTotal), t('wrapped.travelTotal'))}{w.travelNew > 0 && big(`+${num(w.travelNew)}`, t('wrapped.travelNew', { year }))}</div>
    </> });
    s.push({ id: 'end', bg: 'from-[#0b1b2b] to-[#6d3fc0]', content: <>
      <CalendarHeart className="h-10 w-10 text-sand" />
      <h2 className="h-display mt-6 text-4xl">{t('wrapped.endTitle', { year })}</h2>
      <ul className="mt-6 space-y-2 text-lg">
        <li>📅 {t('wrapped.sumDays', { n: num(w.days) })}</li>
        <li>✅ {t('wrapped.sumAnswers', { n: num(w.correct) })}</li>
        <li>🔥 {t('wrapped.sumRun', { n: w.longestRun })}</li>
        <li>🌍 {t('wrapped.sumKnown', { n: w.known })}</li>
      </ul>
      <p className="mt-6 text-white/75">{t('wrapped.endText', { next: year + 1 })}</p>
    </> });
    return s;
  }, [w, atlas, tx, year, user?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = slides.length - 1;
  const go = (d: number) => setI((n) => Math.max(0, Math.min(last, n + d)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const slide = slides[Math.min(i, last)];
  const share = async () => setShared(await shareText(wrappedShareText(w, tx.t, tx.continent)));
  return (
    <div className="mx-auto max-w-md">
      <div className="mb-3 flex items-center justify-between">
        <Link to="/" className="btn-ghost h-10 w-10 p-0" aria-label={t('common.close')}><X className="h-5 w-5" /></Link>
        <span className="label">{t('wrapped.title', { year })}</span>
        <span className="w-10" />
      </div>
      <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${slide.bg} text-white shadow-lift`} data-testid="wrapped">
        <div className="absolute inset-x-3 top-3 z-10 flex gap-1" aria-hidden>
          {slides.map((s, k) => <span key={s.id} className={`h-1 flex-1 rounded-full ${k <= i ? 'bg-white' : 'bg-white/30'}`} />)}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={slide.id} initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -12 }} transition={{ duration: 0.3 }}
            className="flex min-h-[70vh] flex-col justify-center px-7 pb-20 pt-12" data-testid={`wrapped-${slide.id}`}>
            {slide.content}
          </motion.div>
        </AnimatePresence>
        <button type="button" className="absolute inset-y-0 left-0 w-1/3" onClick={() => go(-1)} aria-label={t('common.previous')} />
        <button type="button" className="absolute inset-y-0 right-0 w-2/3" onClick={() => go(1)} aria-label={t('common.next')} />
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 p-4">
          <button type="button" className="grid h-10 w-10 place-items-center rounded-full bg-white/15 disabled:opacity-30" onClick={() => go(-1)} disabled={i === 0} aria-label={t('common.previous')}><ChevronLeft className="h-5 w-5" /></button>
          {i === last
            ? <button type="button" className="btn-primary" onClick={share} data-testid="wrapped-share"><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('wrapped.share')}</button>
            : <span className="text-sm text-white/60">{i + 1}/{slides.length}</span>}
          <button type="button" className="grid h-10 w-10 place-items-center rounded-full bg-white/15 disabled:opacity-30" onClick={() => go(1)} disabled={i === last} aria-label={t('common.next')}><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>
    </div>
  );
}

export function wrappedShareText(w: Wrapped, t: ReturnType<typeof useT>['t'], continent: (c: string) => string): string {
  const persona = w.persona.startsWith('cont:') ? t('wrapped.persona.cont', { continent: continent(w.persona.slice(5)) }) : t(`wrapped.persona.${w.persona}` as never);
  return [
    `🌍 ${t('wrapped.title', { year: w.year })}`,
    `📅 ${t('wrapped.sumDays', { n: w.days })}`,
    `✅ ${t('wrapped.sumAnswers', { n: w.correct })}`,
    `🔥 ${t('wrapped.sumRun', { n: w.longestRun })}`,
    `🗺️ ${t('wrapped.sumKnown', { n: w.known })}`,
    `✨ ${persona}`,
  ].join('\n');
}

/** Dashboard banner in December and January, and the entry on your profile. */
export function WrappedBanner({ always = false }: { always?: boolean }) {
  const { t } = useT();
  const activity = useProgress((s) => s.activity);
  const years = useMemo(() => wrappedYears({ activity } as never), [activity]);
  const season = wrappedSeason();
  if (!always && (!season || !years.includes(wrappedYear()))) return null;
  if (always && !years.length) return null;
  const list = always ? years : [wrappedYear()];
  return (
    <section className="card relative overflow-hidden bg-gradient-to-br from-[#1d4e89] to-[#6d3fc0] text-white" data-testid="wrapped-banner">
      <div className="flex flex-wrap items-center gap-4 p-5 sm:p-6">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15"><Sparkles className="h-6 w-6 text-sand" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="h-display text-xl">{t('wrapped.bannerTitle', { year: list[0] })}</h2>
          <p className="text-sm text-white/75">{t('wrapped.bannerText')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {list.map((y) => <Link key={y} to={`/wrapped?year=${y}`} className="btn-primary bg-white text-navy hover:bg-white/90">{always && list.length > 1 ? y : t('wrapped.open')}<ArrowRight className="h-4 w-4" /></Link>)}
        </div>
      </div>
    </section>
  );
}
