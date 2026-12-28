import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Globe2, X } from 'lucide-react';
import { useT } from '@/i18n';
import { useAuth } from '@/state/auth';
import { useConquestList } from '@/state/conquestList';
import { isRunning } from '@/lib/conquest';

const SEEN_KEY = 'geoatlas-conquest-seen';
const seenIds = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { return []; } };

/** Keeps your games of "Verover de wereld" up to date and shows a new invitation once, anywhere in the app. */
export function ConquestSync() {
  const { t } = useT();
  const uid = useAuth((s) => s.user?.uid);
  const navigate = useNavigate();
  const here = useLocation().pathname === '/conquest';
  const games = useConquestList((s) => s.games);
  const [seen, setSeen] = useState(seenIds);
  useEffect(() => {
    if (!uid) return;
    let stop = () => {};
    let alive = true;
    void import('@/state/conquest').then((m) => { if (alive) stop = m.watchConquests(uid); })
      .catch(() => { if (alive) useConquestList.setState({ status: 'unavailable', games: [] }); });
    return () => { alive = false; stop(); };
  }, [uid]);
  const g = here || !uid ? undefined : games.find((x) => isRunning(x) && !x.joined.includes(uid) && !seen.includes(x.id));
  const dismiss = (id: string) => {
    const next = [...seen, id].slice(-50);
    setSeen(next);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };
  return (
    <AnimatePresence>
      {g && (
        <motion.div key={g.id} role="alertdialog" aria-label={t('conquest.title')}
          className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[58] mx-auto max-w-md rounded-2xl border border-accent/40 bg-surface p-4 shadow-lift lg:left-auto lg:right-6 lg:top-6"
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}>
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Globe2 className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t('conquest.inviteTitle', { name: g.hostName })}</div>
              <p className="text-sm text-muted">{t('conquest.subtitle')}</p>
              <div className="mt-3 flex gap-2">
                <button className="btn-primary" onClick={() => { dismiss(g.id); navigate(`/conquest?game=${g.id}`); }}>{t('challenge.play')}</button>
                <button className="btn-ghost" onClick={() => dismiss(g.id)}>{t('conquest.later')}</button>
              </div>
            </div>
            <button className="btn-ghost h-8 w-8 p-0" aria-label={t('conquest.later')} onClick={() => dismiss(g.id)}><X className="h-4 w-4" /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
