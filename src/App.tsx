import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Route, Routes, Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { AtlasProvider, useAtlas } from '@/data/atlas';
import { Shell } from '@/components/layout/Shell';
import { AchievementWatcher } from '@/components/AchievementWatcher';
import { Spinner, Toaster } from '@/components/ui';
import { useSettings, prefersReducedMotion } from '@/state/settings';
import { useAuth } from '@/state/auth';
import { useT, translate } from '@/i18n';
import Dashboard from '@/pages/Dashboard';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { initNative, setStatusBar } from '@/lib/native';
import { runBackHandlers } from '@/hooks/useBackHandler';
import { usePreviousPage } from '@/hooks/useGoBack';
import { onReminderTap, syncDailyReminders, type ReminderTrip } from '@/lib/reminders';
import { activeTrips } from '@/lib/trips';
import { travelPlaceById } from '@/lib/overseas';
import { useProgress } from '@/state/progress';
import { dayKey } from '@/lib/random';

const Atlas = lazy(() => import('@/pages/Atlas'));
const Quizzes = lazy(() => import('@/pages/Quizzes'));
const Discover = lazy(() => import('@/pages/Discover'));
const Learn = lazy(() => import('@/pages/Learn'));
const Compare = lazy(() => import('@/pages/Compare'));
const Daily = lazy(() => import('@/pages/Daily'));
const ProgressPage = lazy(() => import('@/pages/Progress'));
const League = lazy(() => import('@/pages/League'));
const Achievements = lazy(() => import('@/pages/Achievements'));
const Multiplayer = lazy(() => import('@/pages/Multiplayer'));
const Friends = lazy(() => import('@/pages/Friends'));
const AccountPage = lazy(() => import('@/pages/Account'));
const Settings = lazy(() => import('@/pages/Settings'));
const Puzzle = lazy(() => import('@/pages/Puzzle'));
const Party = lazy(() => import('@/pages/Party'));
const Detective = lazy(() => import('@/pages/Detective'));
const Travels = lazy(() => import('@/pages/Travels'));
const TripPrep = lazy(() => import('@/pages/TripPrep'));
const Dagprik = lazy(() => import('@/pages/Dagprik'));
const Hop = lazy(() => import('@/pages/Hop'));
const FlagDraw = lazy(() => import('@/pages/FlagDraw'));
const Lines = lazy(() => import('@/pages/Lines'));
const WorldTrip = lazy(() => import('@/pages/WorldTrip'));
const GhostRace = lazy(() => import('@/pages/GhostRace'));
const Clock = lazy(() => import('@/pages/Clock'));
const Antipode = lazy(() => import('@/pages/Antipode'));
const Conquest = lazy(() => import('@/pages/Conquest'));
const Mixups = lazy(() => import('@/pages/Mixups'));
const Regions = lazy(() => import('@/pages/Regions'));
const DrawCountry = lazy(() => import('@/pages/DrawCountry'));
const OldFlags = lazy(() => import('@/pages/OldFlags'));
const TimeTravel = lazy(() => import('@/pages/TimeTravel'));
const Wrapped = lazy(() => import('@/pages/Wrapped'));

function useThemeSync() {
  const theme = useSettings((s) => s.theme);
  const motion = useSettings((s) => s.motion);
  const lang = useSettings((s) => s.lang);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#07131f' : '#0b1b2b');
      void setStatusBar(dark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => { document.documentElement.dataset.motion = prefersReducedMotion(motion) ? 'reduce' : 'full'; }, [motion]);
  useEffect(() => { document.documentElement.lang = lang; document.title = translate(lang, 'app.title'); }, [lang]);
}

/** Wires the Android back button to in-app navigation. */
function NativeBridge() {
  const navigate = useNavigate();
  const loc = useLocation();
  const locRef = useRef(loc);
  locRef.current = loc;
  // useNavigate() changes on every page change: keep the latest in a ref and register the native listeners only
  // once. (Registering them again per page stacked up back-button listeners, so one press went back many pages.)
  const navRef = useRef(navigate);
  navRef.current = navigate;
  const previousPage = usePreviousPage();
  useEffect(() => {
    void initNative(() => {
      if (runBackHandlers()) return true;
      const l = locRef.current;
      if (l.pathname === '/' && !l.search) return false;
      previousPage();
      return true;
    });
    void onReminderTap((route) => navRef.current(route));
  }, []);
  return null;
}

