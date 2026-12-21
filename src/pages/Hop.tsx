import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, Footprints, Share2 } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { CountryInput, PageHeader } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type CountryMark } from '@/components/map/WorldMap';
import { dayKey } from '@/lib/random';
import { hopColor, hopDistances, hopEmoji, hopGraph, hopPuzzle, hopState, hopXp } from '@/lib/hop';
import { shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';
import { HOP_MARK, HOP_TONE } from '@/components/quiz/HopQuestion';

const TONE = HOP_TONE;
const MARK = HOP_MARK;

/** Today's border-hop puzzle and its state, shared by the page and the card on the daily page. */
export function useHop(day = dayKey()) {
  const atlas = useAtlas();
  const g = useMemo(() => hopGraph(atlas), [atlas]);
  const p = useMemo(() => hopPuzzle(atlas, day), [atlas, day]);
  const dist = useMemo(() => ({ a: hopDistances(g, p.start.id), b: hopDistances(g, p.end.id) }), [g, p]);
  const guesses = useProgress((s) => s.hops?.[day]) ?? [];
  const st = hopState(g, p, guesses);
  const color = (id: string) => hopColor(g, p, id, dist.a, dist.b);
  return { atlas, g, p, guesses, st, color, day };
}

export default function HopPage() {
  const tx = useT();
  const { t, name } = tx;
  const { atlas, g, p, guesses, st, color, day } = useHop();
  const add = useProgress((s) => s.addHopGuess);
  const [shared, setShared] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const exclude = useMemo(() => new Set([...guesses, p.start.id, p.end.id]), [guesses, p]);

  const guess = (id: string) => {
    if (st.done || exclude.has(id) || !atlas.byId.get(id)?.sovereign) { if (exclude.has(id)) setMsg(t('hop.already')); return; }
    setMsg(null);
    const next = [...guesses, id];
    const after = hopState(g, p, next);
    const xp = after.solved ? hopXp(p, next.length) : 0;
    add(day, id, xp, after.solved ? { 'hop:solved': 1, ...(next.length === p.route.length ? { 'hop:perfect': 1 } : {}) } : undefined);
    if (after.solved) { sfx.finish(); checkAchievements(atlas); }
    else if (color(id) === 'off') sfx.wrong(); else sfx.correct();
  };

  const marks = useMemo(() => {
    const m: Record<string, CountryMark> = { [p.start.id]: 'start', [p.end.id]: 'end' };
    if (st.done && !st.solved) for (const id of p.route) m[id] = 'route';
    for (const id of guesses) m[id] = MARK[color(id)];
    if (st.route) for (const id of st.route) m[id] = 'route';
    return m;
  }, [p, guesses, st.done, st.solved, st.route]); // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    const grid = guesses.map((id) => hopEmoji(color(id))).join('');
    setShared(await shareText(`🧭 GeoAtlas · ${t('hop.title')} ${day}\n${name(p.start)} → ${name(p.end)}\n${grid} ${st.solved ? guesses.length : 'X'}/${p.max}`));
  };

  return (
    <div>
      <PageHeader eyebrow={t('nav.daily')} title={t('hop.title')} subtitle={t('hop.subtitle')} icon={<Footprints className="h-6 w-6" />}
        actions={<Link to="/daily" className="btn-secondary"><ChevronLeft className="h-4 w-4" />{t('nav.daily')}</Link>} />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 text-sm font-semibold sm:p-4">
            <span className="flex items-center gap-2 rounded-xl bg-raised px-2.5 py-1.5"><Flag code={p.start.cca2} className="h-4 w-6 rounded-sm" />{name(p.start)}</span>
            <ArrowRight className="h-4 w-4 text-muted" />
            <span className="flex items-center gap-2 rounded-xl bg-raised px-2.5 py-1.5"><Flag code={p.end.cca2} className="h-4 w-6 rounded-sm" />{name(p.end)}</span>
            <span className="chip ml-auto tabular-nums" data-testid="hop-left">{t('hop.left', { n: st.left })}</span>
          </div>
          <div className="h-72 sm:h-[26rem]">
            <WorldMap layer="plain" quiz={!st.done} marks={marks} focusIds={[p.start.id, p.end.id, ...p.route, ...guesses]} focusMaxZoom={5} showLabels={st.done}
              ariaLabel={t('hop.title')} />
          </div>
        </div>
        <div className="space-y-4">
          <div className="card p-4 sm:p-5">
            <p className="text-sm text-muted">{t('hop.how', { n: p.route.length, max: p.max })}</p>
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-semibold">
              <span className={`rounded-md px-2 py-0.5 ${TONE.best}`}>{t('hop.best')}</span>
              <span className={`rounded-md px-2 py-0.5 ${TONE.close}`}>{t('hop.close')}</span>
              <span className={`rounded-md px-2 py-0.5 ${TONE.off}`}>{t('hop.off')}</span>
            </div>
            {!st.done && (
              <div className="mt-4">
                <CountryInput onPick={(c) => guess(c.id)} exclude={exclude} placeholder={t('hop.placeholder')} />
                {msg && <p className="mt-2 text-xs text-warn">{msg}</p>}
              </div>
            )}
            {st.done && (
              <div className="mt-4 rounded-xl bg-raised p-3" role="status" data-testid="hop-result">
                <div className="flex items-center gap-2 font-bold">{st.solved ? <><Check className="h-5 w-5 text-good" />{t('hop.won', { n: guesses.length })}</> : t('hop.lost')}</div>
                {st.solved && <div className="text-sm text-accent">+{hopXp(p, guesses.length)} XP</div>}
                <div className="mt-2 text-sm text-muted">{t('hop.shortest', { route: [p.start, ...p.route.map((id) => atlas.byId.get(id)!), p.end].map((c) => name(c)).join(' → ') })}</div>
                <button className="btn-secondary mt-3" onClick={share}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
              </div>
            )}
            <Link to="/quizzes?levels=hop" className="btn-ghost mt-3 text-sm" data-testid="hop-levels"><Footprints className="h-4 w-4" />{t('hop.more')}</Link>
          </div>
          {guesses.length > 0 && (
            <ol className="card space-y-1.5 p-4" aria-label={t('hop.guesses')}>
              {guesses.map((id, i) => {
                const c = atlas.byId.get(id)!;
                const col = color(id);
                return (
                  <li key={id} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
                    <span className="w-5 text-center font-mono text-xs text-muted">{i + 1}</span>
                    <Flag code={c.cca2} className="h-4 w-6 shrink-0 rounded-sm" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{name(c)}</span>
                    {st.route?.includes(id) && <Footprints className="h-4 w-4 text-accent" aria-label={t('hop.onRoute')} />}
                    <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE[col]}`}>{t(`hop.${col}`)}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

/** Card on the daily page that leads to today's border-hop puzzle. */
export function HopCard() {
  const { t, name } = useT();
  const { p, guesses, st } = useHop();
  return (
    <Link to="/hop" className="card flex items-center gap-4 p-5 transition hover:border-accent/40 sm:p-6" data-testid="hop-card">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-good/15 text-good"><Footprints className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1">
        <h2 className="h-display text-xl">{t('hop.title')}</h2>
        <p className="text-sm text-muted">{st.done ? (st.solved ? t('hop.won', { n: guesses.length }) : t('hop.lost')) : t('hop.card', { from: name(p.start), to: name(p.end) })}</p>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}
