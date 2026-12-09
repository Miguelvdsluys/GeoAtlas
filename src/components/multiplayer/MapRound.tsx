import { useEffect, useRef, useState } from 'react';
import { Check, Crown, MapPin } from 'lucide-react';
import { useT } from '@/i18n';
import { WorldMap, type MapHandle, type MapLine, type MapMarker } from '@/components/map/WorldMap';
import { mapDistance, mapPoints, type MatchAnswer, type MatchPlayer, type MatchRound } from '@/lib/multiplayer';

const COLORS = ['#e4572e', '#2e86ab', '#7b2cbf', '#f4a261', '#2a9d8f', '#d62828', '#6a994e', '#b5838d'];

export interface PinResult { uid: string; name: string; km: number; points: number; color: string }

/** Every pin of a revealed map round, closest first. */
export function pinResults(round: MatchRound, answers: MatchAnswer[], players: MatchPlayer[]): PinResult[] {
  if (!round.target) return [];
  return players
    .map((p, i) => ({ p, i, a: answers.find((x) => x.uid === p.uid) }))
    .filter(({ a }) => a?.lat != null && a.lng != null)
    .map(({ p, i, a }) => {
      const km = mapDistance(round.target!, a!.lat!, a!.lng!);
      return { uid: p.uid, name: p.name, km, points: mapPoints(km), color: COLORS[i % COLORS.length] };
    })
    .sort((x, y) => x.km - y.km);
}

/** A map question of a match: drop a pin and confirm; after the reveal everyone's pins and the closest player. */
export function MapRound({ round, answers, players, me, own, canAnswer, onAnswer }: {
  round: MatchRound;
  answers: MatchAnswer[];
  players: MatchPlayer[];
  me: string;
  own: MatchAnswer | null;
  canAnswer: boolean;
  onAnswer: (pin: { lat: number; lng: number }) => void;
}) {
  const { t, num, lang } = useT();
  const mapRef = useRef<MapHandle>(null);
  const [pin, setPin] = useState<[number, number] | null>(null);
  useEffect(() => setPin(null), [round.index]);
  const revealed = round.correct !== null && !!round.target;
  const results = revealed ? pinResults(round, answers, players) : [];
  useEffect(() => {
    if (!revealed || !round.target) return;
    const pts: [number, number][] = [[round.target.lng, round.target.lat], ...answers.filter((a) => a.lng != null).map((a) => [a.lng!, a.lat!] as [number, number])];
    const id = setTimeout(() => mapRef.current?.flyToPoints(pts, { maxZoom: 6 }), 150);
    return () => clearTimeout(id);
  }, [revealed, round.index]); // eslint-disable-line react-hooks/exhaustive-deps

  const markers: MapMarker[] = [];
  const lines: MapLine[] = [];
  if (revealed && round.target) {
    const to: [number, number] = [round.target.lng, round.target.lat];
    for (const r of results) {
      const a = answers.find((x) => x.uid === r.uid)!;
      markers.push({ id: r.uid, lng: a.lng!, lat: a.lat!, kind: 'guess', color: r.color, label: r.name });
      lines.push({ from: [a.lng!, a.lat!], to, color: r.color, dashed: true });
    }
    markers.push({ id: 'target', lng: to[0], lat: to[1], kind: 'target', label: round.target.name[lang] });
  } else {
    const placed = own?.lng != null ? ([own.lng, own.lat!] as [number, number]) : pin;
    if (placed) markers.push({ id: 'pin', lng: placed[0], lat: placed[1], kind: 'pin' });
  }
  const mine = results.find((r) => r.uid === me);
  const best = results[0];

  return (
    <div className="space-y-3">
      <div className="relative h-[50vh] min-h-[280px] overflow-hidden rounded-2xl border border-line">
        <WorldMap ref={mapRef} layer="plain" quiz showLabels={false} physicalOverlay={false} markers={markers} lines={lines}
          onMapClick={canAnswer && !own ? (ll) => setPin(ll) : undefined} ariaLabel={t('multi.pinHint')} />
        {canAnswer && !own && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <button type="button" className="btn-primary pointer-events-auto shadow-lift" disabled={!pin}
              onClick={() => pin && onAnswer({ lng: pin[0], lat: pin[1] })}>
              {pin ? <Check className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}{pin ? t('quiz.confirmPin') : t('quiz.placePin')}
            </button>
          </div>
        )}
      </div>
      {revealed && (
        <div className="space-y-2 rounded-xl bg-raised p-4">
          <p className="font-semibold">
            {mine ? t('multi.pinResult', { km: num(Math.round(mine.km)), points: num(mine.points) }) : t('multi.pinMissed')}
          </p>
          {best && (
            <p className="flex items-center gap-2 text-sm font-semibold text-accent">
              <Crown className="h-4 w-4" />{t('multi.closest', { name: best.name })}
            </p>
          )}
          <ol className="space-y-1 text-sm">
            {results.map((r, i) => (
              <li key={r.uid} className={`flex items-center gap-2 ${r.uid === me ? 'font-semibold' : ''}`}>
                <span className="w-5 text-muted">{i + 1}.</span>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="font-mono text-muted">{num(Math.round(r.km))} km</span>
                <span className="w-14 text-right font-mono">+{num(r.points)}</span>
              </li>
            ))}
            {players.filter((p) => !results.some((r) => r.uid === p.uid)).map((p) => (
              <li key={p.uid} className="flex items-center gap-2 text-muted">
                <span className="w-5" /><span className="h-3 w-3 shrink-0 rounded-full bg-line" />
                <span className="min-w-0 flex-1 truncate">{p.name}</span><span>{t('multi.noPin')}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
