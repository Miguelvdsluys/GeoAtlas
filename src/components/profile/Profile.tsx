import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, BookMarked, CalendarCheck, Check, Flame, Image as ImageIcon, Lock, Palette, Sparkles, Star, Trophy, Type, UserRound } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT, type TKey } from '@/i18n';
import { useProgress, progressSnapshot } from '@/state/progress';
import type { Look } from '@/lib/cosmetics';
import { ACHIEVEMENTS } from '@/lib/achievements';
import { levelFromXp, rankOf } from '@/lib/xp';
import {
  COSMETICS, MAX_BADGES, collection, flagAvatars, lookCtx, reqProgress, resolveLook,
  type Cosmetic, type Kind, type LookCtx, type Req,
} from '@/lib/cosmetics';
import { Badge } from '@/components/Badge';
import { ProgressBar, Seg } from '@/components/ui';
import { Avatar, AvatarFace, Banner, RARITY_CLASS } from './Look';

/** Text for a requirement, e.g. "Reach level 10". */
function useReqText() {
  const { t } = useT();
  return (req: Req) => req.k === 'free' ? t('look.req.free')
    : req.k === 'ach' ? t('look.req.ach', { name: t(`ach.${req.id}.name` as TKey) })
    : t(`look.req.${req.k}` as TKey, { n: req.n });
}

