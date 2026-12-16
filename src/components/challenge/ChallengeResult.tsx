import { Swords } from 'lucide-react';
import { useT, type TKey } from '@/i18n';
import { useAuth } from '@/state/auth';
import { challengeOutcome } from '@/lib/challenge';
import { useChallenges } from './ChallengeList';

/** After answering a friend's challenge: who won. Loaded lazily (it needs Firebase). */
export default function ChallengeResult({ id }: { id: string }) {
  const { t } = useT();
  const uid = useAuth((s) => s.user?.uid);
  const c = useChallenges(uid).find((x) => x.id === id);
  if (!c || !uid) return null;
  const outcome = challengeOutcome(c, uid);
  if (outcome === 'waiting') return <p className="text-sm text-muted">{t('challenge.saving')}</p>;
  return (
    <div className="flex items-center gap-3" data-testid="challenge-result">
      <Swords className={`h-6 w-6 shrink-0 ${outcome === 'won' ? 'text-good' : outcome === 'lost' ? 'text-bad' : 'text-warn'}`} />
      <div>
        <div className="font-bold">{t(`challenge.result.${outcome}` as TKey, { name: c.fromName })}</div>
        <div className="text-sm text-muted">{t('challenge.scoreLine', { me: `${c.toCorrect}/${c.fromTotal}`, them: `${c.fromCorrect}/${c.fromTotal}`, name: c.fromName })}</div>
      </div>
    </div>
  );
}
