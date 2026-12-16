import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Check, Infinity as Endless, Share2, Thermometer } from 'lucide-react';
import type { Country } from '@/data/types';
import { quizUrl } from '@/lib/quiz/url';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { CountryInput } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { MAX_GUESSES, type Clue, clueFor, finished, puzzleTarget, puzzleXp, solved, warmthEmoji } from '@/lib/hotcold';
import { shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';

export const warmthColor = (w: number) => (w >= 0.999 ? 'bg-good' : w >= 0.9 ? 'bg-warn' : w >= 0.75 ? 'bg-orange-400' : w >= 0.5 ? 'bg-sky-400' : 'bg-blue-600');

/** The daily "warmer/colder" country puzzle. */
export function HotCold({ day }: { day: string }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const target = useMemo(() => puzzleTarget(atlas, day), [atlas, day]);
  const guesses = useProgress((s) => s.puzzles?.[day]) ?? [];
  const add = useProgress((s) => s.addPuzzleGuess);
  const [shared, setShared] = useState<string | null>(null);
  const byId = (id: string) => atlas.playable.find((c) => c.id === id);
  const clues = guesses.map((id) => ({ c: byId(id)!, clue: clueFor(byId(id)!, target) })).filter((x) => x.c);
  const done = finished(guesses, target);
  const won = solved(guesses, target);
  const exclude = useMemo(() => new Set(guesses), [guesses]);
  const guess = (id: string) => {
    if (done || guesses.includes(id)) return;
    const hit = id === target.id;
    add(day, id, hit ? puzzleXp(guesses.length + 1) : 0);
    if (hit) sfx.correct(); else sfx.wrong();
  };
  const share = async () => {
    const grid = clues.map((x) => warmthEmoji(x.clue)).join('');
    setShared(await shareText(`🌡️ GeoAtlas · ${t('hotcold.title')} ${day}\n${won ? guesses.length : 'X'}/${MAX_GUESSES} ${grid}`));
  };
  return (
    <section className="card p-5 sm:p-6" data-testid="hotcold">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warn/15 text-warn"><Thermometer className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="h-display text-xl">{t('hotcold.title')}</h2>
          <p className="text-sm text-muted">{t('hotcold.intro', { n: MAX_GUESSES })}</p>
        </div>
        <span className="chip shrink-0 tabular-nums">{guesses.length}/{MAX_GUESSES}</span>
      </div>
      <ClueList clues={clues} />
      <div className="mt-4">
        {done ? (
          <div className="flex flex-wrap items-center gap-3">
            <Flag code={target.cca2} className="h-8 w-12 rounded" />
            <div className="min-w-0 flex-1">
              <div className="font-bold">{won ? t('hotcold.won', { n: guesses.length }) : t('hotcold.lost')}</div>
              <div className="text-sm text-muted">{t('hotcold.answer', { name: name(target) })}{won ? ` · +${puzzleXp(guesses.length)} XP` : ''}</div>
            </div>
            <button className="btn-secondary" onClick={share}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
          </div>
        ) : (
          <CountryInput onPick={(c) => guess(c.id)} exclude={exclude} placeholder={t('hotcold.placeholder')} />
        )}
      </div>
      <Link to={hotColdUrl('practice')} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline" data-testid="hotcold-practice">
        <Endless className="h-4 w-4" />{t('hotcold.practiceLink')}
      </Link>
    </section>
  );
}

/** Link to free play of warmer/colder: endless practice or a quiz of a few countries. */
export const hotColdUrl = (gameMode: 'practice' | 'normal') =>
  quizUrl({ mode: 'hot-cold', variant: 'default', region: 'world', difficulty: 'medium', gameMode, count: 5 });

/** The guesses so far, warmest colours for the closest ones. */
export function ClueList({ clues }: { clues: { c: Country; clue: Clue }[] }) {
  const { t, name, num } = useT();
  if (!clues.length) return null;
  return (
    <ol className="mt-4 space-y-1.5" data-testid="hotcold-clues">
      {clues.map(({ c, clue }) => (
        <li key={c.id} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
          <Flag code={c.cca2} className="h-4 w-6 shrink-0 rounded-sm" />
          <span className="min-w-0 flex-1 truncate font-semibold">{name(c)}</span>
          {clue.hit ? <Check className="h-5 w-5 text-good" /> : (
            <>
              <span className="tabular-nums text-muted">{clue.neighbour ? t('hotcold.neighbour') : `${num(clue.km)} km`}</span>
              <ArrowUp className="h-4 w-4 shrink-0 text-ink" style={{ transform: `rotate(${clue.deg}deg)` }} aria-label={t(`dir.${clue.dir}` as never)} />
            </>
          )}
          <span className={`w-12 shrink-0 rounded-md py-0.5 text-center text-xs font-bold text-white ${warmthColor(clue.warmth)}`}>{Math.round(clue.warmth * 100)}%</span>
        </li>
      ))}
    </ol>
  );
}
