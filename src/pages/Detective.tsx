import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUp, Check, Lock, MapPin, Search, Share2, Sparkles, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { CountryInput, PageHeader } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type MapLine, type MapMarker } from '@/components/map/WorldMap';
import { dayKey, daysBetween, addDays } from '@/lib/random';
import { clueFor } from '@/lib/hotcold';
import { shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';
import {
  MAX_WRONG, START_CLUES, STOPS, caseEmoji, caseFor, caseRank, caseScore, caseWeek, clueText, cluesShown, currentStop, stopPoints, stopStatus, stopXp,
} from '@/lib/detective';

export default function Detective() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num } = tx;
  const today = dayKey();
  const week = caseWeek(today);
  const dc = useMemo(() => caseFor(atlas, week), [atlas, week]);
  const progress = useProgress((s) => s.cases?.[week]);
  const caseClue = useProgress((s) => s.caseClue);
  const caseGuess = useProgress((s) => s.caseGuess);
  const [shared, setShared] = useState<string | null>(null);
  const [justSolved, setJustSolved] = useState<number | null>(null);
  const cur = currentStop(dc, progress);
  const closed = cur >= STOPS;
  const score = caseScore(dc, progress);
  const daysLeft = 7 - daysBetween(week, today);
  const villain = t(`detective.villain.${dc.villain}` as never);
  const loot = t(`detective.loot.${dc.loot}` as never);

  const stop = closed ? null : dc.stops[cur];
  const sp = progress?.stops[cur];
  const shown = stop ? cluesShown(stop, sp) : 0;
  const guesses = sp?.guesses ?? [];
  const exclude = useMemo(() => new Set(guesses), [guesses]);

  const guess = (id: string) => {
    if (!stop || guesses.includes(id)) return;
    const hit = id === stop.country;
    const pts = hit ? stopPoints(stop, { clues: Math.max(START_CLUES, sp?.clues ?? START_CLUES), guesses: [...guesses, id] }) : 0;
    caseGuess(week, cur, id, hit ? stopXp(pts) : 0);
    if (hit) {
      // best case score ever, for the detective badges
      const st = useProgress.getState();
      st.setRecord('detective:best', caseScore(dc, st.cases?.[week]));
      sfx.correct(); setJustSolved(cur);
    } else sfx.wrong();
  };

  // the trail so far on the map: solved and failed stops, joined by lines
  const known = dc.stops.slice(0, cur).map((s) => atlas.byId.get(s.country)!).filter(Boolean);
  const markers: MapMarker[] = known.map((c, i) => ({ id: c.id, lng: c.centroid[0], lat: c.centroid[1], kind: 'pin', label: `${i + 1}. ${name(c)}` }));
  const lines: MapLine[] = known.slice(1).map((c, i) => ({ from: known[i].centroid, to: c.centroid, dashed: true }));

  const share = async () => setShared(await shareText(`🕵️ GeoAtlas · ${t('detective.case', { n: dc.number })}\n${caseEmoji(dc, progress)} ${score}/${STOPS * 100}\n${t(`detective.rank.${caseRank(score)}` as never)}`));

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={t('nav.daily')} title={t('detective.title')} subtitle={t('detective.subtitle')} icon={<Search className="h-6 w-6" />} />

      <section className="card relative overflow-hidden bg-navy text-white" data-testid="detective-case">
        <div className="topo-bg absolute inset-0 opacity-60" />
        <div className="relative p-5 sm:p-7">
          <div className="label text-white/50">{t('detective.case', { n: dc.number })} · {t('detective.daysLeft', { n: daysLeft, end: tx.date(addDays(week, 6), { weekday: 'long' }) })}</div>
          <h2 className="h-display mt-1 text-2xl sm:text-3xl">{t('detective.caseTitle', { loot })}</h2>
          <p className="mt-2 max-w-xl text-white/70">{t('detective.story', { villain, loot })}</p>
          <ol className="mt-5 flex items-center gap-1.5 sm:gap-2" aria-label={t('detective.trail')}>
            {dc.stops.map((s, i) => {
              const st = stopStatus(s, progress?.stops[i]);
              const c = atlas.byId.get(s.country);
              return (
                <li key={i} className="flex flex-1 items-center gap-1.5 sm:gap-2">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 text-sm font-bold ${st === 'solved' ? 'border-good bg-good/20' : st === 'failed' ? 'border-bad bg-bad/20' : i === cur ? 'border-sand bg-sand/20' : 'border-white/20 bg-white/5 text-white/40'}`}
                    title={st !== 'open' && c ? name(c) : undefined}>
                    {st === 'solved' && c?.cca2 ? <Flag code={c.cca2} className="h-full w-full object-cover" /> : st === 'failed' ? <X className="h-4 w-4" /> : i === cur ? i + 1 : <Lock className="h-3.5 w-3.5" />}
                  </span>
                  {i < STOPS - 1 && <span className={`h-0.5 flex-1 rounded ${i < cur ? 'bg-white/50' : 'bg-white/15'}`} />}
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {justSolved !== null && justSolved === cur - 1 && !closed && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-2xl border border-good/40 bg-good/10 p-4" role="status">
          <Sparkles className="h-5 w-5 shrink-0 text-good" />
          <span className="font-semibold">{t('detective.found', { name: name(atlas.byId.get(dc.stops[justSolved].country)), pts: stopPoints(dc.stops[justSolved], progress?.stops[justSolved]) })}</span>
        </motion.div>
      )}

      {stop && (
        <section className="card card-pad space-y-4" data-testid="detective-stop">
          <div className="flex items-center justify-between gap-3">
            <h2 className="h-display text-xl">{t('detective.stop', { n: cur + 1, total: STOPS })}</h2>
            <span className="chip tabular-nums">{t('detective.wrongLeft', { n: MAX_WRONG - guesses.length })}</span>
          </div>
          <ol className="space-y-2">
            {stop.clues.slice(0, shown).map((c, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex items-start gap-3 rounded-xl bg-raised px-3 py-2.5 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-xs font-bold text-accent">{i + 1}</span>
                <span className="pt-0.5">{clueText(tx, atlas, stop, c)}</span>
              </motion.li>
            ))}
          </ol>
          {shown < stop.clues.length && (
            <button className="btn-secondary" onClick={() => caseClue(week, cur, stop.clues.length)} data-testid="detective-clue">
              <Search className="h-4 w-4" />{t('detective.moreClue')}
            </button>
          )}
          {guesses.length > 0 && (
            <ul className="space-y-1.5">
              {guesses.map((g) => {
                const c = atlas.byId.get(g);
                const target = atlas.byId.get(stop.country);
                if (!c || !target) return null;
                const clue = clueFor(c, target);
                return (
                  <li key={g} className="flex items-center gap-3 rounded-xl border border-bad/30 px-3 py-2 text-sm">
                    <Flag code={c.cca2} className="h-4 w-6 shrink-0 rounded-sm" />
                    <span className="min-w-0 flex-1 truncate font-semibold line-through decoration-bad/60">{name(c)}</span>
                    <span className="tabular-nums text-muted">{clue.neighbour ? t('hotcold.neighbour') : `${num(clue.km)} km`}</span>
                    <ArrowUp className="h-4 w-4 shrink-0" style={{ transform: `rotate(${clue.deg}deg)` }} aria-label={t(`dir.${clue.dir}` as never)} />
                  </li>
                );
              })}
            </ul>
          )}
          <CountryInput onPick={(c) => guess(c.id)} exclude={exclude} placeholder={t('detective.placeholder')} />
          <p className="text-xs text-muted">{t('detective.scoring')}</p>
        </section>
      )}

      {closed && (
        <section className="card card-pad space-y-3 text-center" data-testid="detective-closed">
          <div className="text-4xl">{caseEmoji(dc, progress)}</div>
          <h2 className="h-display text-2xl">{t('detective.closed', { villain })}</h2>
          <p className="text-lg font-semibold">{t('detective.score', { n: score, max: STOPS * 100 })} · {t(`detective.rank.${caseRank(score)}` as never)}</p>
          <p className="text-sm text-muted">{t('detective.nextCase', { day: tx.date(addDays(week, 7), { weekday: 'long', day: 'numeric', month: 'long' }) })}</p>
          <button className="btn-secondary mx-auto" onClick={share}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
        </section>
      )}

      {known.length > 0 && (
        <section className="card overflow-hidden">
          <div className="card-pad flex items-center gap-2 pb-0"><MapPin className="h-4 w-4 text-muted" /><h2 className="label">{t('detective.trail')}</h2></div>
          <div className="mt-3 h-64 sm:h-80"><WorldMap layer="plain" markers={markers} lines={lines} focusIds={known.map((c) => c.id)} focusMaxZoom={4} showLabels={false} /></div>
          <ul className="flex flex-wrap gap-2 p-4 text-sm">
            {dc.stops.slice(0, cur).map((s, i) => {
              const c = atlas.byId.get(s.country);
              const pts = stopPoints(s, progress?.stops[i]);
              return c ? <li key={i} className="chip">{i + 1}. {name(c)} {pts ? <span className="font-bold text-good"><Check className="inline h-3 w-3" /> {pts}</span> : <X className="inline h-3 w-3 text-bad" />}</li> : null;
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
