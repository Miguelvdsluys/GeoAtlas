import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard, Map, Puzzle, Compass, GraduationCap, Scale, CalendarDays, LineChart, Award, Settings, PanelLeftClose, PanelLeftOpen,
  MoreHorizontal, Gamepad2, Users, LogIn, Flame, Sun, Moon, Cloud, X, Plane, type LucideIcon,
} from 'lucide-react';
import { useT, type TKey } from '@/i18n';
import { useSettings, useReducedMotion } from '@/state/settings';
import { useProgress, liveStreak } from '@/state/progress';
import { useAuth } from '@/state/auth';
import { levelFromXp, rankOf } from '@/lib/xp';
import { Avatar } from '@/components/profile/Look';
import { ChallengeBanner, InviteBanner } from '@/components/multiplayer/InviteBanner';
import { ConquestSync } from '@/components/conquest/ConquestSync';
import { WidgetSync } from '@/components/WidgetSync';
import { PlayGamesSync } from '@/components/PlayGamesSync';

export const NAV: { to: string; key: TKey; icon: LucideIcon }[] = [
  { to: '/', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/atlas', key: 'nav.atlas', icon: Map },
  { to: '/quizzes', key: 'nav.quizzes', icon: Puzzle },
  { to: '/discover', key: 'nav.discover', icon: Compass },
  { to: '/learn', key: 'nav.learn', icon: GraduationCap },
  { to: '/compare', key: 'nav.compare', icon: Scale },
  { to: '/daily', key: 'nav.daily', icon: CalendarDays },
  { to: '/progress', key: 'nav.progress', icon: LineChart },
  { to: '/achievements', key: 'nav.achievements', icon: Award },
  { to: '/travels', key: 'travel.title', icon: Plane },
  { to: '/multiplayer', key: 'multi.title', icon: Gamepad2 },
  { to: '/friends', key: 'friends.title', icon: Users },
  { to: '/settings', key: 'nav.settings', icon: Settings },
];
const MOBILE_MAIN = ['/', '/atlas', '/quizzes', '/learn'];
/** Games you open from the Quizzen page: the Quizzen tab stays lit while you play them. */
export const QUIZ_ROUTES = ['/puzzle', '/party', '/detective', '/hop', '/flag-draw', '/lines', '/world-trip', '/ghost', '/clock', '/antipode', '/mixups', '/conquest'];
/** The nav entry a path belongs to (a game counts as Quizzen). */
export const navOwner = (path: string) => (QUIZ_ROUTES.includes(path) ? '/quizzes' : path);

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 overflow-hidden">
      <img src="/icons/globe.png" alt="" className="h-9 w-9 shrink-0" />
      {!collapsed && (
        <div className="min-w-0 leading-none">
          <div className="font-display text-[1.35rem] font-semibold tracking-tight text-white">Geo<span className="text-sand">Atlas</span></div>
          <div className="mt-0.5 truncate text-[9px] font-bold uppercase tracking-[0.28em] text-white/40">Atlas · Quiz · Leer</div>
        </div>
      )}
    </div>
  );
}

function ThemeToggle({ compact }: { compact?: boolean }) {
  const { t } = useT();
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  const dark = document.documentElement.dataset.theme === 'dark';
  return (
    <button type="button" className={`flex items-center gap-2 rounded-xl text-sm font-semibold text-white/70 transition hover:bg-white/5 hover:text-white ${compact ? 'h-10 w-10 justify-center' : 'px-3 py-2'}`}
      onClick={() => set({ theme: dark ? 'light' : 'dark' })} aria-label={t('settings.theme')} title={theme}>
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
      {!compact && <span>{dark ? t('settings.light') : t('settings.dark')}</span>}
    </button>
  );
}

