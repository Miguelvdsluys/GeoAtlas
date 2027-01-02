import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, Sparkles, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useToday } from '@/hooks/useToday';
import { Icon } from '@/components/Icon';
import { ProgressBar } from '@/components/ui';
import { IDEAS_PAGE, hideTip, ideas, unfinished, type Rec, type RecKind } from '@/lib/recommend';
import type { QuizModeId } from '@/lib/quiz/types';

const TONE: Record<RecKind, string> = {
  resume: 'bg-accent/15 text-accent', almost: 'bg-warn/15 text-warn', next: 'bg-good/15 text-good', star: 'bg-sand/20 text-sand', comeback: 'bg-ocean/15 text-ocean', mixup: 'bg-bad/15 text-bad',
  boss: 'bg-bad/15 text-bad', badge: 'bg-sand/20 text-sand', journey: 'bg-ocean/15 text-ocean', new: 'bg-accent/15 text-accent', record: 'bg-warn/15 text-warn', travel: 'bg-ocean/15 text-ocean', weak: 'bg-good/15 text-good',
};

/** What you left halfway and the ideas for what to play, from your own results. `hide` puts one away for a week. */
export function useTips() {
  const atlas = useAtlas();
  const tx = useT();
  const p = useProgress();
  const today = useToday();
  const [hides, setHides] = useState(0);
  const tips = useMemo(() => {
    const open = unfinished(p, atlas, tx);
    const more = ideas(p, atlas, tx, undefined, undefined, open);
    return { open, more, top: (open[0] ?? more[0]) as Rec | undefined };
  }, [p, atlas, tx, today, hides]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...tips, hide: (r: Rec) => { hideTip(r.id); setHides((n) => n + 1); } };
}

function TipCard({ tip, onHide, replace }: { tip: Rec; onHide?: () => void; replace?: boolean }) {
  const { t } = useT();
  return (
    <div className="card group relative flex transition hover:border-accent/40 hover:shadow-lift" data-testid={`tip-${tip.kind}`}>
      <Link to={tip.to} replace={replace} state={{ fromApp: true }} className="flex min-w-0 flex-1 items-start gap-3 p-4">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${TONE[tip.kind]}`}><Icon name={tip.icon} size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className={`label block ${onHide ? 'pr-7' : ''}`}>{t(`tips.kind.${tip.kind}`)}</span>
          <span className="mt-0.5 block break-words font-display text-[15px] font-semibold leading-tight group-hover:text-accent">{tip.title}</span>
          <span className="mt-1 block text-xs text-muted">{tip.text}</span>
          {tip.progress !== undefined && <span className="mt-2 block"><ProgressBar value={tip.progress} label={tip.title} /></span>}
        </span>
        {!onHide && <ArrowRight className="h-4 w-4 shrink-0 self-center text-faint transition group-hover:translate-x-1 group-hover:text-accent" />}
      </Link>
      {onHide && <button type="button" onClick={onHide} className="btn-ghost absolute right-1 top-1 h-10 w-10 p-0 text-faint" aria-label={t('tips.hide', { title: tip.title })}><X className="h-4 w-4" /></button>}
    </div>
  );
}

/**
 * "Voor jou" on the dashboard and, smaller, above the quizzes: first what you left halfway, then ideas that differ
 * from each other. "Andere tips" turns to the next ones.
 */
export function ForYou({ compact = false }: { compact?: boolean }) {
  return <TipList tips={useTips()} compact={compact} />;
}

export function TipList({ tips, compact = false }: { tips: ReturnType<typeof useTips>; compact?: boolean }) {
  const { t } = useT();
  const { open, more, hide } = tips;
  const [page, setPage] = useState(0);
  const [all, setAll] = useState(false);
  const openMax = compact ? 2 : 3;
  const shownOpen = all ? open : open.slice(0, openMax);
  // on the quiz page the quizzes themselves should stay in sight: three cards together
  const size = compact ? Math.max(1, IDEAS_PAGE - Math.min(open.length, openMax)) : IDEAS_PAGE;
  const pages = Math.max(1, Math.ceil(more.length / size));
  const at = (page % pages) * size;
  if (!open.length && !more.length) return null;
  return (
    <section className={compact ? 'mb-6' : ''} aria-labelledby="for-you-title" data-testid="for-you">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="for-you-title" className="h-display flex items-center gap-2 text-xl"><Sparkles className="h-5 w-5 text-accent" />{t('tips.title')}</h2>
        {pages > 1 && <button type="button" className="btn-ghost text-sm" onClick={() => setPage((n) => n + 1)} data-testid="tips-more"><RefreshCw className="h-4 w-4" />{t('tips.more')}</button>}
      </div>
      <div className="grid gap-2.5 sm:gap-3 md:grid-cols-2 xl:grid-cols-3">
        {[...shownOpen, ...more.slice(at, at + size)].map((r) => <TipCard key={r.id} tip={r} onHide={() => hide(r)} />)}
      </div>
      {open.length > shownOpen.length && <button type="button" className="btn-ghost mt-2 text-sm" onClick={() => setAll(true)}>{t('tips.showAll', { n: open.length })}</button>}
    </section>
  );
}

/** On the results of a quiz: two ideas about something else than the quiz you just played. */
export function NextUp({ mode, replace }: { mode: QuizModeId; replace: boolean }) {
  const atlas = useAtlas();
  const tx = useT();
  // chosen once: they must not change while you read your results
  const [tips] = useState(() => {
    const p = useProgress.getState();
    const open = unfinished(p, atlas, tx);
    return [...open.slice(0, 1), ...ideas(p, atlas, tx, undefined, undefined, open)].filter((r) => r.mode !== mode).slice(0, 2);
  });
  if (!tips.length) return null;
  return (
    <section className="mt-6" aria-labelledby="next-up-title" data-testid="next-up">
      <h3 id="next-up-title" className="h-display mb-3 text-xl">{tx.t('tips.nextUp')}</h3>
      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">{tips.map((r) => <TipCard key={r.id} tip={r} replace={replace} />)}</div>
    </section>
  );
}
