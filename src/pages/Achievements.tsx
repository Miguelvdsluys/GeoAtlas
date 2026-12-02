import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, BookMarked, Crown, Check, Lock } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { ACHIEVEMENTS } from '@/lib/achievements';
import { countryMastery } from '@/lib/srs';
import { levelFromXp, rankOf, RANKS, xpForLevel } from '@/lib/xp';
import { CONTINENTS } from '@/lib/stats';
import { Badge } from '@/components/Badge';
import { PageHeader, Seg, ProgressBar } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import type { Continent } from '@/data/types';
import { hashString } from '@/lib/random';

type Tab = 'badges' | 'passport' | 'levels';

export default function Achievements() {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const p = useProgress();
  const [tab, setTab] = useState<Tab>('badges');
  const list = useMemo(() => ACHIEVEMENTS.map((a) => ({ a, progress: a.check(p, atlas), at: p.achievements[a.id] })), [p, atlas]);
  const unlocked = list.filter((x) => x.at).length;
  return (
    <div>
      <PageHeader eyebrow={t('nav.achievements')} title={t('ach.title')} subtitle={t('ach.subtitle', { n: unlocked, total: ACHIEVEMENTS.length })} />
      <div className="mb-6"><Seg<Tab> value={tab} onChange={setTab} options={[
        { value: 'badges', label: <span className="flex items-center gap-1.5"><Award className="h-3.5 w-3.5" />{t('ach.tab.badges')}</span> },
        { value: 'passport', label: <span className="flex items-center gap-1.5"><BookMarked className="h-3.5 w-3.5" />{t('ach.tab.passport')}</span> },
        { value: 'levels', label: <span className="flex items-center gap-1.5"><Crown className="h-3.5 w-3.5" />{t('ach.tab.levels')}</span> },
      ]} /></div>
      {tab === 'badges' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map(({ a, progress, at }, i) => (
            <motion.div key={a.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(0.3, i * 0.02) }} className={`card flex items-center gap-4 p-4 ${at ? '' : 'bg-raised/40'}`}>
              <Badge achievement={a} unlocked={!!at} progress={progress} size={72} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="min-w-0 font-display text-lg font-semibold">{t(`ach.${a.id}.name` as never)}</span><span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tierClass(a.tier)}`}>{t(`tier.${a.tier}` as never)}</span></div>
                <p className="text-sm text-muted">{t(`ach.${a.id}.desc` as never)}</p>
                {at ? <div className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-good"><Check className="h-3.5 w-3.5" />{t('ach.unlockedOn', { date: tx.date(at) })}</div> : <div className="mt-2 flex items-center gap-2"><ProgressBar value={progress} /><span className="shrink-0 text-xs font-bold text-muted">{Math.floor(progress * 100)}%</span></div>}
              </div>
            </motion.div>
          ))}
        </div>
      )}
      {tab === 'passport' && <Passport />}
      {tab === 'levels' && <Levels />}
    </div>
  );
}
const tierClass = (tier: string) => ({ bronze: 'bg-[#c98b5a]/20 text-[#a5683d]', silver: 'bg-[#9aa7b3]/25 text-[#5d6b78]', gold: 'bg-[#e9c46a]/25 text-[#a9792a]', platinum: 'bg-[#9fe3cf]/25 text-[#2b8f72]' } as Record<string, string>)[tier];

function Passport() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const items = useProgress((s) => s.items);
  const [cont, setCont] = useState<Continent>('europe');
  const cs = atlas.playable.filter((c) => c.continent === cont).sort((a, b) => name(a).localeCompare(name(b)));
  const stamped = atlas.playable.filter((c) => countryMastery(items, c.id).level >= 3).length;
  return (
    <div>
      <div className="card mb-5 flex flex-col gap-4 overflow-hidden bg-navy p-6 text-white sm:flex-row sm:items-center">
        <div className="grid h-20 w-16 shrink-0 place-items-center rounded-lg border-2 border-sand/60 bg-[#13324a] text-sand"><BookMarked className="h-8 w-8" /></div>
        <div className="flex-1"><div className="label text-white/50">{t('passport.title')}</div><div className="h-display text-2xl">{t('passport.count', { n: stamped, total: atlas.playable.length })}</div><p className="text-sm text-white/60">{t('passport.text')}</p></div>
      </div>
      <div className="mb-4"><Seg<Continent> value={cont} onChange={setCont} options={CONTINENTS.map((c) => ({ value: c, label: tx.continent(c) }))} /></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {cs.map((c) => {
          const m = countryMastery(items, c.id);
          const on = m.level >= 3;
          const rot = (hashString(c.id) % 24) - 12;
          return (
            <div key={c.id} className={`relative flex aspect-[4/5] flex-col items-center justify-center rounded-2xl border p-3 text-center ${on ? 'border-line bg-[#fbf6ea] dark:bg-raised' : 'border-dashed border-line bg-raised/40'}`} style={{ backgroundImage: on ? 'repeating-linear-gradient(0deg, transparent, transparent 11px, rgba(22,78,112,.05) 12px)' : undefined }}>
              {on ? (
                <motion.div initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} style={{ rotate: rot }} className={`grid h-24 w-24 place-items-center rounded-full border-[3px] border-double p-2 ${m.level === 4 ? 'border-[#2f8f5b] text-[#2f8f5b]' : 'border-[#2b6f99] text-[#2b6f99]'}`}>
                  <div className="flex flex-col items-center">
                    <Flag code={c.cca2} className="mb-1 h-5 w-7 opacity-90" />
                    <span className="max-w-[80px] truncate text-[10px] font-extrabold uppercase tracking-wider">{name(c)}</span>
                    <span className="text-[8px] font-bold opacity-70">{c.cca2} · {m.level === 4 ? '★★' : '★'}</span>
                  </div>
                </motion.div>
              ) : (
                <><Lock className="mb-2 h-5 w-5 text-faint" /><span className="text-xs font-semibold text-muted">{name(c)}</span><span className="mt-1 text-[10px] text-faint">{m.attempts ? `${Math.round(m.value * 100)}%` : t('passport.unvisited')}</span></>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Levels() {
  const { t, num } = useT();
  const xp = useProgress((s) => s.xp);
  const { level, progress } = levelFromXp(xp);
  const rank = rankOf(level);
  return (
    <div className="space-y-3">
      <div className="card card-pad mb-4">
        <div className="flex items-center justify-between"><div><div className="label">{t('common.level')} {level}</div><div className="h-display text-2xl">{t(`rank.${rank.id}` as never)}</div></div><div className="font-display text-2xl font-semibold text-accent">{num(xp)} XP</div></div>
        <ProgressBar value={progress} className="mt-4" />
        <p className="mt-2 text-xs text-muted">{t('levels.explain')}</p>
      </div>
      {RANKS.map((r, i) => {
        const reached = rank.index >= i;
        const next = RANKS[i + 1];
        return (
          <div key={r.id} className={`card flex items-center gap-4 p-4 ${rank.index === i ? 'border-accent ring-2 ring-accent/20' : ''} ${reached ? '' : 'opacity-60'}`}>
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl font-display text-lg font-semibold ${reached ? 'bg-navy text-sand' : 'bg-raised text-faint'}`}>{i + 1}</span>
            <div className="flex-1">
              <div className="font-display text-lg font-semibold">{t(`rank.${r.id}` as never)}</div>
              <div className="text-sm text-muted">{t(`rank.${r.id}.desc` as never)}</div>
            </div>
            <div className="text-right text-xs text-muted">{t('levels.range', { a: r.min, b: next ? next.min - 1 : '∞' })}<br />{num(xpForLevel(r.min))} XP</div>
          </div>
        );
      })}
    </div>
  );
}
