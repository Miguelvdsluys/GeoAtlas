import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Swords, Trash2 } from 'lucide-react';
import { useT, type TKey } from '@/i18n';
import { levelById } from '@/lib/levels';
import { MODE_META } from '@/lib/quiz/types';
import { challengeOutcome, challengeUrl, type Challenge } from '@/lib/challenge';
import { deleteChallenge, watchChallenges } from '@/state/social';

export function useChallenges(uid: string | undefined): Challenge[] {
  const [list, setList] = useState<Challenge[]>([]);
  useEffect(() => {
    setList([]);
    if (!uid) return;
    return watchChallenges(uid, setList);
  }, [uid]);
  return list;
}

/** Name of the quiz a challenge is about, e.g. "Vlaggen · 10 vragen". */
export function useChallengeTitle() {
  const { t } = useT();
  return (c: Challenge) => {
    const p = new URLSearchParams(c.quiz);
    const mode = p.get('mode') ?? '';
    const level = p.get('level');
    const name = mode in MODE_META ? t(`mode.${mode}.name` as TKey) : mode;
    return level ? `${name} · ${t('levels.level', { n: levelById(level)?.n ?? level.split(':')[1] })}` : `${name} · ${t('challenge.questions', { n: c.fromTotal })}`;
  };
}

/** Challenges you received and sent, on the Friends page. */
export function ChallengeList({ uid }: { uid: string }) {
  const { t } = useT();
  const list = useChallenges(uid);
  const title = useChallengeTitle();
  if (!list.length) return null;
  const score = (correct: number, total: number) => `${correct}/${total}`;
  return (
    <section className="card card-pad space-y-3" data-testid="challenges">
      <h2 className="h-display flex items-center gap-2 text-xl"><Swords className="h-5 w-5 text-accent" />{t('challenge.title')}</h2>
      <ul className="space-y-2">
        {list.map((c) => {
          const mine = c.from === uid;
          const other = mine ? c.toName || t('friends.player') : c.fromName;
          const outcome = challengeOutcome(c, uid);
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-raised p-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{mine ? t('challenge.youVs', { name: other }) : t('challenge.fromVs', { name: other })}</div>
                <div className="text-xs text-muted">{title(c)}</div>
                <div className="mt-1 text-sm">
                  {outcome === 'waiting'
                    ? mine ? t('challenge.waiting', { score: score(c.fromCorrect, c.fromTotal) }) : t('challenge.toBeat', { score: score(c.fromCorrect, c.fromTotal) })
                    : <span className={outcome === 'won' ? 'font-bold text-good' : outcome === 'lost' ? 'font-bold text-bad' : 'font-bold text-warn'}>
                        {t(`challenge.${outcome}` as TKey)} · {mine ? score(c.fromCorrect, c.fromTotal) : score(c.toCorrect ?? 0, c.fromTotal)} – {mine ? score(c.toCorrect ?? 0, c.fromTotal) : score(c.fromCorrect, c.fromTotal)}
                      </span>}
                </div>
              </div>
              {!mine && outcome === 'waiting' && <Link className="btn-primary shrink-0" to={challengeUrl(c)}><Swords className="h-4 w-4" />{t('challenge.play')}</Link>}
              <button className="btn-ghost shrink-0" onClick={() => void deleteChallenge(c.id)} aria-label={t('common.remove')}><Trash2 className="h-4 w-4" /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default ChallengeList;