function UserChip({ collapsed }: { collapsed: boolean }) {
  const { t } = useT();
  const xp = useProgress((s) => s.xp);
  const streak = useProgress((s) => s.streak);
  const look = useProgress((s) => s.look);
  const user = useAuth((s) => s.user);
  const sync = useAuth((s) => s.sync);
  const { level, progress } = levelFromXp(xp);
  const rank = rankOf(level);
  const s = liveStreak(streak);
  return (
    <NavLink to="/account" aria-label={t('auth.title')} className="block rounded-2xl bg-white/[0.04] p-3 transition hover:bg-white/[0.07]">
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <Avatar look={look} size={40} />
          {sync === 'synced' && <Cloud className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-navy p-0.5 text-accent" />}
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-white">{user?.name || user?.email || t('auth.signIn')}</div>
            <div className="truncate text-[11px] font-semibold text-sand">{t(`rank.${rank.id}` as TKey)} · {t('common.level')} {level}</div>
          </div>
        )}
        {!collapsed && <span className={`flex items-center gap-0.5 text-sm font-bold ${s > 0 ? 'text-warn' : 'text-white/30'}`}><Flame className="h-4 w-4" />{s}</span>}
      </div>
      {!collapsed && <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} /></div>}
    </NavLink>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useT();
  const user = useAuth((s) => s.user);
  const look = useProgress((s) => s.look);
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const set = useSettings((s) => s.set);
  const reduced = useReducedMotion();
  const loc = useLocation();
  const [more, setMore] = useState(false);
  useEffect(() => { setMore(false); window.scrollTo({ top: 0 }); }, [loc.pathname]);
  const fullBleed = loc.pathname.startsWith('/atlas');
  const owner = navOwner(loc.pathname);
  const lit = (to: string, isActive: boolean) => isActive || to === owner;

  return (
    <div className="min-h-full lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-white">{t('common.skipToContent')}</a>
      {/* desktop sidebar */}
      <aside className={`sticky top-0 hidden h-screen shrink-0 flex-col bg-navy text-white transition-[width] duration-300 lg:flex ${collapsed ? 'w-[76px]' : 'w-[264px]'}`} aria-label={t('nav.main')}>
        <div className="relative flex-1 overflow-hidden">
          <div className="topo-bg pointer-events-none absolute inset-0 opacity-40" />
          <div className="relative flex h-full flex-col p-4">
            <div className={`mb-7 mt-1 flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}>
              <Logo collapsed={collapsed} />
            </div>
            <nav className="thin-scroll -mx-1 flex-1 space-y-0.5 overflow-y-auto px-1">
              {NAV.map(({ to, key, icon: I }) => (
                <NavLink key={to} to={to} end={to === '/'} title={collapsed ? t(key) : undefined}
                  className={({ isActive: a }) => `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${collapsed ? 'justify-center' : ''} ${lit(to, a) ? 'bg-white/[0.08] text-white' : 'text-white/60 hover:bg-white/[0.04] hover:text-white'}`}>
                  {({ isActive: a }) => { const isActive = lit(to, a); return (
                    <>
                      {isActive && <motion.span layoutId="nav-active" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-accent" transition={reduced ? { duration: 0 } : undefined} />}
                      <I className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-accent' : ''}`} />
                      {!collapsed && <span>{t(key)}</span>}
                    </>
                  ); }}
                </NavLink>
              ))}
            </nav>
            <div className="mt-4 space-y-2">
              <UserChip collapsed={collapsed} />
              <div className={`flex ${collapsed ? 'flex-col items-center' : 'items-center justify-between'} gap-1`}>
                <ThemeToggle compact={collapsed} />
                <button type="button" onClick={() => set({ sidebarCollapsed: !collapsed })} className="grid h-10 w-10 place-items-center rounded-xl text-white/60 hover:bg-white/5 hover:text-white" aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}>
                  {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* mobile top bar */}
      <header className="app-mobile-header sticky top-0 z-30 flex items-center justify-between gap-2 bg-navy px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden">
        <Logo />
        <div className="flex shrink-0 items-center gap-1">{user ? (
          <NavLink to="/account" aria-label={t('auth.title')} title={user.name || user.email || undefined} className="grid h-10 w-10 place-items-center rounded-full">
            <Avatar look={look} size={34} />
          </NavLink>
        ) : (
          <NavLink to="/account" aria-label={t('auth.signIn')} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-white"><LogIn className="h-4 w-4" /><span className="hidden min-[400px]:inline">{t('auth.signIn')}</span></NavLink>
        )}<ThemeToggle compact /></div>
      </header>

      <main id="main" className={`relative min-w-0 flex-1 ${fullBleed ? '' : 'px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10'}`}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={loc.pathname} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: 'easeOut' }}
            className={fullBleed ? 'h-[calc(100dvh-64px-72px)] lg:h-screen' : 'mx-auto max-w-[1400px]'}>
            {children}
          </motion.div>
        </AnimatePresence>
      </main>
      <InviteBanner />
      <ChallengeBanner />
      <ConquestSync />
      <WidgetSync />
      <PlayGamesSync />

      {/* mobile bottom nav */}
      <nav className="app-mobile-nav fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-navy/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label={t('nav.main')}>
        <div className="grid grid-cols-5">
          {NAV.filter((n) => MOBILE_MAIN.includes(n.to)).map(({ to, key, icon: I }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold ${lit(to, isActive) ? 'text-accent' : 'text-white/55'}`}>
              <I className="h-5 w-5" />{t(key)}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMore(true)} className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold ${!MOBILE_MAIN.includes(owner) ? 'text-accent' : 'text-white/55'}`}>
            <MoreHorizontal className="h-5 w-5" />{t('nav.more')}
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {more && (
          <motion.div className="fixed inset-0 z-50 bg-navy/60 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)}>
            <motion.div className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto no-scrollbar rounded-t-3xl bg-navy p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }} onClick={(e) => e.stopPropagation()}>
              <div className="mb-4 flex items-center justify-between"><span className="label text-white/50">{t('nav.more')}</span><button onClick={() => setMore(false)} className="text-white/60" aria-label={t('common.close')}><X className="h-5 w-5" /></button></div>
              <div className="mb-4"><UserChip collapsed={false} /></div>
              <div className="grid grid-cols-3 gap-2">
                {NAV.filter((n) => !MOBILE_MAIN.includes(n.to)).map(({ to, key, icon: I }) => (
                  <NavLink key={to} to={to} className={({ isActive }) => `flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl px-1 py-3 text-center text-xs font-bold leading-tight ${isActive ? 'bg-white/10 text-accent' : 'bg-white/[0.04] text-white/75'}`}>
                    <I className="h-5 w-5 shrink-0" /><span className="break-words text-balance [overflow-wrap:anywhere]">{t(key)}</span>
                  </NavLink>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
