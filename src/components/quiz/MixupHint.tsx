import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, ArrowRight } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Flag } from '@/components/map/Silhouette';
import { detectMixup, isRealMixup, mixupList, mixupsFromHistory, pairOf } from '@/lib/mixups';
import type { AnswerResult, Question } from '@/lib/quiz/types';

export const mixupUrl = (key: string) => `/mixups?pair=${key}`;

/** Your mixed-up pairs: counted ones, or (before the first is counted) the ones in your quiz history. */
export function useMixups() {
  const atlas = useAtlas();
  const mixups = useProgress((s) => s.mixups);
  const quizzes = useProgress((s) => s.quizzes);
  return useMemo(() => mixupList(atlas, mixups ?? mixupsFromHistory(atlas, quizzes)), [atlas, mixups, quizzes]);
}

/** On the quiz results: the countries you took for each other in this quiz (at most two pairs). */
export function MixupHint({ done }: { done: { q: Question; r: AnswerResult }[] }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const mixups = useProgress((s) => s.mixups);
  const pairs = useMemo(() => {
    const keys = new Set(done.map((d) => detectMixup(atlas, d.q, d.r)?.key).filter((k): k is string => !!k));
    return [...keys].filter((k) => mixups?.[k] && isRealMixup(k, mixups[k])).sort((a, b) => mixups![b].n - mixups![a].n).slice(0, 2);
  }, [atlas, done, mixups]);
  if (!pairs.length) return null;
  return (
    <div className="border-b border-line p-5" data-testid="mixup-hint">
      <div className="label mb-2 flex items-center gap-1.5"><ArrowLeftRight className="h-3.5 w-3.5" />{t('mix.hintTitle')}</div>
      <ul className="space-y-2">
        {pairs.map((k) => {
          const [a, b] = pairOf(atlas, k)!;
          return (
            <li key={k}>
              <Link to={mixupUrl(k)} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-raised px-3 py-2.5 text-sm transition hover:bg-accent/10">
                <span className="flex shrink-0 gap-1"><Flag code={a.cca2} className="h-4 w-6" /><Flag code={b.cca2} className="h-4 w-6" /></span>
                <span className="min-w-0 flex-1 font-semibold">{t('mix.and', { a: name(a), b: name(b) })}</span>
                <span className="flex items-center gap-1 font-semibold text-accent"><span className="hidden sm:inline">{t('mix.hintButton')}</span><ArrowRight className="h-4 w-4" /></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Leermodus: the pair you mix up most. Hidden while there is none. */
export function MixupCard() {
  const atlas = useAtlas();
  const { t, name } = useT();
  const top = useMixups().open[0];
  const pair = pairOf(atlas, top?.key);
  if (!pair) return null;
  return (
    <Link to="/mixups" className="card group flex items-center gap-3 px-4 py-3 transition hover:shadow-lift" data-testid="mixup-card">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-bad/15 text-bad"><ArrowLeftRight className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{t('mix.title')}</span>
        <span className="block text-xs text-muted">{t('mix.cardText', { a: name(pair[0]), b: name(pair[1]) })}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-accent transition group-hover:translate-x-1" />
    </Link>
  );
}
