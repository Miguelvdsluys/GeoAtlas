import { checkAchievements } from '@/components/quiz/rewards';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, BookMarked, Crown, Check, Lock, Gamepad2 } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { ACHIEVEMENTS, type AchCategory, type Tier } from '@/lib/achievements';
import { levelFromXp, rankOf, RANKS, xpForLevel } from '@/lib/xp';
import { Badge } from '@/components/Badge';
import { PassportBook } from '@/components/passport/PassportBook';
import { PageHeader, Seg, ProgressBar, toast } from '@/components/ui';
import { openPlayGamesAchievements, playGamesAvailable } from '@/lib/playGames';

type Tab = 'badges' | 'passport' | 'levels';
type Show = 'all' | 'open' | 'done';
const CATS: AchCategory[] = ['quiz', 'streak', 'knowledge', 'levels', 'bosses', 'puzzle', 'detective', 'hotcold', 'party', 'social', 'travel', 'league', 'events', 'trip', 'conquest', 'dagprik', 'mixups', 'cities', 'photos', 'estimate', 'flags', 'regions', 'draw', 'history', 'prep', 'collector'];
const TIERS: Tier[] = ['bronze', 'silver', 'gold', 'platinum', 'mythic'];

export default function Achievements() {
  const atlas = useAtlas();
  useEffect(() => { checkAchievements(atlas); }, [atlas]);
  const tx = useT();
  const { t } = tx;
  const p = useProgress();
  const [tab, setTab] = useState<Tab>('badges');
  const [cat, setCat] = useState<AchCategory | 'all'>('all');
  const [show, setShow] = useState<Show>('all');
  const all = useMemo(() => ACHIEVEMENTS.map((a) => ({ a, progress: a.check(p, atlas), at: p.achievements[a.id] })), [p, atlas]);
  const unlocked = all.filter((x) => x.at).length;
  // closest to done first among the open ones; within a filter the list keeps its order from easy to hard
  const list = all.filter((x) => (cat === 'all' || x.a.cat === cat) && (show === 'all' || (show === 'done' ? !!x.at : !x.at)))
    .sort((x, y) => (show === 'open' ? y.progress - x.progress : 0));
  const perTier = TIERS.map((tier) => ({ tier, have: all.filter((x) => x.a.tier === tier && x.at).length, total: all.filter((x) => x.a.tier === tier).length }));
  return (
    <div>
      <PageHeader eyebrow={t('nav.achievements')} title={t('ach.title')} subtitle={t('ach.subtitle', { n: unlocked, total: ACHIEVEMENTS.length })} />
      {playGamesAvailable() && (
        <button className="btn-secondary mb-4 text-sm" data-testid="ach-play-games"
          onClick={async () => { if (!(await openPlayGamesAchievements())) toast({ title: t('ach.playGames'), text: t('ach.playGamesOff') }); }}>
          <Gamepad2 className="h-4 w-4" />{t('ach.playGames')}
        </button>
      )}
      <div className="mb-6"><Seg<Tab> value={tab} onChange={setTab} options={[
        { value: 'badges', label: <span className="flex items-center gap-1.5"><Award className="h-3.5 w-3.5" />{t('ach.tab.badges')}</span> },
        { value: 'passport', label: <span className="flex items-center gap-1.5"><BookMarked className="h-3.5 w-3.5" />{t('ach.tab.passport')}</span> },
        { value: 'levels', label: <span className="flex items-center gap-1.5"><Crown className="h-3.5 w-3.5" />{t('ach.tab.levels')}</span> },
      ]} /></div>
      {tab === 'badges' && (
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {perTier.map((x) => <span key={x.tier} className={`rounded-full px-2.5 py-1 text-xs font-bold ${tierClass(x.tier)}`}>{t(`tier.${x.tier}` as never)} {x.have}/{x.total}</span>)}
          </div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
            {(['all', ...CATS] as const).map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} className={`chip shrink-0 ${cat === c ? 'chip-on' : ''}`}>{t(`ach.cat.${c}` as never)}</button>
            ))}
          </div>
          <Seg<Show> value={show} onChange={setShow} options={[
            { value: 'all', label: t('ach.show.all') }, { value: 'open', label: t('ach.show.open') }, { value: 'done', label: t('ach.show.done') },
          ]} />
        </div>
      )}
      {tab === 'badges' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {!list.length && <p className="card card-pad text-sm text-muted sm:col-span-2 xl:col-span-3">{t('ach.none')}</p>}
          {list.map(({ a, progress, at }, i) => (
            <motion.div key={a.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(0.3, i * 0.02) }} className={`card flex items-center gap-4 p-4 ${at ? (a.tier === 'mythic' ? 'ring-2 ring-[#a77bf3]/40' : '') : 'bg-raised/40'}`}>
              <Badge achievement={a} unlocked={!!at} progress={progress} size={72} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="min-w-0 font-display text-lg font-semibold">{a.secret && !at ? '???' : t(`ach.${a.id}.name` as never)}</span><span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tierClass(a.tier)}`}>{t(`tier.${a.tier}` as never)}</span></div>
                <p className="text-sm text-muted">{a.secret && !at ? <span className="flex items-center gap-1 italic"><Lock className="h-3 w-3" />{t('ach.secret')}</span> : t(`ach.${a.id}.desc` as never)}</p>
                {at ? <div className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-good"><Check className="h-3.5 w-3.5" />{t('ach.unlockedOn', { date: tx.date(at) })}</div> : <div className="mt-2 flex items-center gap-2"><ProgressBar value={progress} /><span className="shrink-0 text-xs font-bold text-muted">{Math.floor(progress * 100)}%</span></div>}
              </div>
            </motion.div>
          ))}
        </div>
      )}
      {tab === 'passport' && <PassportBook />}
      {tab === 'levels' && <Levels />}
    </div>
  );
}
const tierClass = (tier: string) => ({ bronze: 'bg-[#c98b5a]/20 text-[#a5683d]', silver: 'bg-[#9aa7b3]/25 text-[#5d6b78]', gold: 'bg-[#e9c46a]/25 text-[#a9792a]', platinum: 'bg-[#9fe3cf]/25 text-[#2b8f72]', mythic: 'rarity-mythic' } as Record<string, string>)[tier];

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
