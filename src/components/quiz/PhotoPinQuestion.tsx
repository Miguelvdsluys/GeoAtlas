import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Maximize2, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { WorldMap, type MapHandle, type MapMarker } from '@/components/map/WorldMap';
import { useBackHandler } from '@/hooks/useBackHandler';
import { distanceKm } from '@/lib/geo';
import { PHOTO_CORRECT, inCountry, photoScore } from '@/lib/photoPin';
import type { MapPointQ } from '@/lib/quiz/types';
import type { QProps } from './Questions';
import { photoUrl } from './WikiImage';

/**
 * "Waar is deze foto?": the photo and the map together on one screen, below each other on a phone and side by side on
 * anything wider. The photo is always shown whole (a tower is not cut off) and opens full screen with a tap.
 */
export function PhotoPinQuestion({ q, onAnswer, answered, practice, regionFocus, onSkip }: QProps<MapPointQ>) {
  const atlas = useAtlas();
  const tx = useT();
  const photo = q.photo!;
  const src = photoUrl(photo.file);
  const [guess, setGuess] = useState<[number, number] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [big, setBig] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const mapRef = useRef<MapHandle>(null);
  const target: [number, number] = [q.target.lng, q.target.lat];

  const confirm = () => {
    if (!guess || answered) return;
    const km = distanceKm(guess, target);
    const right = inCountry(atlas, photo.country, guess);
    const score = photoScore(km, right);
    const away = tx.t('quiz.kmAway', { km: tx.num(Math.round(km)) });
    onAnswer({
      pin: { from: guess, to: target, km }, score, correct: score >= PHOTO_CORRECT, given: away, expected: q.target.name, hints: hintUsed ? 1 : 0,
      points: Math.round(score * 1000), detail: right ? `${tx.t('photo.rightCountry')} · ${away}` : away,
    });
    setTimeout(() => mapRef.current?.flyToPoints([guess, target]), 100);
  };

  const markers: MapMarker[] = [];
  if (guess) markers.push({ lng: guess[0], lat: guess[1], kind: answered ? 'guess' : 'pin' });
  if (answered) markers.push({ lng: target[0], lat: target[1], kind: 'target' }); // its name is in the card below
  const continent = atlas.byId.get(photo.country)?.continent;
  const hintIds = atlas.playable.filter((c) => c.continent === continent && c.id !== 'RUS').map((c) => c.id);

  return (
    <div className={`photo-pin ${answered ? 'photo-pin-answered' : ''}`} data-testid="photo-pin">
      <figure className="photo-pin-photo relative overflow-hidden rounded-2xl border border-line bg-navy">
        {/* the same photo, blurred, fills the space beside a tall or very wide one */}
        <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl" />
        <button type="button" className="absolute inset-0 h-full w-full cursor-zoom-in" onClick={() => setBig(true)} aria-label={tx.t('photo.enlarge')}>
          <img src={src} alt={answered ? q.target.name : tx.t('photo.alt')} onLoad={() => setLoaded(true)} onError={() => { if (!answered) onSkip(); }}
            className={`h-full w-full object-contain transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`} />
          <span className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-lg bg-black/50 text-white"><Maximize2 className="h-4 w-4" /></span>
        </button>
        {/* the source names the place, so it only appears after the answer */}
        {answered && <figcaption className="absolute bottom-0 right-0 rounded-tl-lg bg-black/60 px-2 py-1 text-[10px] text-white/90"><a href={photo.page} target="_blank" rel="noreferrer" className="hover:underline">{tx.t('img.credit')}</a></figcaption>}
      </figure>

      <div className="photo-pin-map relative overflow-hidden rounded-2xl border border-line">
        <WorldMap ref={mapRef} layer="plain" quiz showLabels={false} onMapClick={(ll) => !answered && setGuess(ll)} markers={markers}
          lines={answered && guess ? [{ from: guess, to: target, dashed: true }] : undefined}
          physicalOverlay={false} focusIds={hintUsed ? hintIds : regionFocus} />
        {!answered && (
          <div className="pointer-events-none absolute inset-x-2 bottom-3 flex justify-center">
            <button type="button" className="btn-primary pointer-events-auto shadow-lift" disabled={!guess} onClick={confirm}><Check className="h-4 w-4" />{guess ? tx.t('quiz.confirmPin') : tx.t('photo.place')}</button>
          </div>
        )}
      </div>

      {answered ? (
        <article className="photo-pin-info card p-3.5 sm:p-4" data-testid="photo-fact">
          <h3 className="font-bold leading-snug">{q.target.name}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{photo.fact}</p>
        </article>
      ) : practice ? (
        <div className="photo-pin-info flex flex-wrap items-center justify-center gap-3">
          <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setHintUsed(true)} disabled={hintUsed}>{hintUsed ? q.hint : tx.t('quiz.hint')}</button>
        </div>
      ) : <p className="photo-pin-info photo-pin-rule text-center text-xs text-muted">{tx.t('photo.rule')}</p>}

      {big && <PhotoViewer src={src} alt={answered ? q.target.name : tx.t('photo.alt')} onClose={() => setBig(false)} />}
    </div>
  );
}

/** The photo over the whole screen; a tap, the X, Escape or the back button closes it. */
function PhotoViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const { t } = useT();
  useBackHandler(onClose, true);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    button.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // straight under the body: the question around it is animated, and "fixed" would be relative to that
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={alt} className="photo-viewer fixed inset-0 z-[80] flex items-center justify-center bg-black/95" onClick={onClose}>
      <img src={src} alt={alt} className="h-full w-full object-contain" />
      <button ref={button} type="button" onClick={onClose} aria-label={t('common.close')} className="photo-viewer-close absolute grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"><X className="h-5 w-5" /></button>
    </div>,
    document.body,
  );
}