/** Keeps the daily reminders up to date. Inside the atlas, because a reminder can name the country you are going to. */
function ReminderSync() {
  const atlas = useAtlas();
  // Daily-challenge reminder: re-plan on start, when the challenge is done, on settings changes and on resume.
  const reminder = useSettings((s) => s.dailyReminder);
  const lang = useSettings((s) => s.lang);
  const [day, setDay] = useState(dayKey);
  const doneToday = useProgress((s) => !!s.daily[day]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setDay(dayKey()); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  const trips = useProgress((s) => s.trips);
  // only the plans matter: reading a lesson must not plan everything again
  const going = JSON.stringify(activeTrips(trips).map(([id, p]) => ({ id, day: p.day, name: travelPlaceById(atlas).get(id)?.name[lang] ?? '' })).filter((x) => x.name));
  useEffect(() => {
    void syncDailyReminders({ enabled: reminder, doneToday, lang, ask: true, trips: JSON.parse(going) as ReminderTrip[] });
  }, [reminder, doneToday, lang, day, going]);
  return null;
}

function Splash() {
  const { t } = useT();
  return (
    <div className="topo-bg grid h-full min-h-screen place-items-center bg-navy text-white">
      <div className="flex flex-col items-center gap-5">
        <img src="/icons/globe.png" alt="" className="h-16 w-16 animate-pulse" />
        <div className="font-display text-3xl font-semibold">Geo<span className="text-sand">Atlas</span></div>
        <Spinner label={t('app.loading')} className="text-white/70" />
      </div>
    </div>
  );
}

function LoadError({ error, retry }: { error: Error; retry: () => void }) {
  const { t } = useT();
  return (
    <div className="grid min-h-screen place-items-center bg-bg p-6">
      <div className="card card-pad max-w-md text-center">
        <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-warn" />
        <h1 className="h-display text-2xl">{t('app.errorTitle')}</h1>
        <p className="mt-2 text-sm text-muted">{t('app.errorText')}</p>
        <p className="mt-2 font-mono text-xs text-faint">{error.message}</p>
        <button className="btn-primary mt-5" onClick={retry}><RefreshCw className="h-4 w-4" />{t('app.retry')}</button>
      </div>
    </div>
  );
}

function NotFound() {
  const { t } = useT();
  return (
    <div className="card card-pad mx-auto mt-10 max-w-md text-center">
      <h1 className="h-display text-3xl">404</h1>
      <p className="mt-2 text-muted">{t('app.notFound')}</p>
      <Link to="/" className="btn-primary mt-5">{t('nav.dashboard')}</Link>
    </div>
  );
}

export default function App() {
  useThemeSync();
  const init = useAuth((s) => s.init);
  useEffect(() => {
    // Firebase (≈200 KB) is loaded after the first paint so it never delays start-up.
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => init(), { timeout: 2500 });
    else setTimeout(init, 1200);
  }, [init]);
  return (
    <BrowserRouter>
      <NativeBridge />
      <AtlasProvider fallback={<Splash />} error={(e, retry) => <LoadError error={e} retry={retry} />}>
        <ReminderSync />
        <AchievementWatcher />
        <Shell>
          <Suspense fallback={<div className="grid min-h-[50vh] place-items-center"><Spinner /></div>}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/atlas" element={<Atlas />} />
              <Route path="/quizzes" element={<Quizzes />} />
              <Route path="/discover" element={<Discover />} />
              <Route path="/learn" element={<Learn />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/daily" element={<Daily />} />
              <Route path="/progress" element={<ProgressPage />} />
              <Route path="/league" element={<League />} />
              <Route path="/achievements" element={<Achievements />} />
              <Route path="/multiplayer" element={<Multiplayer />} />
              <Route path="/friends" element={<Friends />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/puzzle" element={<Puzzle />} />
              <Route path="/party" element={<Party />} />
              <Route path="/detective" element={<Detective />} />
              <Route path="/travels" element={<Travels />} />
              <Route path="/travels/prep" element={<TripPrep />} />
              <Route path="/dagprik" element={<Dagprik />} />
              <Route path="/hop" element={<Hop />} />
              <Route path="/flag-draw" element={<FlagDraw />} />
              <Route path="/lines" element={<Lines />} />
              <Route path="/world-trip" element={<WorldTrip />} />
              <Route path="/ghost" element={<GhostRace />} />
              <Route path="/clock" element={<Clock />} />
              <Route path="/antipode" element={<Antipode />} />
              <Route path="/conquest" element={<Conquest />} />
              <Route path="/mixups" element={<Mixups />} />
              <Route path="/regions" element={<Regions />} />
              <Route path="/draw-country" element={<DrawCountry />} />
              <Route path="/old-flags" element={<OldFlags />} />
              <Route path="/time-travel" element={<TimeTravel />} />
              <Route path="/wrapped" element={<Wrapped />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </Shell>
      </AtlasProvider>
      <Toaster />
      <UpdatePrompt />
    </BrowserRouter>
  );
}
