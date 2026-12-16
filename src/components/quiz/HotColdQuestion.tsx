import { useRef, useState } from 'react';
import { ArrowUp, Check, Thermometer } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { CountryInput } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap } from '@/components/map/WorldMap';
import { clueFor } from '@/lib/hotcold';
import type { HotColdQ } from '@/lib/quiz/types';
import type { QProps } from './Questions';

/** Practice has unlimited guesses; quiz levels use a difficulty-dependent budget. */
export function HotColdQuestion({ q, onAnswer, answered, practice }: QProps<HotColdQ>) {
  const atlas = useAtlas();
  const { t, name, num, continent } = useT();
  const target = atlas.byId.get(q.target)!;
  const [guesses, setGuesses] = useState<string[]>([]);
  const [hint, setHint] = useState(false);
  const closed = useRef(false);
  const picked = useRef(new Set<string>());
  const rows = guesses.map((id) => ({ country: atlas.byId.get(id)!, clue: clueFor(atlas.byId.get(id)!, target) }));
  const finish = (ids: string[], hit: boolean) => {
    closed.current = true;
    onAnswer({ countries: { guesses: ids, target: q.target }, score: hit ? 1 : 0, correct: hit, hints: hint ? 1 : 0,
      given: ids.map((id) => name(atlas.byId.get(id))).join(' → ') || '—', expected: name(target),
      points: ids.length, detail: hit ? t('hotcold.won', { n: ids.length }) : t('hotcold.lost') });
  };
  const guess = (id: string) => {
    if (answered || closed.current || picked.current.has(id)) return;
    picked.current.add(id);
    const ids = [...picked.current];
    setGuesses(ids);
    if (id === q.target || (!practice && ids.length >= q.maxGuesses)) finish(ids, id === q.target);
  };
  const last = rows[rows.length - 1]?.clue;
  return (
    <div className="space-y-4" data-testid="hot-cold-question">
      <div className="rounded-2xl border border-orange-400/30 bg-gradient-to-br from-orange-400/10 via-surface to-sky-400/10 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <Thermometer className="h-7 w-7 text-orange-400" />
          <span className="chip tabular-nums">{guesses.length} / {practice ? '∞' : q.maxGuesses}</span>
        </div>
        <p className="mt-3 text-sm text-muted">{t(practice ? 'hc.practiceIntro' : 'hc.quizIntro', { n: q.maxGuesses })}</p>
        <p className="mt-1 text-xs text-faint">{t('hc.distanceHelp')}</p>
        {last && <div className="mt-4 h-2 overflow-hidden rounded-full bg-sky-500/20"><div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-orange-400 to-red-500 transition-all" style={{ width: `${Math.max(3, last.warmth * 100)}%` }} /></div>}
      </div>
      <ol className="space-y-2" aria-live="polite" aria-relevant="additions">
        {rows.map(({ country, clue }, i) => {
          const previous = rows[i - 1]?.clue.km;
          const trend = clue.hit ? 'hc.found' : previous === undefined ? 'hc.first' : clue.km < previous ? 'hc.warmer' : clue.km > previous ? 'hc.colder' : 'hc.same';
          return <li key={country.id} className={`grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 rounded-xl border p-3 text-sm ${clue.hit ? 'border-good/50 bg-good/10' : 'border-line bg-surface'}`}>
            <span className="text-xs text-faint">{i + 1}</span><Flag code={country.cca2} className="h-4 w-6 shrink-0" />
            <span className="min-w-0 truncate font-semibold" title={name(country)}>{name(country)}</span>
            <div className="col-span-3 flex flex-wrap items-center justify-end gap-2">
            <span className={`font-semibold ${trend === 'hc.warmer' ? 'text-orange-500' : trend === 'hc.colder' ? 'text-sky-500' : 'text-muted'}`}>{t(trend)}</span>
            <span className="tabular-nums text-muted">{num(clue.km)} km</span>
            {clue.hit ? <Check className="h-4 w-4 text-good" /> : <ArrowUp className="h-4 w-4 shrink-0" style={{ transform: `rotate(${clue.deg}deg)` }} aria-label={t(`dir.${clue.dir}` as never)} />}
            {clue.neighbour && <span className="chip text-warn">{t('hotcold.neighbour')}</span>}
            </div>
          </li>;
        })}
      </ol>
      {!answered && <>
        <CountryInput onPick={(c) => guess(c.id)} exclude={new Set(guesses)} placeholder={t('hotcold.placeholder')} />
        <div className="flex flex-wrap items-center gap-3">
          {practice && <button className="btn-secondary text-sm" disabled={hint} onClick={() => setHint(true)}>{t('quiz.hint')}</button>}
          <button className="btn-ghost text-sm" onClick={() => { if (!closed.current) finish(guesses, false); }}>{t('hc.giveUp')}</button>
          {hint && <span className="text-sm text-muted">{t('clue.continent')}: {continent(target.continent)}</span>}
        </div>
      </>}
      {answered && <div className="h-64 overflow-hidden rounded-2xl border border-line"><WorldMap layer="plain" quiz marks={{ [target.id]: 'correct' }} focusIds={[target.id, ...target.borders]} showLabels={false} /></div>}
    </div>
  );
}
