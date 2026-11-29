import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, X } from 'lucide-react';
import { useT } from '@/i18n';
import { APK_URL, canSelfUpdate, fetchLatest, isNewer, CURRENT_VERSION_CODE, type LatestRelease } from '@/lib/update';
import { openExternal } from '@/lib/native';

const DISMISS_KEY = 'geoatlas-update-dismissed';

/** Shows a banner in the Android app when a newer APK has been published. */
export function UpdatePrompt() {
  const { t } = useT();
  const [latest, setLatest] = useState<LatestRelease | null>(null);
  useEffect(() => {
    if (!canSelfUpdate || !CURRENT_VERSION_CODE) return;
    const timer = setTimeout(() => {
      fetchLatest().then((l) => {
        let dismissed = 0;
        try { dismissed = Number(localStorage.getItem(DISMISS_KEY)) || 0; } catch { /* ignore */ }
        if (isNewer(l) && l!.versionCode !== dismissed) setLatest(l);
      }).catch(() => { /* offline: try again next start */ });
    }, 2500);
    return () => clearTimeout(timer);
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
          <button className="btn-primary shrink-0 px-3 py-2 text-xs" onClick={() => { void openExternal(APK_URL); dismiss(); }}>{t('update.install')}</button>
          <button className="shrink-0 p-1 text-white/50 hover:text-white" onClick={dismiss} aria-label={t('update.later')}><X className="h-4 w-4" /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
