import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Repeat } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { REVIEW_CONFIG, REVIEW_ROUND, dueKeys } from '@/lib/quiz/review';
import { quizUrl } from '@/lib/quiz/url';

/** Starts a short round with exactly the subjects that are due for review. Hidden while fewer than `min` are due. */
export function ReviewCard({ min }: { min: number }) {
  const atlas = useAtlas();
  const { t, num } = useT();
  const items = useProgress((s) => s.items);
  const due = useMemo(() => dueKeys(atlas, items).length, [atlas, items]);
  if (due < min) return null;
  return (
    <Link to={quizUrl({ ...REVIEW_CONFIG, count: Math.min(REVIEW_ROUND, due) })} state={{ fromApp: true }} className="card group flex items-center gap-3 px-4 py-3 transition hover:shadow-lift" data-testid="review-card">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Repeat className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{t('review.title')}</span>
        <span className="block text-xs text-muted">{t('review.text', { n: num(due) })}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-accent">{t('review.start')}<ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
    </Link>
  );
}
