import { useEffect, useState } from 'react';
import { toast } from '@/components/ui';
import { installApk } from '@/lib/apkInstall';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, X } from 'lucide-react';
import { useT } from '@/i18n';
import { canSelfUpdate, fetchLatest, getDistribution, CURRENT_VERSION_CODE, type LatestRelease } from '@/lib/update';
import { applyWhenHidden, liveUpdateReady, prepareUpdate } from '@/lib/liveUpdate';

const DISMISS_KEY = 'geoatlas-update-dismissed';

/**
 * Android app updates. Normal updates are downloaded and applied silently, without any message. Only when the native
 * layer changed does it ask to install a new APK (Android requires a tap for that); Google Play does that by itself.
 */
export function UpdatePrompt() {
  const { t } = useT();
  const [latest, setLatest] = useState<LatestRelease | null>(null);
  useEffect(() => {
    if (!canSelfUpdate) return;
    void liveUpdateReady();
    if (!CURRENT_VERSION_CODE) return;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const release = await fetchLatest();
        if (!release || await prepareUpdate(release) !== 'needs-apk' || await getDistribution() === 'play') return;
        let dismissed = 0;
        try { dismissed = Number(localStorage.getItem(DISMISS_KEY)) || 0; } catch { /* ignore */ }
        if (release.versionCode !== dismissed) setLatest(release);
      } catch { /* offline or download failed: try again when the app is opened again */ } finally { busy = false; }
    };
    const timer = setTimeout(() => void check(), 2500);
    // the app often stays in memory for days, so also look whenever it is opened again
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVisible);
    const stopApplying = applyWhenHidden();
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); stopApplying(); };
  }, []);
  const dismiss = () => {
    try { if (latest) localStorage.setItem(DISMISS_KEY, String(latest.versionCode)); } catch { /* ignore */ }
    setLatest(null);
  };
  return (
    <AnimatePresence>
      {latest && (
        <motion.div initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }}
          className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[65] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-accent/40 bg-navy p-3.5 text-white shadow-lift" role="alert">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/20 text-accent"><Download className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">{t('update.title')}</div>
            <div className="text-xs text-white/65">{t('update.text', { version: latest.versionName })}</div>
          </div>
          <ApkInstallButton latest={latest} className="btn-primary shrink-0 px-3 py-2 text-xs" />
          <button className="shrink-0 p-1 text-white/50 hover:text-white" onClick={dismiss} aria-label={t('update.later')}><X className="h-4 w-4" /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Downloads the new APK inside the app and opens Android's installer (with progress and permission hints). */
export function ApkInstallButton({ latest, className, label }: { latest: LatestRelease; className: string; label?: string }) {
  const { t } = useT();
  const [pct, setPct] = useState<number | null>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => { void getDistribution().then((d) => setPlay(d === 'play')); }, []);
  const run = async () => {
    setPct(0);
    try {
      const res = await installApk(latest, (p) => setPct(p));
      if (res === 'needs-permission') toast({ title: t('update.allowInstall') });
    } catch {
      toast({ tone: 'error', title: t('update.installFailed') });
    } finally {
      setPct(null);
    }
  };
  return (
    <button className={className} onClick={() => void run()} disabled={pct !== null}>
      {play ? t('update.playStore') : pct !== null ? t('update.downloading', { pct: Math.max(0, pct) }) : label ?? t('update.install')}
    </button>
  );
}
