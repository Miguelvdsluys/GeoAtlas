import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Cell } from 'recharts';
import { Brain, Landmark, Flag as FlagIcon, Mountain, Clock, Target, Play, TrendingUp, TrendingDown, Search, AlertCircle } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { AtlasData } from '@/data/types';
import { useT, type T } from '@/i18n';
import { useProgress } from '@/state/progress';
import { computeStats, lastDays } from '@/lib/stats';
import { strength, itemKey, COUNTRY_SKILLS } from '@/lib/srs';
import { addDays, dayKey } from '@/lib/random';
import { MASTERY_COLORS } from '@/lib/mapUtil';
import { PageHeader, ProgressBar, StatCard, EmptyState } from '@/components/ui';
import { WorldMap } from '@/components/map/WorldMap';
import { Flag } from '@/components/map/Silhouette';
import { quizUrl } from '@/lib/quiz/url';
import { ProgressInsights } from '@/components/ProgressInsights';

const tip = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 12 };
const SKILL_MODE: Record<string, string> = { loc: 'find-country', cap: 'capitals', flag: 'flags', shape: 'silhouettes', nb: 'neighbors', fact: 'higher-lower', phys: 'physical', pin: 'pinpoint' };

export function itemLabel(key: string, atlas: AtlasData, tx: T): string {
  const [skill, ...rest] = key.split(':');
  const id = rest.join(':');
  const c = atlas.byId.get(id);
  if (c) return tx.t(`itemLabel.${skill}` as never, { country: tx.name(c) });
  if (skill === 'pin' && id.startsWith('city:')) return id.split(':').slice(2).join(':');
  if (id.startsWith('lm:')) return id.slice(3);
  const f = atlas.featureById.get(id);
  return f ? tx.fname(f) : id;
}

