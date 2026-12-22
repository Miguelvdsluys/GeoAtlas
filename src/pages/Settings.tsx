import { useRef, useState } from 'react';
import { Download, Upload, Trash2, Languages, Palette, Accessibility, Volume2, Database, Info, RefreshCw, Bell, ShieldCheck, ChevronDown } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useSettings, type ThemePref, type MotionPref } from '@/state/settings';
import { useProgress, progressSnapshot, mergeProgress, emptyProgress, type ProgressData } from '@/state/progress';
import Account from '@/components/Account';
import { ApkInstallButton } from '@/components/UpdatePrompt';
import { Modal, PageHeader, Seg, toast } from '@/components/ui';
import { isNative, openExternal } from '@/lib/native';
import { syncDailyReminders } from '@/lib/reminders';
import { dayKey } from '@/lib/random';
import { canSelfUpdate, CURRENT_VERSION_NAME, fetchLatest, type LatestRelease } from '@/lib/update';
import { prepareUpdate, applyNow } from '@/lib/liveUpdate';

const PRIVACY_URL = 'https://geoatlas-game.web.app/privacy.html';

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
        {isNative && (
          <Card icon={<Bell className="h-5 w-5" />} title={t('settings.reminder')} text={t('settings.reminderText')}>
            <Seg
              value={s.dailyReminder ? 'on' : 'off'}
              onChange={(v) => {
                const on = v === 'on';
                s.set({ dailyReminder: on });
                if (on) {
                  const doneToday = !!useProgress.getState().daily[dayKey()];
                  void syncDailyReminders({ enabled: true, doneToday, lang: s.lang, ask: true }).then((ok) => { if (!ok) toast({ tone: 'error', title: t('settings.reminderBlocked') }); });
                }
              }}
              options={[{ value: 'on', label: t('common.on') }, { value: 'off', label: t('common.off') }]}
            />
          </Card>
        )}
      </div>

      {canSelfUpdate && <AppVersion />}
      <Card icon={<Database className="h-5 w-5" />} title={t('settings.data')} text={t(isNative ? 'settings.dataTextApp' : 'settings.dataText')}>
        <div className="flex flex-wrap gap-2">
          {/* the Android app cannot save a file from the page: the button did nothing there */}
          {!isNative && <button className="btn-secondary" onClick={exportData}><Download className="h-4 w-4" />{t('settings.export')}</button>}
          <button className="btn-secondary" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />{t('settings.import')}</button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importData(f); e.target.value = ''; }} />
          <button className="btn-ghost text-bad" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" />{t('settings.reset')}</button>
        </div>
      </Card>

      {isNative ? (
        // In the app only the privacy policy is needed here (required for Google Play); the data notes stay on the website.
        <section className="card card-pad flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-accent" />{t('settings.privacy')}</span>
          <button className="btn-secondary" onClick={() => void openExternal(PRIVACY_URL)}>{t('settings.privacyOpen')}</button>
        </section>
      ) : (
        <details className="card group">
          <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-semibold text-muted [&::-webkit-details-marker]:hidden">
            <Info className="h-4 w-4 text-accent" />{t('settings.about')}
            <ChevronDown className="ml-auto h-4 w-4 transition group-open:rotate-180" />
          </summary>
          <div className="space-y-2 px-4 pb-4 text-xs leading-relaxed text-muted">
            <p>{t('about.scope', { un: counts.un, obs: counts.obs, part: counts.part, terr: counts.terr })}</p>
            <p>{t('about.disputed')}</p>
            <p>{t('about.capitals')}</p>
            <p>{t('about.borders')}</p>
            <p>{t('about.answers')}</p>
            <div className="rounded-xl bg-raised p-3">
              <div className="label mb-1.5">{t('about.sources')}</div>
              <ul className="space-y-0.5 text-[11px]">{Object.entries(atlas.meta.sources).map(([k, v]) => <li key={k}><b className="text-ink">{t(`source.${k}` as never)}:</b> {v}</li>)}</ul>
              <p className="mt-1.5 text-[11px]">{t('about.generated', { date: tx.date(atlas.meta.generated) })}</p>
              <p className="mt-1 text-[11px]">{t('about.images')}</p>
            </div>
            <p className="text-[11px]">{t('about.version')}</p>
            <button className="btn-ghost px-0 text-xs" onClick={() => void openExternal(PRIVACY_URL)}><ShieldCheck className="h-3.5 w-3.5" />{t('settings.privacy')}</button>
          </div>
        </details>
      )}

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
          <ApkInstallButton latest={latest} className="btn-primary" label={`${t('update.install')} ${latest.versionName}`} />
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
