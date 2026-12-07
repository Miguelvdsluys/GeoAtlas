import { useMemo } from 'react';
import {
  PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Legend, Tooltip,
  BarChart, Bar, XAxis, YAxis, LineChart, Line, CartesianGrid,
} from 'recharts';
import { Crown, Swords } from 'lucide-react';
import { useT } from '@/i18n';
import { RadarTick } from './RadarTick';
import { levelFromXp } from '@/lib/xp';
import { addDays } from '@/lib/random';
import { CONTINENTS } from '@/lib/stats';
import { DETAIL_SKILLS, rankingValue, type SocialDetail, type SocialStats } from '@/lib/social';

const ME = 'rgb(var(--accent))';
const THEM = 'rgb(var(--sand))';
const tip = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 12 };

export interface Side { name: string; stats: SocialStats; detail?: SocialDetail }

const liveStreakOf = (s: SocialStats, today: string) => (s.lastDay === today || s.lastDay === addDays(today, -1) ? s.streak : 0);
const accuracy = (s: SocialStats) => (s.answers ? Math.round((s.correct / s.answers) * 100) : 0);

/** Side-by-side comparison between you and a friend: head-to-head bars, skills radar, continents and recent XP. */
export function FriendCompare({ me, friend, today }: { me: Side; friend: Side; today: string }) {
  const { t, num, num1, continent, date } = useT();

  const rows = useMemo(() => {
    const r: { label: string; a: number; b: number; fmt?: (v: number) => string; lowerWins?: boolean }[] = [
      { label: t('friends.level'), a: levelFromXp(me.stats.xp).level, b: levelFromXp(friend.stats.xp).level },
      { label: t('friends.totalXp'), a: me.stats.xp, b: friend.stats.xp, fmt: num },
      { label: t('friends.weekXp'), a: rankingValue(me.stats, 'weekXp', today), b: rankingValue(friend.stats, 'weekXp', today), fmt: num },
      { label: t('friends.streak'), a: liveStreakOf(me.stats, today), b: liveStreakOf(friend.stats, today) },
      { label: t('friends.quizzes'), a: me.stats.quizzes, b: friend.stats.quizzes, fmt: num },
      { label: t('friends.accuracy'), a: accuracy(me.stats), b: accuracy(friend.stats), fmt: (v) => `${v}%` },
      { label: t('friends.badges'), a: me.stats.badges, b: friend.stats.badges },
    ];
    const a = me.detail, b = friend.detail;
    if (a && b) {
      r.push(
        { label: t('cmp.knowledge'), a: a.knowledge, b: b.knowledge, fmt: (v) => `${v}%` },
        { label: t('cmp.countries'), a: a.mCountries, b: b.mCountries },
        { label: t('cmp.capitals'), a: a.mCapitals, b: b.mCapitals },
        { label: t('cmp.flags'), a: a.mFlags, b: b.mFlags },
        { label: t('cmp.shapes'), a: a.mShapes, b: b.mShapes },
        { label: t('cmp.bestStreak'), a: a.bestStreak, b: b.bestStreak },
        { label: t('cmp.perfect'), a: a.perfect, b: b.perfect },
        { label: t('cmp.dailyCount'), a: a.dailyCount, b: b.dailyCount },
        { label: t('cmp.dailyAvg'), a: Math.max(0, a.dailyAvg), b: Math.max(0, b.dailyAvg), fmt: (v) => `${v}%` },
      );
      if (a.avgMs && b.avgMs) r.push({ label: t('cmp.speed'), a: a.avgMs, b: b.avgMs, fmt: (v) => `${num1(v / 1000)} s`, lowerWins: true });
    }
    return r;
  }, [me, friend, today, t, num, num1]);

  const wins = rows.reduce((n, r) => n + (r.a === r.b ? 0 : (r.lowerWins ? r.a < r.b : r.a > r.b) ? 1 : 0), 0);
  const losses = rows.reduce((n, r) => n + (r.a === r.b ? 0 : (r.lowerWins ? r.a > r.b : r.a < r.b) ? 1 : 0), 0);

  const both = me.detail && friend.detail ? { a: me.detail, b: friend.detail } : null;
  const skills = both ? DETAIL_SKILLS.map((s, i) => ({ k: t(`skill.${s}` as never), a: both.a.skills[i] ?? 0, b: both.b.skills[i] ?? 0 })) : [];
  const conts = both ? CONTINENTS.map((c, i) => ({ k: continent(c), a: both.a.continents[i] ?? 0, b: both.b.continents[i] ?? 0 })) : [];
  const days = useMemo(() => {
    if (!both) return [];
    // Each side's list ends on its own dayEnd; line them up by date over the last 14 days up to today.
    const at = (d: SocialDetail, day: string) => {
      const back = Math.round((new Date(`${d.dayEnd}T12:00:00`).getTime() - new Date(`${day}T12:00:00`).getTime()) / 86400000);
      const i = d.days.length - 1 - back;
      return i >= 0 && i < d.days.length ? d.days[i] : 0;
    };
    return Array.from({ length: 14 }, (_, i) => { const day = addDays(today, i - 13); return { day, a: at(both.a, day), b: at(both.b, day) }; });
  }, [both, today]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-raised p-4">
        <div className="min-w-0 text-center">
          <div className="truncate text-sm font-semibold" style={{ color: ME }}>{me.name}</div>
          <div className="font-display text-3xl font-semibold">{wins}</div>
        </div>
        <div className="flex flex-col items-center text-xs text-muted">
          <Swords className="h-5 w-5" />
          <span className="mt-1 text-center">{wins > losses ? t('cmp.youLead') : wins < losses ? t('cmp.theyLead', { name: friend.name }) : t('cmp.tie')}</span>
        </div>
        <div className="min-w-0 text-center">
          <div className="truncate text-sm font-semibold" style={{ color: THEM }}>{friend.name}</div>
          <div className="font-display text-3xl font-semibold">{losses}</div>
        </div>
      </div>

      <ul className="space-y-2.5" aria-label={t('cmp.headToHead')}>
        {rows.map((r) => {
          const max = Math.max(r.a, r.b, 1);
          const aWins = r.a !== r.b && (r.lowerWins ? r.a < r.b : r.a > r.b);
          const bWins = r.a !== r.b && !aWins;
          // For "lower wins" metrics the bar shows how good it is: the faster one gets the longer bar.
          const wa = r.lowerWins ? (r.a ? Math.min(r.a, r.b || r.a) / r.a : 0) : r.a / max;
          const wb = r.lowerWins ? (r.b ? Math.min(r.a || r.b, r.b) / r.b : 0) : r.b / max;
          const f = r.fmt ?? ((v: number) => String(v));
          return (
            <li key={r.label}>
              <div className="mb-1 text-center text-xs font-semibold text-muted">{r.label}</div>
              <div className="grid grid-cols-[3.75rem_1fr_1fr_3.75rem] items-center gap-1.5">
                <span className={`flex items-center justify-end gap-1 text-right text-sm tabular-nums ${aWins ? 'font-bold' : 'text-muted'}`}>{aWins && <Crown className="h-3 w-3 shrink-0 text-warn" />}{f(r.a)}</span>
                <div className="flex h-3 justify-end overflow-hidden rounded-l-full bg-line/50"><div className="h-full rounded-l-full transition-all" style={{ width: `${wa * 100}%`, background: ME }} /></div>
                <div className="flex h-3 overflow-hidden rounded-r-full bg-line/50"><div className="h-full rounded-r-full transition-all" style={{ width: `${wb * 100}%`, background: THEM }} /></div>
                <span className={`flex items-center gap-1 text-sm tabular-nums ${bWins ? 'font-bold' : 'text-muted'}`}>{f(r.b)}{bWins && <Crown className="h-3 w-3 shrink-0 text-warn" />}</span>
              </div>
            </li>
          );
        })}
      </ul>

      {both ? (
        <>
          <section>
            <h3 className="label mb-1">{t('cmp.skills')}</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={skills} outerRadius="66%">
                  <PolarGrid stroke="rgb(var(--line))" />
                  <PolarAngleAxis dataKey="k" tick={<RadarTick />} />
                  <Radar name={me.name} dataKey="a" stroke={ME} fill={ME} fillOpacity={0.25} />
                  <Radar name={friend.name} dataKey="b" stroke={THEM} fill={THEM} fillOpacity={0.25} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Tooltip contentStyle={tip} formatter={(v) => `${v}%`} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section>
            <h3 className="label mb-1">{t('cmp.continents')}</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={conts} layout="vertical" margin={{ left: 0, right: 8 }} barGap={2}>
                  <XAxis type="number" domain={[0, 100]} hide />
                  <YAxis type="category" dataKey="k" width={92} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'rgb(var(--muted))' }} />
                  <Tooltip contentStyle={tip} formatter={(v) => `${v}%`} cursor={{ fill: 'rgb(var(--line) / 0.4)' }} />
                  <Bar dataKey="a" name={me.name} fill={ME} radius={[0, 4, 4, 0]} barSize={8} />
                  <Bar dataKey="b" name={friend.name} fill={THEM} radius={[0, 4, 4, 0]} barSize={8} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section>
            <h3 className="label mb-1">{t('cmp.lastDays')}</h3>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={days} margin={{ left: -18, right: 8 }}>
                  <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={(d: string) => date(d, { day: 'numeric', month: 'numeric' })} interval={3} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: 'rgb(var(--muted))' }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: 'rgb(var(--muted))' }} />
                  <Tooltip contentStyle={tip} labelFormatter={(d) => date(String(d))} formatter={(v) => `${v} XP`} />
                  <Line type="monotone" dataKey="a" name={me.name} stroke={ME} strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="b" name={friend.name} stroke={THEM} strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      ) : (
        <p className="rounded-xl bg-raised p-3 text-xs text-muted">{t('cmp.moreSoon', { name: friend.name })}</p>
      )}
    </div>
  );
}
