import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Play, Check, Flame, Gift, Snowflake, Share2 } from 'lucide-react';
import { resultText, shareText } from '@/lib/share';
import { MAX_FREEZES, daysToFreeze } from '@/lib/streak';
import { useT } from '@/i18n';
import { useProgress, liveStreak } from '@/state/progress';
import { addDays } from '@/lib/random';
import { useToday } from '@/hooks/useToday';
import { dailyConfig, dailyTheme } from '@/lib/quiz/daily';
import { resumeInfo } from '@/lib/quiz/resume';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { PageHeader } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { MODE_META } from '@/lib/quiz/types';
import { FriendsDaily } from '@/components/FriendsBoard';
import { HotCold } from '@/components/HotCold';
import { DagprikScore } from '@/components/quiz/DagprikScore';
import { PINS, dagprikLine, hasDagprik } from '@/lib/dagprik';
import { DetectiveCard } from '@/components/GamesRow';
import { HopCard } from '@/pages/Hop';

export default function Daily() {
  const tx = useT();
  const { t } = tx;
  const daily = useProgress((s) => s.daily);
  const streak = useProgress((s) => s.streak);
  const today = useToday();
  // the day of the run on screen: a run that goes on past midnight stays the challenge it started as
  const [playing, setPlaying] = useState<string | null>(null);
  const playCfg = useMemo(() => (playing ? dailyConfig(playing) : null), [playing]);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [picked, setPicked] = useState<string | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const theme = dailyTheme(today);
  const result = daily[today];
  const cfg = useMemo(() => dailyConfig(today), [today]);
  const cur = liveStreak(streak);
  const resume = playing || result ? null : resumeInfo(cfg);
  const toFreeze = daysToFreeze(streak, today);

  // consecutive daily-challenge days ending today/yesterday
  let dailyStreak = 0;
  for (let d = result ? today : addDays(today, -1); daily[d]; d = addDays(d, -1)) dailyStreak++;

  if (playCfg) return <QuizRunner key={playing} cfg={playCfg} onExit={() => setPlaying(null)} embedded />;

  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const offset = (first.getDay() + 6) % 7; // Monday first
  const cells = Array.from({ length: offset + days }, (_, i) => (i < offset ? null : `${month}-${String(i - offset + 1).padStart(2, '0')}`));
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const monthDone = cells.filter((c) => c && daily[c]).length;
  const weekdays = Array.from({ length: 7 }, (_, i) => tx.date(`2024-01-0${i + 1}`, { weekday: 'short' }));

  return (
    <div>
      <PageHeader eyebrow={t('nav.daily')} title={t('daily.title')} subtitle={t('daily.subtitle')} />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="card relative overflow-hidden bg-navy text-white">
          <div className="topo-bg absolute inset-0 opacity-60" />
          <div className="relative p-6 sm:p-8">
            <div className="label text-white/50">{tx.date(today, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
            <h2 className="h-display mt-2 text-3xl">{t(`dailyTheme.${theme.id}` as never)}</h2>
            <p className="mt-2 max-w-md text-white/65">{t(`dailyTheme.${theme.id}.desc` as never)}</p>
            <div className="mt-5 flex flex-wrap gap-1.5">
              {[...new Set(theme.modes)].map((mo) => { const n = theme.modes.filter((x) => x === mo).length; return <span key={mo} className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold"><Icon name={MODE_META[mo as keyof typeof MODE_META].icon} size={13} />{n > 1 ? `${n}× ` : ''}{t(`mode.${mo}.name` as never)}</span>; })}
              {hasDagprik(today) && <span className="flex items-center gap-1.5 rounded-full bg-accent/30 px-2.5 py-1 text-xs font-semibold"><Icon name="MapPin" size={13} />{PINS}× {t('dagprik.title')}</span>}
            </div>
            {hasDagprik(today) && !result && <p className="mt-3 max-w-md text-sm text-white/65">{t('dagprik.intro')}</p>}
            {result?.pins && <DagprikScore points={result.pins} className="mt-5 rounded-2xl bg-white/10 p-4" />}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {result ? (
                <div className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
                  <Check className="h-6 w-6 text-accent" />
                  <div><div className="font-bold">{t('daily.completed')}</div><div className="text-sm text-white/65">{t('daily.score', { correct: result.correct, total: result.total, pct: Math.round(result.score * 100), xp: result.xp })}</div></div>
                </div>
              ) : null}
              {result ? (
                <button className="btn-secondary border-white/20 bg-white/10 text-white" onClick={async () => setShared(await shareText(resultText({ title: `${t('nav.daily')} ${today}`, scores: [], correct: result.correct, total: result.total, accuracy: result.score, extra: cur > 1 ? `🔥 ${cur}` : undefined, footer: result.pins ? dagprikLine(result.pins, t('dagprik.title')) : undefined })))}>
                  <Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}
                </button>
              ) : (
                <button className="btn-primary px-6 py-3 text-base" onClick={() => setPlaying(today)}><Play className="h-5 w-5" />{resume ? t('daily.continue', { n: resume.answered, total: resume.total }) : t('daily.start')}</button>
              )}
              <div className="flex items-center gap-2 text-sm text-white/70"><Gift className="h-4 w-4 text-sand" />{t('daily.bonus', { n: 50 + Math.min(10, cur) * 5 })}</div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="card card-pad"><div className="label">{t('daily.streak')}</div><div className="stat-value mt-2 flex items-center gap-2"><Flame className="h-7 w-7 text-warn" />{dailyStreak}</div><p className="mt-1 text-xs text-muted">{t('daily.streakHelp')}</p></div>
          <div className="card card-pad"><div className="label">{t('daily.total')}</div><div className="stat-value mt-2">{Object.keys(daily).length}</div><p className="mt-1 text-xs text-muted">{t('daily.totalHelp')}</p></div>
          <div className="card card-pad"><div className="label">{t('daily.avg')}</div><div className="stat-value mt-2">{Object.keys(daily).length ? `${Math.round((Object.values(daily).reduce((a, d) => a + d.score, 0) / Object.keys(daily).length) * 100)}%` : '—'}</div></div>
          <div className="card card-pad"><div className="label">{t('freeze.title')}</div><div className="stat-value mt-2 flex items-center gap-2"><Snowflake className="h-7 w-7 text-sky-400" />{streak.freezes ?? 0}/{MAX_FREEZES}</div><p className="mt-1 text-xs text-muted">{toFreeze === null ? t('freeze.full') : t('freeze.next', { n: toFreeze })}</p></div>
        </div>
      </div>

      <div className="mt-6"><HotCold day={today} /></div>
      <div className="mt-6"><HopCard /></div>
      <div className="mt-6"><DetectiveCard /></div>

      {result && <div className="card mt-6 p-5 sm:p-6"><FriendsDaily day={today} /></div>}

      <div className="card mt-6 p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="h-display flex items-center gap-2 text-xl"><CalendarDays className="h-5 w-5 text-muted" />{tx.date(`${month}-15`, { month: 'long', year: 'numeric' })}</h2>
          <div className="flex items-center gap-2">
            <span className="mr-2 text-sm text-muted">{t('daily.monthDone', { n: monthDone })}</span>
            <button className="btn-ghost h-9 w-9 p-0" onClick={() => shift(-1)} aria-label={t('common.previous')}><ChevronLeft className="h-5 w-5" /></button>
            <button className="btn-ghost h-9 w-9 p-0" onClick={() => shift(1)} disabled={month >= today.slice(0, 7)} aria-label={t('common.next')}><ChevronRight className="h-5 w-5" /></button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center sm:gap-2">
          {weekdays.map((w) => <div key={w} className="label pb-1">{w}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} />;
            const r = daily[d];
            const isToday = d === today, future = d > today;
            const sel = d === picked;
            return (
              <button type="button" key={d} disabled={future} onClick={() => setPicked(sel ? null : d)} aria-pressed={sel}
                aria-label={`${tx.date(d, { day: 'numeric', month: 'long' })}${r ? ` · ${Math.round(r.score * 100)}%` : ''}`}
                className={`flex aspect-square sm:aspect-auto sm:h-16 flex-col items-center justify-center rounded-xl border text-sm transition ${sel ? 'ring-2 ring-accent' : ''} ${isToday ? 'border-accent' : 'border-line'} ${r ? (r.score >= 0.8 ? 'bg-good/15' : r.score >= 0.5 ? 'bg-warn/15' : 'bg-bad/10') : future ? 'opacity-40' : 'bg-raised/50'} ${future ? 'cursor-default' : 'hover:border-accent/60'}`}>
                <span className={`font-semibold ${isToday ? 'text-accent' : ''}`}>{Number(d.slice(8))}</span>
                {r && <span className="text-[10px] font-bold text-muted">{Math.round(r.score * 100)}%</span>}
                {!r && streak.frozen?.includes(d) && <span className="text-[10px]" title={t('freeze.used')}>❄</span>}
              </button>
            );
          })}
        </div>
        {picked ? <DayDetail day={picked} /> : <p className="mt-4 text-center text-sm text-muted">{t('daily.pickDay')}</p>}
      </div>
    </div>
  );
}

/** One day of the calendar: your own result and how your friends did that day. */
function DayDetail({ day }: { day: string }) {
  const tx = useT();
  const { t } = tx;
  const today = useToday();
  const r = useProgress((s) => s.daily[day]);
  const theme = dailyTheme(day);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, [day]);
  return (
    <div ref={ref} className="mt-5 scroll-mb-24 grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
      <div>
        <div className="label">{tx.date(day, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <div className="h-display mt-1 text-lg">{t(`dailyTheme.${theme.id}` as never)}</div>
        {r?.pins && <DagprikScore points={r.pins} className="mt-3" />}
        <p className="mt-2 text-sm">{r ? t('daily.score', { correct: r.correct, total: r.total, pct: Math.round(r.score * 100), xp: r.xp }) : t('daily.notPlayed')}</p>
      </div>
      <FriendsDaily day={day} title={day === today ? undefined : t('friendsBoard.dayTitle')} />
    </div>
  );
}