/** Banner with avatar, name, title, level and showcased badges: the top of the account page. */
export function ProfileHero({ name }: { name: string }) {
  const atlas = useAtlas();
  const { t, num } = useT();
  const p = useProgress();
  const look = resolveLook(p.look);
  const ctx = useMemo(() => lookCtx(progressSnapshot(), atlas), [p, atlas]); // eslint-disable-line react-hooks/exhaustive-deps
  const { level, progress, into, span } = levelFromXp(p.xp);
  const rank = rankOf(level);
  const col = collection(ctx);
  const badges = look.badges.map((id) => ACHIEVEMENTS.find((a) => a.id === id)).filter((a) => a && p.achievements[a.id]);
  const stats = [
    { icon: Flame, label: t('look.stat.streak'), value: ctx.streak },
    { icon: Trophy, label: t('look.stat.quizzes'), value: num(ctx.quizzes) },
    { icon: BookMarked, label: t('look.stat.passport'), value: ctx.passport },
    { icon: Star, label: t('look.stat.stars'), value: ctx.stars },
    { icon: CalendarCheck, label: t('look.stat.daily'), value: ctx.daily },
    { icon: Award, label: t('look.stat.badges'), value: `${ctx.badges}/${ACHIEVEMENTS.length}` },
  ];
  return (
    <section className="card overflow-hidden">
      <Banner banner={look.banner} className="text-white">
        <div className="flex flex-col items-center gap-4 px-5 pb-5 pt-8 text-center sm:flex-row sm:items-end sm:text-left">
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 16 }}>
            <Avatar look={look} size={112} />
          </motion.div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#f4e3bd]">{t(`look.title.${look.title}` as TKey)}</div>
            <h2 className="h-display mt-1 truncate text-3xl">{name}</h2>
            <div className="mt-1 text-sm text-white/75">{t(`rank.${rank.id}` as TKey)} · {t('common.level')} {level}</div>
            <div className="mx-auto mt-2 max-w-xs sm:mx-0">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#f4d06f]" style={{ width: `${progress * 100}%` }} /></div>
              <div className="mt-1 text-[11px] font-semibold text-white/65">{t('look.xpToNext', { xp: num(span - into), level: level + 1 })}</div>
            </div>
          </div>
          <div className="flex flex-col items-center gap-2 sm:items-end">
            <div className="flex gap-1.5">
              {badges.length ? badges.map((a) => <Badge key={a!.id} achievement={a!} unlocked size={48} />)
                : <span className="rounded-full bg-black/25 px-3 py-1 text-xs text-white/70">{t('look.noShowcase')}</span>}
            </div>
            <span className="flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-semibold text-white/85"><Sparkles className="h-3 w-3 text-[#f4d06f]" />{t('look.collection', { have: col.have, total: col.total })}</span>
          </div>
        </div>
      </Banner>
      <div className="grid grid-cols-3 divide-line sm:grid-cols-6 sm:divide-x">
        {stats.map((s) => (
          <div key={s.label} className="px-3 py-3 text-center">
            <s.icon className="mx-auto h-4 w-4 text-muted" />
            <div className="mt-1 font-display text-lg font-semibold tabular-nums">{s.value}</div>
            <div className="text-[11px] text-muted">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

type Tab = Kind | 'badges';

/** Pick the avatar, frame, banner, title and badges to show; locked items say how to earn them. */
export function LookCustomizer() {
  const atlas = useAtlas();
  const { t } = useT();
  const p = useProgress();
  const setLook = useProgress((s) => s.setLook);
  const [tab, setTab] = useState<Tab>('avatar');
  const look = resolveLook(p.look);
  const ctx = useMemo(() => lookCtx(progressSnapshot(), atlas), [p, atlas]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabs: { value: Tab; label: string; icon: typeof UserRound }[] = [
    { value: 'avatar', label: t('look.tab.avatar'), icon: UserRound },
    { value: 'frame', label: t('look.tab.frame'), icon: Palette },
    { value: 'banner', label: t('look.tab.banner'), icon: ImageIcon },
    { value: 'title', label: t('look.tab.title'), icon: Type },
    { value: 'badges', label: t('look.tab.badges'), icon: Award },
  ];
  return (
    <section className="card card-pad">
      <h2 className="h-display text-xl">{t('look.customize')}</h2>
      <p className="mt-1 text-sm text-muted">{t('look.customizeHelp')}</p>
      <div className="-mx-1 mt-4 overflow-x-auto px-1 pb-1">
        <Seg<Tab> value={tab} onChange={setTab} options={tabs.map((x) => ({ value: x.value, label: <span className="flex items-center gap-1.5"><x.icon className="h-3.5 w-3.5" />{x.label}</span> }))} />
      </div>
      <div className="mt-5">
        {tab === 'badges' ? <BadgePicker selected={look.badges} onChange={(badges) => setLook({ badges })} />
          : <ItemGrid kind={tab} ctx={ctx} selected={look[tab]} look={look} onPick={(id) => setLook({ [tab]: id })} flags={tab === 'avatar' ? flagAvatars(progressSnapshot(), atlas) : []} />}
      </div>
    </section>
  );
}

function ItemGrid({ kind, ctx, selected, look, onPick, flags }: { kind: Kind; ctx: LookCtx; selected: string; look: ReturnType<typeof resolveLook>; onPick: (id: string) => void; flags: string[] }) {
  const { t } = useT();
  const reqText = useReqText();
  const [allFlags, setAllFlags] = useState(false);
  const items = COSMETICS.filter((c) => c.kind === kind);
  const have = items.filter((c) => reqProgress(c.req, ctx) >= 1).length;
  return (
    <>
      <div className="mb-3 text-xs font-semibold text-muted">{t('look.unlockedOf', { have, total: items.length })}</div>
      <div className={`grid gap-3 ${kind === 'title' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : kind === 'banner' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 min-[440px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6'}`}>
        {items.map((c) => <Tile key={c.id} c={c} progress={reqProgress(c.req, ctx)} selected={selected === c.id} look={look} reqText={reqText(c.req)} onPick={() => onPick(c.id)} />)}
      </div>
      {kind === 'avatar' && (
        <div className="mt-6">
          <h3 className="label mb-1">{t('look.flags')}</h3>
          <p className="mb-3 text-xs text-muted">{flags.length ? t('look.flagsHelp', { n: flags.length }) : t('look.flagsNone')}</p>
          <div className="flex flex-wrap gap-2">
            {(allFlags ? flags : flags.slice(0, 24)).map((id) => (
              <button key={id} type="button" onClick={() => onPick(id)} aria-pressed={selected === id} aria-label={id.slice(5).toUpperCase()}
                className={`rounded-full p-0.5 transition ${selected === id ? 'ring-2 ring-accent' : 'hover:ring-2 hover:ring-line'}`}>
                <span className="block h-10 w-10 overflow-hidden rounded-full"><AvatarFace avatar={id} size={40} /></span>
              </button>
            ))}
            {flags.length > 24 && !allFlags && <button type="button" className="btn-ghost text-xs" onClick={() => setAllFlags(true)}>{t('look.showAll', { n: flags.length })}</button>}
          </div>
        </div>
      )}
    </>
  );
}

function Tile({ c, progress, selected, look, reqText, onPick }: { c: Cosmetic; progress: number; selected: boolean; look: ReturnType<typeof resolveLook>; reqText: string; onPick: () => void }) {
  const { t } = useT();
  const open = progress >= 1;
  const name = t(`look.${c.kind}.${c.id}` as TKey);
  const preview = c.kind === 'avatar' ? <Avatar look={look} avatar={c.id} size={64} />
    : c.kind === 'frame' ? <Avatar look={look} frame={c.id} size={64} />
    : c.kind === 'banner' ? <Banner banner={c.id} className="h-16 w-full rounded-xl" />
    : null;
  return (
    <button type="button" disabled={!open} onClick={onPick} aria-pressed={selected}
      className={`relative flex rounded-2xl border p-3 text-left transition ${c.kind === 'title' ? 'flex-row items-center gap-3' : 'flex-col items-center gap-2 text-center'} ${selected ? 'border-accent bg-accent/5 ring-1 ring-accent' : 'border-line'} ${open ? 'hover:border-accent/60' : 'cursor-default bg-raised/50'} ${open && c.rarity === 'mythic' ? 'shadow-[0_0_20px_-6px_#a77bf3]' : ''}`}>
      {preview && <div className={`grid w-full place-items-center ${open ? '' : 'opacity-55 saturate-50'}`}>{preview}</div>}
      <div className={`min-w-0 ${c.kind === 'title' ? 'flex-1' : 'w-full'}`}>
        <div className={`font-semibold ${c.kind === 'title' ? 'font-display text-base' : 'truncate text-xs'} ${open ? '' : 'text-muted'}`}>{name}</div>
        <span className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${RARITY_CLASS[c.rarity]}`}>{t(`look.rarity.${c.rarity}` as TKey)}</span>
        {!open && (
          <div className="mt-1.5">
            <div className="hyphens-auto break-words text-[11px] leading-snug text-muted"><Lock className="mr-1 inline-block h-3 w-3 align-[-2px]" />{reqText}</div>
            {progress > 0 && <div className="mt-1.5"><ProgressBar value={progress} /></div>}
          </div>
        )}
      </div>
      {selected && <Check className="absolute right-2 top-2 h-4 w-4 rounded-full bg-accent p-0.5 text-white" />}
    </button>
  );
}

function BadgePicker({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useT();
  const achievements = useProgress((s) => s.achievements);
  const have = ACHIEVEMENTS.filter((a) => achievements[a.id]);
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : selected.length >= MAX_BADGES ? [...selected.slice(1), id] : [...selected, id]);
  if (!have.length) return <p className="rounded-xl bg-raised p-4 text-sm text-muted">{t('look.badgesNone')}</p>;
  return (
    <>
      <p className="mb-3 text-xs font-semibold text-muted">{t('look.badgesHelp', { n: selected.length, max: MAX_BADGES })}</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {have.map((a) => {
          const on = selected.includes(a.id);
          return (
            <button key={a.id} type="button" onClick={() => toggle(a.id)} aria-pressed={on}
              className={`relative flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition ${on ? 'border-accent bg-accent/5 ring-1 ring-accent' : 'border-line hover:border-accent/60'}`}>
              <Badge achievement={a} unlocked size={56} />
              <span className="text-xs font-semibold leading-tight">{t(`ach.${a.id}.name` as TKey)}</span>
              {on && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-accent text-[10px] font-bold text-white">{selected.indexOf(a.id) + 1}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}


function StripSide({ name, look, align = 'left' }: { name: string; look?: Look; align?: 'left' | 'right' }) {
  const { t } = useT();
  const l = resolveLook(look);
  const badges = l.badges.map((id) => ACHIEVEMENTS.find((a) => a.id === id)).filter(Boolean);
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-3 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <Avatar look={l} size={64} />
      <div className="min-w-0">
        <div className="truncate text-[10px] font-bold uppercase tracking-wider text-[#f4e3bd]">{t(`look.title.${l.title}` as TKey)}</div>
        <div className="truncate font-display text-lg font-semibold">{name}</div>
        {badges.length > 0 && <div className={`mt-1 flex gap-1 ${align === 'right' ? 'justify-end' : ''}`}>{badges.map((a) => <Badge key={a!.id} achievement={a!} unlocked size={28} />)}</div>}
      </div>
    </div>
  );
}

/** A friend's profile look (banner, avatar, title, badges), next to yours when comparing. */
export function ProfileStrip({ name, look, other }: { name: string; look?: Look; other?: { name: string; look?: Look } }) {
  return (
    <Banner banner={resolveLook(look).banner} className="mb-4 rounded-2xl text-white">
      <div className="flex items-center gap-3 p-4">
        {other && <><StripSide name={other.name} look={other.look} /><span className="font-display text-sm font-bold text-white/70">VS</span></>}
        <StripSide name={name} look={look} align={other ? 'right' : 'left'} />
      </div>
    </Banner>
  );
}
