import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownUp, ArrowLeftRight, ArrowRight, Brush, Clock3, Earth, Footprints, Ghost, PartyPopper, Plane, Puzzle, Route, Search, Swords, type LucideIcon } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT, type TKey } from '@/i18n';
import { useProgress } from '@/state/progress';
import { dayKey } from '@/lib/random';
import { STOPS, caseFor, caseScore, caseWeek, currentStop } from '@/lib/detective';
import { isRunning } from '@/lib/conquest';
import { useConquestList } from '@/state/conquestList';
import { travelIds } from '@/lib/travel';
import { useMixups } from '@/components/quiz/MixupHint';
import { TRIP_BEST } from '@/lib/worldTrip';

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
  const flags = useProgress((s) => s.records['flagdraw:best']?.value);
  const trip = useProgress((s) => s.records[TRIP_BEST]?.value);
  const lines = useProgress((s) => s.counters['lines:done'] || 0);
  const ghosts = useProgress((s) => s.counters['ghost:won'] || 0);
  const conquests = useConquestList((s) => s.games).filter((x) => isRunning(x)).length;
  const mixups = useMixups().open.length;
  type Card = { to: string; icon: LucideIcon; title: TKey; text: string; tone: string };
  const card = {
    puzzle: { to: '/puzzle', icon: Puzzle, title: 'puzzle.title', text: puzzles ? t('games.puzzleDone', { n: puzzles }) : t('games.puzzle'), tone: 'bg-accent/15 text-accent' },
    conquest: { to: '/conquest', icon: Swords, title: 'conquest.title', text: conquests ? t('games.conquestOn') : t('games.conquest'), tone: 'bg-good/15 text-good' },
    detective: { to: '/detective', icon: Search, title: 'detective.title', text: c.stop >= STOPS ? t('games.caseDone', { n: c.score }) : t('games.case', { n: c.number, stop: c.stop + 1 }), tone: 'bg-sand/20 text-sand' },
    party: { to: '/party', icon: PartyPopper, title: 'party.title', text: t('games.party'), tone: 'bg-warn/15 text-warn' },
    travel: { to: '/travels', icon: Plane, title: 'travel.title', text: been ? t('games.travelN', { n: been }) : t('games.travel'), tone: 'bg-ocean/15 text-ocean' },
    flag: { to: '/flag-draw', icon: Brush, title: 'flagdraw.title', text: flags !== undefined ? t('games.flagBest', { pct: flags }) : t('games.flag'), tone: 'bg-bad/15 text-bad' },
    lines: { to: '/lines', icon: Route, title: 'lines.title', text: lines ? t('games.linesDone', { n: lines }) : t('games.lines'), tone: 'bg-good/15 text-good' },
    trip80: { to: '/world-trip', icon: Earth, title: 'trip80.title', text: trip !== undefined ? t('games.trip80Best', { n: trip }) : t('games.trip80'), tone: 'bg-ocean/15 text-ocean' },
    ghost: { to: '/ghost', icon: Ghost, title: 'ghost.title', text: ghosts ? t('games.ghostWon', { n: ghosts }) : t('games.ghost'), tone: 'bg-sky-400/15 text-sky-500' },
    hop: { to: '/hop', icon: Footprints, title: 'hop.title', text: t('games.hop'), tone: 'bg-accent/15 text-accent' },
    mixups: { to: '/mixups', icon: ArrowLeftRight, title: 'mix.title', text: mixups === 1 ? t('mix.countOne') : mixups ? t('mix.countN', { n: mixups }) : t('games.mixups'), tone: 'bg-bad/15 text-bad' },
    clock: { to: '/clock', icon: Clock3, title: 'clock.title', text: t('games.clock'), tone: 'bg-warn/15 text-warn' },
    antipode: { to: '/antipode', icon: ArrowDownUp, title: 'antipode.title', text: t('games.antipode'), tone: 'bg-ocean/15 text-ocean' },
  } satisfies Record<string, Card>;
  // Grouped by how you play them: games you can always play, puzzles that change every day or week, and the
  // places to look around (world clock, antipodes, your own travels).
  const groups: { id: 'play' | 'daily' | 'explore'; cards: Card[] }[] = [
    { id: 'play', cards: [card.conquest, card.trip80, card.puzzle, card.flag, card.lines, card.mixups, card.ghost, card.party] },
    { id: 'daily', cards: [card.hop, card.detective] },
    { id: 'explore', cards: [card.clock, card.antipode, card.travel] },
  ];
  return (
    <section className="mb-6" aria-labelledby="games-title" data-testid="games-row">
      <h2 id="games-title" className="h-display mb-3 text-xl">{t('games.title')}</h2>
      {groups.map((g) => (
        <div key={g.id} className="mb-4">
          <h2 className="label mb-2">{t(`games.group.${g.id}` as never)}</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {g.cards.map((c) => (
              <Link key={c.to} to={c.to} className="card group flex flex-col items-start gap-2.5 p-3 transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift sm:flex-row sm:items-center sm:gap-3 sm:p-4">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${c.tone}`}><c.icon className="h-5 w-5" /></span>
                <span className="w-full min-w-0 sm:flex-1">
                  <span className="block hyphens-auto break-words font-display text-[15px] font-semibold leading-tight">{t(c.title)}</span>
                  <span className="mt-0.5 line-clamp-2 text-xs text-muted">{c.text}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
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
