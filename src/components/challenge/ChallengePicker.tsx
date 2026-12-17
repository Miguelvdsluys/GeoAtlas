import { useProgress } from '@/state/progress';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Swords } from 'lucide-react';
import { useT } from '@/i18n';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { sendChallenge, useSocialData } from '@/state/social';
import type { ChallengeScore } from '@/lib/challenge';

/** Picks an accepted friend to challenge with the quiz you just played. Loaded lazily (it needs Firebase). */
export default function ChallengePicker({ quiz, result }: { quiz: string; result: ChallengeScore }) {
  const { t } = useT();
  const user = useAuth((s) => s.user);
  const { profile, requests, people, loading } = useSocialData(user?.uid);
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  if (!user || (!loading && !profile?.active))
    return <p className="text-sm text-muted">{t('challenge.needFriends')} <Link className="font-semibold text-accent underline" to="/friends">{t('friends.title')}</Link></p>;
  if (loading) return <Spinner />;
  const friends = [...new Set(requests.filter((r) => r.status === 'accepted').map((r) => (r.from === user.uid ? r.to : r.from)))]
    .filter((id) => people[id]?.profile?.active);
  if (!friends.length) return <p className="text-sm text-muted">{t('challenge.noFriends')} <Link className="font-semibold text-accent underline" to="/friends">{t('friends.title')}</Link></p>;
  const send = async (id: string) => {
    setBusy(id);
    setError(false);
    try {
      await sendChallenge(id, { from: profile?.name ?? '', to: people[id]?.profile?.name ?? '' }, quiz, result);
      setSent((s) => [...s, id]);
      useProgress.getState().bumpCounter('challenge:sent');
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {friends.map((id) => {
          const done = sent.includes(id);
          return (
            <button key={id} className={done ? 'btn-secondary' : 'btn-primary'} disabled={done || busy !== null} onClick={() => send(id)}>
              {done ? <Check className="h-4 w-4" /> : <Swords className="h-4 w-4" />}
              {people[id]?.profile?.name ?? t('friends.player')}
            </button>
          );
        })}
      </div>
      {sent.length > 0 && <p role="status" className="text-sm text-accent">{t('challenge.sent')}</p>}
      {error && <p role="alert" className="text-sm text-bad">{t('challenge.error')}</p>}
    </div>
  );
}