export default function ProgressPage() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const navigate = useNavigate();
  const p = useProgress();
  const stats = useMemo(() => computeStats(p, atlas), [p, atlas]);
  const [filter, setFilter] = useState('');
  const today = dayKey();

  const days60 = useMemo(() => {
    let cum = p.xp - lastDays(p, 60).reduce((a, d) => a + d.xp, 0);
    return lastDays(p, 60).map((d) => { cum += d.xp; return { ...d, cum, acc: d.answers ? Math.round((d.correct / d.answers) * 100) : null }; });
  }, [p]);
  const months = useMemo(() => {
    const out: { m: string; xp: number; quizzes: number }[] = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const entries = Object.entries(p.activity).filter(([k]) => k.startsWith(key));
      out.push({ m: key, xp: entries.reduce((a, [, v]) => a + v.xp, 0), quizzes: entries.reduce((a, [, v]) => a + v.quizzes, 0) });
    }
    return out;
  }, [p.activity]);
  const weeks = 26;
  const start = addDays(today, -((new Date().getDay() + 6) % 7) - (weeks - 1) * 7);
  const heat = Array.from({ length: weeks * 7 }, (_, i) => { const d = addDays(start, i); return { d, v: p.activity[d]?.answers ?? 0 }; });
  const heatMax = Math.max(1, ...heat.map((h) => h.v));

  const mistakes = Object.entries(p.items).filter(([, s]) => s.w > 0).sort((a, b) => b[1].w - a[1].w || strength(a[1]) - strength(b[1])).slice(0, 10);
  const practised = stats.per.filter((x) => x.m.attempts > 0);
  const strongest = practised.slice().sort((a, b) => b.m.value - a.m.value).slice(0, 5);
  const weakest = practised.slice().sort((a, b) => a.m.value - b.m.value).slice(0, 5);
  const rows = stats.per.filter((x) => !filter || name(x.c).toLowerCase().includes(filter.toLowerCase())).sort((a, b) => b.m.attempts - a.m.attempts || name(a.c).localeCompare(name(b.c)));
  const skillsData = stats.skills.map((s) => ({ ...s, label: t(`skill.${s.skill}` as never), pct: Math.round(s.strength * 100) }));

  if (!stats.answers) {
    return (
      <div>
        <PageHeader eyebrow={t('nav.progress')} title={t('progress.title')} subtitle={t('progress.subtitle')} />
        <EmptyState icon={<TrendingUp className="h-5 w-5" />} title={t('progress.empty')} text={t('progress.emptyText')} action={<Link className="btn-primary" to="/quizzes">{t('nav.quizzes')}</Link>} />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.progress')} title={t('progress.title')} subtitle={t('progress.subtitle')} />
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard icon={<Brain className="h-5 w-5" />} label={t('progress.total')} value={`${Math.round(stats.knowledge * 100)}%`} sub={t('progress.practised', { n: stats.practised, total: atlas.playable.length })} />
        <StatCard icon={<Landmark className="h-5 w-5" />} label={t('progress.capitals')} value={`${stats.masteredCapitals}`} sub={`/ ${atlas.playable.length}`} />
        <StatCard icon={<FlagIcon className="h-5 w-5" />} label={t('progress.flags')} value={`${stats.masteredFlags}`} sub={`/ ${atlas.playable.length}`} />
        <StatCard icon={<Mountain className="h-5 w-5" />} label={t('progress.physical')} value={`${Math.round(stats.physKnowledge * 100)}%`} sub={t('progress.physicalSub')} />
        <StatCard icon={<Clock className="h-5 w-5" />} label={t('progress.speed')} value={`${tx.num1(stats.avgMs / 1000)} s`} sub={t('progress.speedSub')} />
      </section>

      <ProgressInsights p={p} stats={stats} />

      <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="card overflow-hidden">
          <div className="p-5 pb-2"><h2 className="h-display text-xl">{t('progress.heatmap')}</h2></div>
          <div className="h-[320px]"><WorldMap layer="knowledge" showLabels={false} onCountryClick={(id) => navigate(`/atlas?c=${id}&layer=knowledge`)} /></div>
          <div className="flex flex-wrap gap-3 border-t border-line px-5 py-3 text-[11px] text-muted">{[0, 1, 2, 3, 4].map((l) => <span key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: MASTERY_COLORS[l] }} />{t(`mastery.${l}` as never)}</span>)}</div>
        </div>
        <div className="card p-5">
          <h2 className="h-display mb-4 text-xl">{t('dash.continents')}</h2>
          <ul className="space-y-3.5">{stats.continents.map((c) => <li key={c.id}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{tx.continent(c.id)}</span><span className="text-muted">{c.mastered}/{c.total} · {Math.round(c.value * 100)}%</span></div><ProgressBar value={c.value} /></li>)}</ul>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="h-display mb-1 text-xl">{t('progress.skills')}</h2>
          <p className="mb-3 text-sm text-muted">{t('progress.skillsSub')}</p>
          <ul className="space-y-2.5">
            {skillsData.map((s) => (
              <li key={s.skill} className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-sm font-semibold">{s.label}</span>
                <ProgressBar value={s.strength} color={s.strength >= 0.6 ? 'bg-good' : s.strength >= 0.42 ? 'bg-warn' : s.attempts ? 'bg-bad' : 'bg-line'} />
                <span className="w-24 shrink-0 text-right text-xs text-muted">{s.attempts ? `${s.pct}% · ${tx.pct(s.accuracy)}` : t('progress.notYet')}</span>
                <Link to={quizUrl({ mode: SKILL_MODE[s.skill] as never, region: 'weak', difficulty: 'adaptive', count: 10 })} className="btn-ghost h-8 w-8 shrink-0 p-0" aria-label={t('progress.practiceSkill')}><Play className="h-4 w-4" /></Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-faint">{t('progress.skillsLegend')}</p>
        </div>
        <div className="card p-5">
          <h2 className="h-display mb-3 text-xl">{t('progress.development')}</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={days60} margin={{ left: -10, right: 8 }}>
                <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tickFormatter={(d: string) => tx.date(d, { day: 'numeric', month: 'short' })} interval={14} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'rgb(var(--muted))' }} />
                <YAxis yAxisId="xp" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'rgb(var(--muted))' }} />
                <YAxis yAxisId="acc" orientation="right" domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'rgb(var(--muted))' }} unit="%" />
                <Tooltip contentStyle={tip} labelFormatter={(d) => tx.date(String(d))} />
                <Line yAxisId="xp" type="monotone" dataKey="cum" name={t('progress.cumXp')} stroke="rgb(var(--accent))" strokeWidth={2.5} dot={false} />
                <Line yAxisId="acc" type="monotone" dataKey="acc" name={t('progress.dayAcc')} stroke="rgb(var(--sand))" strokeWidth={2} dot={{ r: 2 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="card p-5">
          <h2 className="h-display mb-3 text-xl">{t('progress.activity')}</h2>
          <div className="overflow-x-auto">
            <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]">
              {heat.map((h) => <div key={h.d} title={`${tx.date(h.d)} · ${h.v}`} className="h-3.5 w-3.5 rounded-[3px]" style={{ background: h.v ? `rgb(var(--accent) / ${0.2 + 0.8 * (h.v / heatMax)})` : 'rgb(var(--line) / 0.6)', outline: h.d === today ? '1.5px solid rgb(var(--ink))' : undefined }} />)}
            </div>
          </div>
          <div className="mt-5 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months}>
                <XAxis dataKey="m" tickFormatter={(m: string) => tx.date(`${m}-15`, { month: 'short' })} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'rgb(var(--muted))' }} />
                <Tooltip contentStyle={tip} labelFormatter={(m) => tx.date(`${m}-15`, { month: 'long', year: 'numeric' })} formatter={(v, n) => [v, n === 'xp' ? 'XP' : t('dash.quizzes')]} />
                <Bar dataKey="xp" radius={[6, 6, 2, 2]}>{months.map((m) => <Cell key={m.m} fill="rgb(var(--ocean) / 0.6)" />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="h-display mb-3 flex items-center gap-2 text-xl"><AlertCircle className="h-5 w-5 text-bad" />{t('progress.mistakes')}</h2>
          {mistakes.length === 0 ? <p className="text-sm text-muted">{t('progress.noMistakes')}</p> : (
            <ul className="divide-y divide-line">
              {mistakes.map(([k, s]) => <li key={k} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="truncate">{itemLabel(k, atlas, tx)}</span><span className="shrink-0 text-xs text-muted">{t('progress.wrongTimes', { n: s.w, total: s.n })}</span></li>)}
            </ul>
          )}
          {p.mistakes.length > 0 && <Link to={quizUrl({ mode: 'master', gameMode: 'mistakes', region: 'world', count: 10 })} className="btn-primary mt-4 w-full"><Target className="h-4 w-4" />{t('progress.practiceMistakes')}</Link>}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        {[{ title: t('progress.strongest'), icon: <TrendingUp className="h-5 w-5 text-good" />, list: strongest }, { title: t('progress.weakest'), icon: <TrendingDown className="h-5 w-5 text-bad" />, list: weakest }].map((b) => (
          <div key={b.title} className="card p-5">
            <h2 className="h-display mb-3 flex items-center gap-2 text-xl">{b.icon}{b.title}</h2>
            <ul className="space-y-2">{b.list.map((x) => <li key={x.c.id}><Link to={`/atlas?c=${x.c.id}`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-raised"><Flag code={x.c.cca2} className="h-4 w-6" /><span className="flex-1 text-sm font-semibold">{name(x.c)}</span><span className="text-xs font-bold" style={{ color: MASTERY_COLORS[x.m.level] }}>{Math.round(x.m.value * 100)}%</span></Link></li>)}</ul>
            {b.list === weakest && weakest.length > 0 && <Link to={quizUrl({ mode: 'master', focusIds: weakest.map((x) => x.c.id), region: 'world', count: 10 })} className="btn-secondary mt-3 w-full"><Play className="h-4 w-4" />{t('progress.practiceThese')}</Link>}
          </div>
        ))}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="h-display text-xl">{t('progress.perCountry')}</h2>
          <div className="relative w-64"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" /><input className="input py-2 pl-9" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('common.search')} aria-label={t('common.search')} /></div>
        </div>
        <div className="thin-scroll max-h-[420px] overflow-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 bg-surface"><tr className="border-y border-line text-left">{[t('progress.country'), ...COUNTRY_SKILLS.map((s) => t(`skillShort.${s}` as never)), t('progress.overall')].map((h) => <th key={h} className="px-4 py-2"><span className="label">{h}</span></th>)}</tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.c.id} className="border-b border-line/60 hover:bg-raised/50">
                  <td className="px-4 py-2"><Link to={`/atlas?c=${x.c.id}`} className="flex items-center gap-2 font-semibold hover:text-accent"><Flag code={x.c.cca2} className="h-3.5 w-5" />{name(x.c)}</Link></td>
                  {COUNTRY_SKILLS.map((s) => { const st = p.items[itemKey(s, x.c.id)]; return <td key={s} className="px-4 py-2 text-muted">{st?.n ? `${Math.round(strength(st) * 100)}%` : '·'}</td>; })}
                  <td className="px-4 py-2"><span className="inline-flex items-center gap-1.5 font-bold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: MASTERY_COLORS[x.m.level] }} />{x.m.attempts ? `${Math.round(x.m.value * 100)}%` : '—'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="p-5"><h2 className="h-display text-xl">{t('progress.history')}</h2></div>
        <div className="thin-scroll max-h-[420px] overflow-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="sticky top-0 bg-surface"><tr className="border-y border-line text-left">{[t('progress.date'), t('progress.quiz'), t('setup.region'), t('setup.difficulty'), t('quiz.correctCount'), t('quiz.accuracy'), 'XP'].map((h) => <th key={h} className="px-4 py-2"><span className="label">{h}</span></th>)}</tr></thead>
            <tbody>
              {p.quizzes.slice(0, 80).map((q) => (
                <tr key={q.id} className="border-b border-line/60">
                  <td className="px-4 py-2 text-muted">{tx.date(q.ts, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="px-4 py-2 font-semibold">{q.mode === 'daily' ? t('nav.daily') : t(`mode.${q.mode}.name` as never)} <span className="text-xs font-normal text-muted">· {t(`game.${q.gameMode}` as never)}</span></td>
                  <td className="px-4 py-2">{t(`region.${q.region}` as never)}</td>
                  <td className="px-4 py-2">{t(`diff.${q.difficulty}` as never)}</td>
                  <td className="px-4 py-2">{q.correct}/{q.questions}</td>
                  <td className="px-4 py-2 font-bold">{Math.round(q.score * 100)}%</td>
                  <td className="px-4 py-2 text-accent">+{q.xp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
