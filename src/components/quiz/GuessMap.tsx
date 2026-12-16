import { useRef, useState } from 'react';
import { MapPinned, Globe2 } from 'lucide-react';
import { WorldMap, type MapHandle, type MapMarker } from '@/components/map/WorldMap';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { distanceKm } from '@/lib/geo';
import { countryId, mapDistance, type MatchAnswer, type MatchRound } from '@/lib/multiplayer';
import type { AnswerResult } from '@/lib/quiz/types';

type Result = Pick<AnswerResult, 'countries' | 'pin' | 'expected'>;
type Attempt = NonNullable<Result['pin']> & { round: number; guess?: string; target: string };

export function MatchGuessMap({ rounds, answers, uid }: {
  rounds: MatchRound[]; answers: Record<number, MatchAnswer[]>; uid: string;
}) {
  const { lang } = useT();
  const results = rounds.map<Result>(r => {
    const a = answers[r.index]?.find(answer => answer.uid === uid);
    if (r.kind === 'hot-cold' && r.correct !== null && a?.guesses) {
      return { countries: { guesses: a.guesses.map(countryId), target: countryId(r.correct) }, expected: '' };
    }
    if (r.target && a?.lat != null && a.lng != null) {
      return { expected: r.target.name[lang], pin: {
        from: [a.lng, a.lat], to: [r.target.lng, r.target.lat], km: mapDistance(r.target, a.lat, a.lng),
      } };
    }
    return { expected: '' };
  });
  return <GuessMap results={results} />;
}

export function GuessMap({ results }: { results: Result[] }) {
  const atlas = useAtlas();
  const { t, name, num } = useT();
  const map = useRef<MapHandle>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const rows: Attempt[] = [];
  results.forEach(({ pin, countries, expected }, i) => {
    const round = i + 1;
    if (pin) rows.push({ ...pin, round, target: expected });
    if (!countries) return;
    const target = atlas.byId.get(countries.target);
    if (!target) return;
    for (const id of countries.guesses) {
      const guess = atlas.byId.get(id);
      if (!guess) continue;
      rows.push({ round, from: guess.centroid, to: target.centroid, guess: name(guess),
        target: name(target), km: distanceKm(guess.centroid, target.centroid) });
    }
  });
  if (!rows.length) return null;
  const active = selected === null ? undefined : rows[selected];
  const visible = active ? [active] : rows;
  const focus = (index: number | null) => {
    setSelected(index);
    if (index === null) map.current?.reset();
    else map.current?.flyToPoints([rows[index].from, rows[index].to], { maxZoom: 7 });
  };
  const markers: MapMarker[] = visible.map(({ from, guess, km }, i) => ({
    lng: from[0], lat: from[1], kind: 'guess', label: active && km > 0 ? guess : undefined,
    onClick: () => focus(selected ?? i),
  }));
  const targets = new Map(visible.map(row => [row.to.join(','), row]));
  for (const { to, target } of targets.values()) {
    markers.push({ lng: to[0], lat: to[1], kind: 'target', label: active ? target : undefined });
  }
  return (
    <section className="card overflow-hidden text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <h3 className="flex items-center gap-2 font-display text-lg font-bold"><MapPinned className="h-5 w-5 text-accent" />{t('recap.title')}</h3>
        <button type="button" className="btn-ghost text-xs" onClick={() => focus(null)}><Globe2 className="h-4 w-4" />{t('recap.all')}</button>
      </div>
      <div className="h-64 border-y border-line sm:h-80">
        <WorldMap ref={map} layer="plain" quiz showLabels={false} markers={markers}
          lines={visible.filter(row => row.km > 0).map(({ from, to }) => ({ from, to, dashed: true }))} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-xs text-muted">
        <span><span className="text-[#2b6f99]">●</span> {t('recap.guess')}</span>
        <span><span className="text-[#d9843a]">●</span> {t('recap.target')}</span>
        {rows.some(r => r.guess) && <span>{t('recap.note')}</span>}
      </div>
      <div className="max-h-56 divide-y divide-line overflow-y-auto border-t border-line">
        {rows.map((row, i) => (
          <button type="button" key={i} aria-pressed={selected === i} onClick={() => focus(selected === i ? null : i)}
            className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-raised ${selected === i ? 'bg-accent/10' : ''}`}>
            <span className="text-xs font-bold tabular-nums text-muted">#{row.round}</span>
            <span className="flex-1">{row.guess && <>{row.guess} → </>}<strong>{row.target}</strong></span>
            <span className={`font-bold tabular-nums ${row.km === 0 ? 'text-good' : 'text-accent'}`}>{num(Math.round(row.km))} km</span>
          </button>
        ))}
      </div>
    </section>
  );
}
