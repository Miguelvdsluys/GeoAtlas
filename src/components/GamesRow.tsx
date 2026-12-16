import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, PartyPopper, Plane, Puzzle, Search, type LucideIcon } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT, type TKey } from '@/i18n';
import { useProgress } from '@/state/progress';
import { dayKey } from '@/lib/random';
import { STOPS, caseFor, caseScore, caseWeek, currentStop } from '@/lib/detective';
import { travelIds } from '@/lib/travel';

/** This week's detective case: how far you got. */
function useCaseStatus() {
  const atlas = useAtlas();
  const week = caseWeek(dayKey());
  const dc = useMemo(() => caseFor(atlas, week), [atlas, week]);
  const p = useProgress((s) => s.cases?.[week]);
  return { stop: currentStop(dc, p), score: caseScore(dc, p), number: dc.number };
}

/** The special games above the quiz list: world puzzle, party mode, detective case and your travel map. */
export function GamesRow() {
  const { t } = useT();
  const c = useCaseStatus();
  const been = useProgress((s) => travelIds(s.travel, 'been').length);
  const puzzles = useProgress((s) => s.counters['puzzle:done'] || 0);
  const cards: { to: string; icon: LucideIcon; title: TKey; text: string; tone: string }[] = [
    { to: '/puzzle', icon: Puzzle, title: 'puzzle.title', text: puzzles ? t('games.puzzleDone', { n: puzzles }) : t('games.puzzle'), tone: 'bg-accent/15 text-accent' },
    { to: '/detective', icon: Search, title: 'detective.title', text: c.stop >= STOPS ? t('games.caseDone', { n: c.score }) : t('games.case', { n: c.number, stop: c.stop + 1 }), tone: 'bg-sand/20 text-sand' },
    { to: '/party', icon: PartyPopper, title: 'party.title', text: t('games.party'), tone: 'bg-warn/15 text-warn' },
    { to: '/travels', icon: Plane, title: 'travel.title', text: been ? t('games.travelN', { n: been }) : t('games.travel'), tone: 'bg-ocean/15 text-ocean' },
  ];
  return (
    <section className="mb-6 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4" aria-label={t('games.title')} data-testid="games-row">
      {cards.map((c) => (
        <Link key={c.to} to={c.to} className="card group flex items-center gap-3 p-3 transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift sm:p-4">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${c.tone}`}><c.icon className="h-5 w-5" /></span>
          <span className="min-w-0">
            <span className="block font-display text-[15px] font-semibold leading-tight">{t(c.title)}</span>
            <span className="block truncate text-xs text-muted">{c.text}</span>
          </span>
        </Link>
      ))}
    </section>
  );
}

/** Card on the daily page that leads to this week's detective case. */
export function DetectiveCard() {
  const { t } = useT();
  const c = useCaseStatus();
  const done = c.stop >= STOPS;
  return (
    <Link to="/detective" className="card flex items-center gap-4 p-5 transition hover:border-accent/40 sm:p-6" data-testid="detective-card">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sand/20 text-sand"><Search className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1">
        <h2 className="h-display text-xl">{t('detective.title')}</h2>
        <p className="text-sm text-muted">{done ? t('games.caseDone', { n: c.score }) : t('detective.cardText', { n: c.number, stop: c.stop + 1, total: STOPS })}</p>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}
