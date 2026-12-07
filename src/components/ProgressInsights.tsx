import { useMemo } from 'react';
import {
  ResponsiveContainer, PieChart, Pie, Cell, RadarChart, Radar, PolarGrid, PolarAngleAxis, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts';
import { Award, CalendarRange, Clock3, Flame, Sparkles, Star, Timer, Zap } from 'lucide-react';
import { useT } from '@/i18n';
import { RadarTick } from './RadarTick';
import type { ProgressData } from '@/state/progress';
import type { computeStats } from '@/lib/stats';
import { addDays, dayKey } from '@/lib/random';
import { MASTERY_COLORS } from '@/lib/mapUtil';
import { weekKey } from '@/lib/social';

const tip = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 12 };
const tick = { fontSize: 11, fill: 'rgb(var(--muted))' };

/** Extra visual statistics for the progress page. */
export function ProgressInsights({ p, stats }: { p: ProgressData; stats: ReturnType<typeof computeStats> }) {
  const tx = useT();
  const { t, num } = tx;
  const today = dayKey();

  const mastery = useMemo(() => [0, 1, 2, 3, 4].map((l) => ({ level: l, name: t(`mastery.${l}` as never), value: stats.per.filter((x) => x.m.level === l).length })).filter((x) => x.value), [stats, t]);
  const radar = stats.skills.map((s) => ({ k: t(`skill.${s.skill}` as never), v: Math.round(s.strength * 100) }));

  const perMode = useMemo(() => {
    const m = new Map<string, { n: number; sum: number }>();
    for (const q of p.quizzes) { const e = m.get(q.mode) ?? { n: 0, sum: 0 }; e.n++; e.sum += q.score; m.set(q.mode, e); }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 8)
      .map(([mode, e]) => ({ mode: mode === 'daily' ? t('nav.daily') : t(`mode.${mode}.name` as never), pct: Math.round((e.sum / e.n) * 100), n: e.n }));
  }, [p.quizzes, t]);

  const weekdays = useMemo(() => {
    const sums = Array(7).fill(0) as number[];
    for (const [d, a] of Object.entries(p.activity)) sums[(new Date(`${d}T12:00:00`).getDay() + 6) % 7] += a.answers;
    // Monday 2024-01-01 is used only to get localized weekday names
    return sums.map((v, i) => ({ d: tx.date(`2024-01-0${i + 1}`, { weekday: 'short' }), v }));
  }, [p.activity, tx]);
  const dayparts = useMemo(() => {
    const parts = [0, 0, 0, 0]; // night, morning, afternoon, evening
    for (const q of p.quizzes) { const h = new Date(q.ts).getHours(); parts[h < 6 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3]++; }
    return ['night', 'morning', 'afternoon', 'evening'].map((k, i) => ({ k: t(`insights.part.${k}` as never), v: parts[i] }));
  }, [p.quizzes, t]);

  const weeks = useMemo(() => {
    const thisWeek = weekKey(today);
    return Array.from({ length: 12 }, (_, i) => {
      const start = addDays(thisWeek, (i - 11) * 7);
      let xp = 0;
      for (let d = 0; d < 7; d++) xp += p.activity[addDays(start, d)]?.xp ?? 0;
      return { start, xp };
    });
  }, [p.activity, today]);

  const records = useMemo(() => {
    const acts = Object.entries(p.activity);
    const bestDay = acts.reduce((b, [d, a]) => (a.xp > b.xp ? { d, xp: a.xp } : b), { d: '', xp: 0 });
    const byWeek = new Map<string, number>();
    for (const [d, a] of acts) { const w = weekKey(d); byWeek.set(w, (byWeek.get(w) ?? 0) + a.xp); }
    const bestWeek = Math.max(0, ...byWeek.values());
    const minutes = acts.reduce((n, [, a]) => n + (a.minutes || 0), 0);
    const daysPlayed = acts.filter(([, a]) => a.answers > 0).length;
    const fastest = stats.skills.filter((s) => s.attempts >= 10).sort((a, b) => a.avgMs - b.avgMs)[0];
    return [
      { icon: <Zap className="h-4 w-4" />, k: t('insights.bestDay'), v: `${num(bestDay.xp)} XP`, sub: bestDay.d ? tx.date(bestDay.d) : '' },
      { icon: <CalendarRange className="h-4 w-4" />, k: t('insights.bestWeek'), v: `${num(bestWeek)} XP` },
      { icon: <Flame className="h-4 w-4" />, k: t('insights.longestStreak'), v: t('dash.streakDays', { n: p.streak.best || 0 }) },
      { icon: <Star className="h-4 w-4" />, k: t('insights.perfect'), v: num(p.counters.perfect || 0) },
      { icon: <Clock3 className="h-4 w-4" />, k: t('insights.timePlayed'), v: minutes >= 60 ? `${tx.num1(minutes / 60)} u` : `${num(Math.round(minutes))} min` },
      { icon: <Award className="h-4 w-4" />, k: t('insights.daysPlayed'), v: num(daysPlayed) },
      ...(fastest ? [{ icon: <Timer className="h-4 w-4" />, k: t('insights.fastest'), v: t(`skill.${fastest.skill}` as never), sub: `${tx.num1(fastest.avgMs / 1000)} s` }] : []),
    ];
  }, [p, stats, t, num, tx]);

  return (
    <section aria-labelledby="insights-title" className="space-y-4">
      <h2 id="insights-title" className="h-display flex items-center gap-2 text-2xl"><Sparkles className="h-5 w-5 text-accent" />{t('insights.title')}</h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {records.map((r) => (
          <div key={r.k} className="card p-3.5">
            <div className="flex items-center gap-1.5 text-accent">{r.icon}<span className="label text-muted">{r.k}</span></div>
            <div className="mt-1 font-display text-lg font-semibold leading-tight">{r.v}</div>
            {r.sub && <div className="text-xs text-muted">{r.sub}</div>}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="h-display mb-1 text-xl">{t('insights.mastery')}</h3>
          <p className="mb-2 text-sm text-muted">{t('insights.masterySub', { n: stats.per.length })}</p>
          <div className="relative h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={mastery} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="88%" paddingAngle={2} stroke="none">
                  {mastery.map((m) => <Cell key={m.level} fill={MASTERY_COLORS[m.level]} />)}
                </Pie>
                <Tooltip contentStyle={tip} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div><div className="font-display text-3xl font-semibold">{stats.masteredCountries}</div><div className="text-xs text-muted">{t('insights.mastered')}</div></div>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-3 text-[11px] text-muted">
            {mastery.map((m) => <span key={m.level} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: MASTERY_COLORS[m.level] }} />{m.name} · {m.value}</span>)}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="h-display mb-1 text-xl">{t('insights.skillShape')}</h3>
          <p className="mb-2 text-sm text-muted">{t('insights.skillShapeSub')}</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radar} outerRadius="66%">
                <PolarGrid stroke="rgb(var(--line))" />
                <PolarAngleAxis dataKey="k" tick={<RadarTick />} />
                <Radar dataKey="v" stroke="rgb(var(--accent))" fill="rgb(var(--accent))" fillOpacity={0.3} />
                <Tooltip contentStyle={tip} formatter={(v) => [`${v}%`, t('insights.strength')]} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="h-display mb-3 text-xl">{t('insights.perMode')}</h3>
          {perMode.length ? (
            <div style={{ height: Math.max(120, perMode.length * 34) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perMode} layout="vertical" margin={{ left: 0, right: 28 }}>
                  <XAxis type="number" domain={[0, 100]} hide />
                  <YAxis type="category" dataKey="mode" width={120} tickLine={false} axisLine={false} tick={tick} />
                  <Tooltip contentStyle={tip} cursor={{ fill: 'rgb(var(--line) / 0.4)' }} formatter={(v, _n, item) => [`${v}% · ${t('insights.quizCount', { n: (item.payload as { n: number }).n })}`, t('insights.avgScore')]} />
                  <Bar dataKey="pct" radius={[0, 6, 6, 0]} label={{ position: 'right', fontSize: 11, fill: 'rgb(var(--muted))', formatter: (v: unknown) => `${v}%` }}>
                    {perMode.map((m) => <Cell key={m.mode} fill={m.pct >= 80 ? 'rgb(var(--accent))' : m.pct >= 55 ? 'rgb(var(--sand))' : 'rgb(var(--bad))'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="text-sm text-muted">{t('progress.notYet')}</p>}
        </div>

        <div className="card p-5">
          <h3 className="h-display mb-3 text-xl">{t('insights.when')}</h3>
          <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
            <div>
              <div className="label mb-1">{t('insights.weekday')}</div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdays} margin={{ left: -24, right: 4 }}>
                    <XAxis dataKey="d" tickLine={false} axisLine={false} tick={tick} />
                    <YAxis tickLine={false} axisLine={false} tick={tick} allowDecimals={false} />
                    <Tooltip contentStyle={tip} cursor={{ fill: 'rgb(var(--line) / 0.4)' }} formatter={(v) => [v, t('friends.answers')]} />
                    <Bar dataKey="v" fill="rgb(var(--ocean) / 0.7)" radius={[5, 5, 2, 2]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <div className="label mb-1">{t('insights.daypart')}</div>
              <ul className="space-y-2">
                {dayparts.map((d) => {
                  const max = Math.max(1, ...dayparts.map((x) => x.v));
                  return (
                    <li key={d.k} className="text-sm">
                      <div className="flex justify-between"><span>{d.k}</span><span className="text-muted">{d.v}</span></div>
                      <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-line/50"><div className="h-full rounded-full bg-sand" style={{ width: `${(d.v / max) * 100}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h3 className="h-display mb-3 text-xl">{t('insights.weeks')}</h3>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeks} margin={{ left: -16, right: 4 }}>
              <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="start" tickFormatter={(d: string) => tx.date(d, { day: 'numeric', month: 'short' })} interval={1} tickLine={false} axisLine={false} tick={tick} />
              <YAxis tickLine={false} axisLine={false} tick={tick} />
              <Tooltip contentStyle={tip} cursor={{ fill: 'rgb(var(--line) / 0.4)' }} labelFormatter={(d) => t('insights.weekOf', { date: tx.date(String(d)) })} formatter={(v) => [`${v} XP`, '']} />
              <Bar dataKey="xp" radius={[6, 6, 2, 2]}>
                {weeks.map((w, i) => <Cell key={w.start} fill={i === weeks.length - 1 ? 'rgb(var(--accent))' : 'rgb(var(--accent) / 0.45)'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
