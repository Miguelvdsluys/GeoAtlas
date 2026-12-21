import { useMemo, useRef, useState } from 'react';
import { ArrowRight, Footprints } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { CountryInput } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type CountryMark } from '@/components/map/WorldMap';
import { hopColor, hopDistances, hopGraphOf, hopState, type HopColor, type HopPuzzle } from '@/lib/hop';
import { sfx } from '@/lib/sound';
import type { HopQ } from '@/lib/quiz/types';
import type { QProps } from './Questions';

/** Colours of a guess, shared with the daily Grenshoppen page. */
export const HOP_TONE: Record<HopColor, string> = { best: 'bg-good text-white', close: 'bg-warn text-white', off: 'bg-bad text-white' };
export const HOP_MARK: Record<HopColor, CountryMark> = { best: 'correct', close: 'hint', off: 'wrong' };

/**
 * Grenshoppen inside a quiz: the same rules as the daily puzzle (any order, coloured by distance to a shortest route),
 * with a guess budget per level. Practice has unlimited guesses.
 */
export function HopQuestion({ q, onAnswer, answered, practice }: QProps<HopQ>) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const g = hopGraphOf(atlas);
  const p: HopPuzzle = useMemo(() => ({ start: atlas.byId.get(q.start)!, end: atlas.byId.get(q.end)!, steps: q.steps, route: q.route, max: practice ? Infinity : q.maxGuesses }), [atlas, q, practice]);
  const dist = useMemo(() => ({ a: hopDistances(g, q.start), b: hopDistances(g, q.end) }), [g, q.start, q.end]);
  const color = (id: string) => hopColor(g, p, id, dist.a, dist.b);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const closed = useRef(false);
  const st = hopState(g, p, guesses);
  const exclude = useMemo(() => new Set([...guesses, q.start, q.end]), [guesses, q.start, q.end]);

  const finish = (ids: string[], solved: boolean) => {
    closed.current = true;
    onAnswer({
      score: solved ? 1 : 0, correct: solved, hints: 0, points: ids.length,
      given: ids.map((id) => name(atlas.byId.get(id))).join(', ') || '—',
      expected: [p.start, ...q.route.map((id) => atlas.byId.get(id)!), p.end].map((c) => name(c)).join(' → '),
      detail: solved ? t('hop.won', { n: ids.length }) : t('hop.lost'),
    });
  };
  const guess = (id: string) => {
    if (answered || closed.current) return;
    if (exclude.has(id)) { setMsg(t('hop.already')); return; }
    if (!atlas.byId.get(id)?.sovereign) return;
    setMsg(null);
    const next = [...guesses, id];
    setGuesses(next);
    const after = hopState(g, p, next);
    if (!after.solved) { if (color(id) === 'off') sfx.wrong(); else sfx.correct(); }
    if (after.done) finish(next, after.solved);
  };

  const over = answered || st.done;
  const marks = useMemo(() => {
    const m: Record<string, CountryMark> = { [q.start]: 'start', [q.end]: 'end' };
    if (over && !st.solved) for (const id of q.route) m[id] = 'route';
    for (const id of guesses) m[id] = HOP_MARK[color(id)];
    if (st.route) for (const id of st.route) m[id] = 'route';
    return m;
  }, [q, guesses, over, st.solved, st.route]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4" data-testid="hop-question">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 text-sm font-semibold">
          <span className="flex items-center gap-2 rounded-xl bg-raised px-2.5 py-1.5"><Flag code={p.start.cca2} className="h-4 w-6 rounded-sm" />{name(p.start)}</span>
          <ArrowRight className="h-4 w-4 text-muted" />
          <span className="flex items-center gap-2 rounded-xl bg-raised px-2.5 py-1.5"><Flag code={p.end.cca2} className="h-4 w-6 rounded-sm" />{name(p.end)}</span>
          <span className="chip ml-auto tabular-nums" data-testid="hop-left">{practice ? `${guesses.length} / ∞` : t('hop.left', { n: st.left })}</span>
        </div>
        <div className="h-64 sm:h-80">
          <WorldMap layer="plain" quiz={!over} marks={marks} focusIds={[q.start, q.end, ...q.route, ...guesses]} focusMaxZoom={5} showLabels={over} ariaLabel={t('hop.title')} />
        </div>
      </div>
      <p className="text-sm text-muted">{t(practice ? 'hop.practiceIntro' : 'hop.quizIntro', { n: q.route.length, max: q.maxGuesses })}</p>
      <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
        <span className={`rounded-md px-2 py-0.5 ${HOP_TONE.best}`}>{t('hop.best')}</span>
        <span className={`rounded-md px-2 py-0.5 ${HOP_TONE.close}`}>{t('hop.close')}</span>
        <span className={`rounded-md px-2 py-0.5 ${HOP_TONE.off}`}>{t('hop.off')}</span>
      </div>
      {!over && (
        <div>
          <CountryInput onPick={(c) => guess(c.id)} exclude={exclude} placeholder={t('hop.placeholder')} />
          {msg && <p className="mt-2 text-xs text-warn">{msg}</p>}
          <button className="btn-ghost mt-2 text-sm" onClick={() => { if (!closed.current) finish(guesses, false); }}>{t('hop.giveUp')}</button>
        </div>
      )}
      {guesses.length > 0 && (
        <ol className="space-y-1.5" aria-label={t('hop.guesses')} aria-live="polite" aria-relevant="additions">
          {guesses.map((id, i) => {
            const c = atlas.byId.get(id)!;
            const col = color(id);
            return (
              <li key={id} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
                <span className="w-5 text-center font-mono text-xs text-muted">{i + 1}</span>
                <Flag code={c.cca2} className="h-4 w-6 shrink-0 rounded-sm" />
                <span className="min-w-0 flex-1 truncate font-semibold">{name(c)}</span>
                {st.route?.includes(id) && <Footprints className="h-4 w-4 text-accent" aria-label={t('hop.onRoute')} />}
                <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${HOP_TONE[col]}`}>{t(`hop.${col}`)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
