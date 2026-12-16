import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Gamepad2, Swords, X } from 'lucide-react';
import { challengeUrl, type Challenge } from '@/lib/challenge';
import { useT, type TKey } from '@/i18n';
import { useAuth } from '@/state/auth';
import type { MatchInvite } from '@/state/social';

/** Shows an invitation from a friend to join a live match, anywhere in the app. */
export function InviteBanner() {
  const { t } = useT();
  const uid = useAuth((s) => s.user?.uid);
  const navigate = useNavigate();
  const [invites, setInvites] = useState<MatchInvite[]>([]);
  useEffect(() => {
    setInvites([]);
    if (!uid) return;
    let stop = () => {};
    let alive = true;
    void import('@/state/social').then((m) => { if (alive) stop = m.watchMatchInvites(uid, setInvites); }).catch(() => undefined);
    return () => { alive = false; stop(); };
  }, [uid]);
  const invite = invites[0];
  const drop = (i: MatchInvite) => {
    setInvites((list) => list.filter((x) => x.id !== i.id));
    void import('@/state/social').then((m) => m.deleteMatchInvite(i.id)).catch(() => undefined);
  };
  return (
    <AnimatePresence>
      {invite && (
        <motion.div key={invite.id} role="alertdialog" aria-label={t('invite.title')}
          className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] mx-auto max-w-md rounded-2xl border border-accent/40 bg-surface p-4 shadow-lift lg:left-auto lg:right-6 lg:top-6"
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}>
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Gamepad2 className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t('invite.title')}</div>
              <p className="text-sm text-muted">{t('invite.text', { name: invite.fromName, mode: t(`multi.mode.${invite.mode}` as TKey) })}</p>
              <div className="mt-3 flex gap-2">
                <button className="btn-primary" onClick={() => { drop(invite); navigate(`/multiplayer?join=${invite.code}&go=1`); }}>{t('invite.accept')}</button>
                <button className="btn-ghost" onClick={() => drop(invite)}>{t('invite.decline')}</button>
              </div>
            </div>
            <button className="btn-ghost h-8 w-8 p-0" aria-label={t('invite.decline')} onClick={() => drop(invite)}><X className="h-4 w-4" /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const SEEN_KEY = 'geoatlas-challenges-seen';
const seenIds = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { return []; } };

/** Shows a new challenge from a friend (play the same quiz later), anywhere in the app, once. */
export function ChallengeBanner() {
  const { t } = useT();
  const uid = useAuth((s) => s.user?.uid);
  const navigate = useNavigate();
  const [list, setList] = useState<Challenge[]>([]);
  const [seen, setSeen] = useState(seenIds);
  useEffect(() => {
    setList([]);
    if (!uid) return;
    let stop = () => {};
    let alive = true;
    void import('@/state/social').then((m) => { if (alive) stop = m.watchChallenges(uid, setList); }).catch(() => undefined);
    return () => { alive = false; stop(); };
  }, [uid]);
  const c = list.find((x) => x.to === uid && x.toScore === undefined && !seen.includes(x.id));
  const dismiss = (id: string) => {
    const next = [...seen, id].slice(-100);
    setSeen(next);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };
  return (
    <AnimatePresence>
      {c && (
        <motion.div key={c.id} role="alertdialog" aria-label={t('challenge.title')}
          className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[59] mx-auto max-w-md rounded-2xl border border-accent/40 bg-surface p-4 shadow-lift lg:left-auto lg:right-6 lg:top-6"
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}>
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Swords className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t('challenge.fromVs', { name: c.fromName })}</div>
              <p className="text-sm text-muted">{t('challenge.toBeat', { score: `${c.fromCorrect}/${c.fromTotal}` })}</p>
              <div className="mt-3 flex gap-2">
                <button className="btn-primary" onClick={() => { dismiss(c.id); navigate(challengeUrl(c)); }}>{t('challenge.play')}</button>
                <button className="btn-ghost" onClick={() => dismiss(c.id)}>{t('challenge.later')}</button>
              </div>
            </div>
            <button className="btn-ghost h-8 w-8 p-0" aria-label={t('challenge.later')} onClick={() => dismiss(c.id)}><X className="h-4 w-4" /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
