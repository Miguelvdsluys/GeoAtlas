import { useEffect, useRef, useState } from 'react';
import { Cloud, CloudOff, LogIn, LogOut, Download, Upload, Trash2, Languages, Palette, Accessibility, Volume2, Database, Info, RefreshCw, UserPlus, Mail, KeyRound } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { syncErrorKey } from '@/lib/syncError';
import { useSettings, type ThemePref, type MotionPref } from '@/state/settings';
import { useProgress, progressSnapshot, mergeProgress, emptyProgress, type ProgressData } from '@/state/progress';
import { useAuth, cloudEnabled } from '@/state/auth';
import { Modal, PageHeader, Seg, toast } from '@/components/ui';
import { isNative, nativeGoogleAvailable, openExternal } from '@/lib/native';
import { APK_URL, canSelfUpdate, CURRENT_VERSION_NAME, fetchLatest, type LatestRelease } from '@/lib/update';
import { prepareUpdate, applyNow } from '@/lib/liveUpdate';

export default function Settings() {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const s = useSettings();
  const reset = useProgress((x) => x.reset);
  const replace = useProgress((x) => x.replace);
  const [confirm, setConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ app: 'GeoAtlas', exported: new Date().toISOString(), progress: progressSnapshot(), settings: { lang: s.lang, theme: s.theme } }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `geoatlas-voortgang-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importData = async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      const data = (j.progress ?? j) as ProgressData;
      if (typeof data !== 'object' || !data.items || typeof data.xp !== 'number') throw new Error('format');
      replace(mergeProgress(progressSnapshot(), { ...emptyProgress(), ...data }));
      toast({ tone: 'success', title: t('settings.imported') });
    } catch {
      toast({ tone: 'error', title: t('settings.importError') });
    }
  };
  const counts = { un: atlas.countries.filter((c) => c.status === 'un').length, obs: atlas.countries.filter((c) => c.status === 'observer').length, part: atlas.countries.filter((c) => c.status === 'partial').length, terr: atlas.countries.filter((c) => c.status === 'territory').length };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.settings')} title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <Account />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card icon={<Languages className="h-5 w-5" />} title={t('settings.language')}>
          <Seg value={s.lang} onChange={(v) => s.set({ lang: v })} options={[{ value: 'nl', label: 'Nederlands' }, { value: 'en', label: 'English' }]} />
        </Card>
        <Card icon={<Palette className="h-5 w-5" />} title={t('settings.theme')}>
          <Seg<ThemePref> value={s.theme} onChange={(v) => s.set({ theme: v })} options={[{ value: 'system', label: t('settings.system') }, { value: 'light', label: t('settings.light') }, { value: 'dark', label: t('settings.dark') }]} />
        </Card>
        <Card icon={<Accessibility className="h-5 w-5" />} title={t('settings.motion')} text={t('settings.motionText')}>
          <Seg<MotionPref> value={s.motion} onChange={(v) => s.set({ motion: v })} options={[{ value: 'system', label: t('settings.system') }, { value: 'reduce', label: t('settings.reduce') }, { value: 'full', label: t('settings.full') }]} />
        </Card>
        <Card icon={<Volume2 className="h-5 w-5" />} title={t('settings.sound')}>
          <Seg value={s.sound ? 'on' : 'off'} onChange={(v) => s.set({ sound: v === 'on' })} options={[{ value: 'on', label: t('common.on') }, { value: 'off', label: t('common.off') }]} />
          <div className="label mb-2 mt-5">{t('settings.weeklyGoal')}</div>
          <Seg value={String(s.weeklyGoalXp)} onChange={(v) => s.set({ weeklyGoalXp: Number(v) })} options={[300, 750, 1500, 3000].map((n) => ({ value: String(n), label: `${tx.num(n)} XP` }))} />
        </Card>
      </div>

      {canSelfUpdate && <AppVersion />}
      <Card icon={<Database className="h-5 w-5" />} title={t('settings.data')} text={t('settings.dataText')}>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={exportData}><Download className="h-4 w-4" />{t('settings.export')}</button>
          <button className="btn-secondary" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />{t('settings.import')}</button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importData(f); e.target.value = ''; }} />
          <button className="btn-ghost text-bad" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" />{t('settings.reset')}</button>
        </div>
      </Card>

      <Card icon={<Info className="h-5 w-5" />} title={t('settings.about')}>
        <div className="space-y-3 text-sm text-muted">
          <p>{t('about.scope', { un: counts.un, obs: counts.obs, part: counts.part, terr: counts.terr })}</p>
          <p>{t('about.disputed')}</p>
          <p>{t('about.capitals')}</p>
          <p>{t('about.borders')}</p>
          <p>{t('about.answers')}</p>
          <div className="rounded-xl bg-raised p-4">
            <div className="label mb-2">{t('about.sources')}</div>
            <ul className="space-y-1 text-xs">{Object.entries(atlas.meta.sources).map(([k, v]) => <li key={k}><b className="text-ink">{t(`source.${k}` as never)}:</b> {v}</li>)}</ul>
            <p className="mt-2 text-xs">{t('about.generated', { date: tx.date(atlas.meta.generated) })}</p>
            <p className="mt-1 text-xs">{t('about.images')}</p>
          </div>
          <p className="text-xs">{t('about.version')}</p>
        </div>
      </Card>

      <Modal open={confirm} onClose={() => setConfirm(false)} title={t('settings.resetTitle')}>
        <p className="text-sm text-muted">{t('settings.resetText')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setConfirm(false)}>{t('common.cancel')}</button>
          <button className="btn bg-bad text-white hover:brightness-110" onClick={() => { reset(); setConfirm(false); toast({ title: t('settings.resetDone') }); }}><Trash2 className="h-4 w-4" />{t('settings.resetConfirm')}</button>
        </div>
      </Modal>
    </div>
  );
}

function Card({ icon, title, text, children }: { icon: React.ReactNode; title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="card card-pad">
      <h2 className="mb-1 flex items-center gap-2 font-display text-xl font-semibold"><span className="text-accent">{icon}</span>{title}</h2>
      {text && <p className="mb-4 text-sm text-muted">{text}</p>}
      {!text && <div className="mb-3" />}
      {children}
    </section>
  );
}

function Account() {
  const { t, date } = useT();
  const auth = useAuth();
  useEffect(() => { auth.init(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch { /* error shown from store */ } finally { setBusy(false); } };

  if (!cloudEnabled) {
    return (
      <section className="card card-pad">
        <h2 className="mb-1 flex items-center gap-2 font-display text-xl font-semibold"><CloudOff className="h-5 w-5 text-muted" />{t('auth.title')}</h2>
        <p className="text-sm text-muted">{t('auth.guestMode')}</p>
        <p className="mt-2 text-xs text-faint">{t('auth.notConfigured')}</p>
      </section>
    );
  }
  if (auth.user) {
    return (
      <section className="card card-pad flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-accent/15 text-xl font-bold text-accent">{auth.user.photo ? <img src={auth.user.photo} alt="" referrerPolicy="no-referrer" /> : (auth.user.name || auth.user.email || '?')[0].toUpperCase()}</div>
        <div className="flex-1">
          <div className="font-display text-xl font-semibold">{auth.user.name || auth.user.email}</div>
          <div className="text-sm text-muted">{auth.user.email}</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold">{auth.sync === 'error' ? <><CloudOff className="h-3.5 w-3.5 text-bad" /><span className="text-bad">{t('auth.syncError')}</span></> : <><Cloud className="h-3.5 w-3.5 text-accent" /><span className="text-muted">{auth.sync === 'syncing' ? t('auth.syncing') : auth.lastSync ? t('auth.synced', { time: date(auth.lastSync, { hour: '2-digit', minute: '2-digit' }) }) : t('auth.syncReady')}</span></>}</div>
        </div>
        {auth.sync === 'error' && auth.error && <p role="alert" className="text-sm text-bad">
          {t(syncErrorKey(auth.error))}
          <span className="mt-1 block font-mono text-xs">{auth.error}</span>
        </p>}
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={() => void auth.syncNow()} disabled={auth.sync === 'syncing'}><RefreshCw className={`h-4 w-4 ${auth.sync === 'syncing' ? 'animate-spin' : ''}`} />{t('auth.syncNow')}</button>
          <button className="btn-ghost" onClick={() => void auth.signOut()}><LogOut className="h-4 w-4" />{t('auth.signOut')}</button>
        </div>
      </section>
    );
  }
  return (
    <section className="card card-pad">
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-1 flex items-center gap-2 font-display text-xl font-semibold"><Cloud className="h-5 w-5 text-accent" />{t('auth.title')}</h2>
          <p className="text-sm text-muted">{t('auth.pitch')}</p>
          {isNative && !nativeGoogleAvailable ? <p className="mt-4 rounded-xl bg-raised p-3 text-xs text-muted">{t('auth.nativeGoogle')}</p> : <button className="btn-secondary mt-4 w-full sm:w-auto" disabled={busy} onClick={() => void run(auth.signInGoogle)}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9z" /><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z" /><path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" /></svg>
            {t('auth.google')}
          </button>}
          <p className="mt-3 text-xs text-faint">{t('auth.mergeNote')}</p>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void run(() => (mode === 'in' ? auth.signIn(email, pw) : auth.signUp(email, pw, name))); }} className="space-y-3">
          <Seg value={mode} onChange={setMode} options={[{ value: 'in', label: t('auth.signIn') }, { value: 'up', label: t('auth.signUp') }]} />
          {mode === 'up' && <label className="block"><span className="label">{t('auth.name')}</span><input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}
          <label className="block"><span className="label flex items-center gap-1"><Mail className="h-3 w-3" />{t('auth.email')}</span><input className="input mt-1" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          <label className="block"><span className="label flex items-center gap-1"><KeyRound className="h-3 w-3" />{t('auth.password')}</span><input className="input mt-1" type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
          {auth.error && <p className="text-sm font-semibold text-bad" role="alert">{t(`authErr.${auth.error}` as never) !== `authErr.${auth.error}` ? t(`authErr.${auth.error}` as never) : t('authErr.generic', { code: auth.error })}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-primary" disabled={busy}>{mode === 'in' ? <><LogIn className="h-4 w-4" />{t('auth.signIn')}</> : <><UserPlus className="h-4 w-4" />{t('auth.signUp')}</>}</button>
            {mode === 'in' && <button type="button" className="btn-ghost text-xs" disabled={!email} onClick={() => void auth.resetPassword(email).then(() => toast({ title: t('auth.resetSent') })).catch(() => toast({ tone: 'error', title: t('authErr.generic', { code: 'reset' }) }))}>{t('auth.forgot')}</button>}
          </div>
        </form>
      </div>
    </section>
  );
}

function AppVersion() {
  const { t } = useT();
  const [state, setState] = useState<'idle' | 'checking' | 'latest' | 'ready' | 'needs-apk' | 'error'>('idle');
  const [latest, setLatest] = useState<LatestRelease | null>(null);
  const check = async () => {
    setState('checking');
    try {
      const l = await fetchLatest(true);
      setLatest(l);
      const outcome = await prepareUpdate(l); // downloads a live update in the background when possible
      setState(outcome === 'none' ? 'latest' : outcome);
    } catch { setState('error'); }
  };
  return (
    <Card icon={<RefreshCw className="h-5 w-5" />} title={t('update.section')} text={t('update.current', { version: CURRENT_VERSION_NAME })}>
      <div className="flex flex-wrap items-center gap-3">
        {state === 'ready' ? (
          <button className="btn-primary" onClick={() => void applyNow()}><RefreshCw className="h-4 w-4" />{t('update.restart')}</button>
        ) : state === 'needs-apk' && latest ? (
          <button className="btn-primary" onClick={() => void openExternal(APK_URL)}><Download className="h-4 w-4" />{t('update.install')} {latest.versionName}</button>
        ) : (
          <button className="btn-secondary" onClick={() => void check()} disabled={state === 'checking'}><RefreshCw className={`h-4 w-4 ${state === 'checking' ? 'animate-spin' : ''}`} />{state === 'checking' ? t('update.checking') : t('update.check')}</button>
        )}
        {state === 'latest' && <span className="text-sm text-good">{t('update.upToDate')}</span>}
        {state === 'ready' && latest && <span className="text-sm text-muted">{t('update.liveReady', { version: latest.versionName })}</span>}
        {state === 'needs-apk' && latest && <span className="text-sm text-muted">{t('update.needsApk', { version: latest.versionName })}</span>}
        {state === 'error' && <span className="text-sm text-bad">{t('update.error')}</span>}
      </div>
    </Card>
  );
}
