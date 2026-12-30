import { useEffect, useMemo, useRef, useState } from 'react';
import { Reorder, motion } from 'framer-motion';
import { Check, X, GripVertical, Quote, MapPin, ChevronUp, ChevronDown, Lightbulb, Undo2, Flag as FlagIcon, ArrowRight, Eye } from 'lucide-react';
import type { Geometry } from 'geojson';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { useT } from '@/i18n';
import { WorldMap, type CountryMark, type MapHandle, type MapMarker, type PhysLayers } from '@/components/map/WorldMap';
import { Silhouette, Flag } from '@/components/map/Silhouette';
import { CountryInput, SuggestInput } from '@/components/ui';
import { cityNames, isCity } from '@/lib/cityNames';
import { WikiImage } from './WikiImage';
import { FlagGap } from './FlagGap';
import { HotColdQuestion } from './HotColdQuestion';
import { HopQuestion } from './HopQuestion';
import { EstimateQuestion } from './EstimateQuestion';
import { PhotoPinQuestion } from './PhotoPinQuestion';
import { bestMatch, isAccepted } from '@/lib/fuzzy';
import { distanceKm, nearestPointToGeometry } from '@/lib/geo';
import { pinScore } from '@/lib/dagprik';
import { pinpointScore, type Difficulty } from '@/lib/xp';
import { fmtMetric, mysteryScore, neighborScore, orderScore, routeScore } from '@/lib/quiz/engine';
import type {
  AnswerResult, BorderQ, ChoiceQ, EstimateQ, HopQ, HotColdQ, MapClickQ, MapPointQ, MatchQ, MysteryQ, NeighborsQ, OrderQ, Prompt, Question, TypeQ,
} from '@/lib/quiz/types';

export interface QProps<Q extends Question> {
  q: Q;
  onAnswer: (r: Omit<AnswerResult, 'ms'>) => void;
  answered: boolean;
  practice: boolean;
  difficulty: Difficulty;
  regionFocus: string[] | null;
  physGeoms: Map<string, Geometry> | null;
  onSkip: () => void;
  /** Goes up each time the player asks to see the answer on the map (0 = not asked). */
  showTarget?: number;
  /** The answer that was given, once there is one. */
  given?: AnswerResult | null;
}

const countrySpell = (c: Country) => [c.name.nl, c.name.en, c.official.nl, c.official.en, ...c.alt];

function HintButton({ onClick, used, disabled }: { onClick: () => void; used: boolean; disabled?: boolean }) {
  const { t } = useT();
  return (
    <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={onClick} disabled={used || disabled}>
      <Lightbulb className="h-4 w-4 text-sand" />{used ? t('quiz.hintUsed') : t('quiz.hint')}
    </button>
  );
}

const MAP_H = 'quiz-map h-[56vh] min-h-[300px] sm:h-[52vh]';

export function PromptView({ prompt, onSkip, physMap, answered = false }: { prompt: Prompt; onSkip?: () => void; physMap?: boolean; answered?: boolean }) {
  const atlas = useAtlas();
  const { t } = useT();
  switch (prompt.type) {
    case 'flag':
      return <div className="quiz-prompt-flag flex justify-center"><Flag code={prompt.code} className="h-36 w-48 shadow-lift sm:h-44 sm:w-60" alt={t('quiz.flagAlt')} /></div>;
    case 'flag-gap':
      return <FlagGap code={prompt.code} fills={prompt.fills} painted={answered} onError={onSkip} />;
    case 'silhouette':
      return <div className="quiz-prompt-shape mx-auto h-56 w-56 text-ink sm:h-64 sm:w-64"><Silhouette id={prompt.id} rotate={prompt.rotate} size={260} title={t('quiz.shapeAlt')} /></div>;
    case 'map': {
      const c = atlas.byId.get(prompt.countryId);
      const ctx = c ? [c.id, ...c.borders] : [];
      return (
        <div className={`overflow-hidden rounded-2xl border border-line ${MAP_H}`}>
          <WorldMap layer="plain" quiz interactive marks={{ [prompt.countryId]: 'target' }} focusIds={ctx.length > 1 ? ctx : [prompt.countryId]} focusMaxZoom={(c?.area ?? 1e6) < 30000 ? 14 : 6} showLabels={false} />
        </div>
      );
    }
    case 'feature':
      return (
        <div className={`overflow-hidden rounded-2xl border border-line ${MAP_H}`}>
          <WorldMap layer="plain" quiz highlightFeature={prompt.featureId} focusIds={prompt.focus} physicalOverlay={physMap} showLabels={false} markers={prompt.focus ? undefined : [{ lng: prompt.lng, lat: prompt.lat, kind: 'target' }]} />
        </div>
      );
    case 'clue':
      return (
        <figure className="quiz-clue card mx-auto w-full max-w-xl p-5 sm:p-7" data-testid="quiz-clue">
          <Quote className="h-6 w-6 text-accent" aria-hidden="true" />
          <blockquote className="mt-2 text-lg font-semibold leading-snug sm:text-xl">{prompt.text}</blockquote>
          <figcaption className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-sm font-semibold text-muted">
            {prompt.flag ? <Flag code={prompt.flag} className="h-4 w-6 shrink-0" /> : <MapPin className="h-4 w-4 shrink-0" />}<span className="min-w-0">{prompt.place}</span>
          </figcaption>
        </figure>
      );
    case 'photo':
      // an illustration: without it the question still works, so no skip on failure
      return <WikiImage title={prompt.wiki} className="quiz-prompt-image mx-auto aspect-[16/9] w-full max-w-xl rounded-2xl" hideCaption={false} alt={t('quiz.cultureAlt')} fallback={<></>} />;
    case 'image':
      return <WikiImage title={prompt.wiki} className="quiz-prompt-image aspect-[16/10] w-full rounded-2xl" onError={onSkip} hideCaption={false} alt={t('quiz.landscapeAlt')} />;
    default:
      return null;
  }
}

// ------------------------------------------------------------------------------------- choice
export function ChoiceQuestion({ q, onAnswer, answered, practice, onSkip }: QProps<ChoiceQ>) {
  const tx = useT();
  const [chosen, setChosen] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [hintUsed, setHintUsed] = useState(false);
  useEffect(() => { setChosen(null); setRemoved(new Set()); setHintUsed(false); }, [q.id]);
  const choose = (id: string) => {
    if (answered || removed.has(id)) return;
    setChosen(id);
    const ok = id === q.answer;
    onAnswer({ countries: q.prompt.type === 'map' && q.skill === 'loc' ? { guesses: [id], target: q.answer } : undefined,
      score: ok ? 1 : 0, correct: ok, picked: q.optionStyle === 'color' ? undefined : id, given: q.options.find((o) => o.id === id)?.label ?? '', expected: q.options.find((o) => o.id === q.answer)?.label ?? '', hints: hintUsed ? 1 : 0 });
  };
  const hint = () => {
    const wrong = q.options.filter((o) => o.id !== q.answer).map((o) => o.id);
    setRemoved(new Set(wrong.slice(0, Math.max(1, Math.floor(wrong.length / 2)))));
    setHintUsed(true);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) choose(q.options[n - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const flagStyle = q.optionStyle === 'flag';
  // Country answers get a flag tile, unless the flag itself is what's being asked (that would give the answer away)
  const countryTiles = q.optionStyle === 'country' && q.prompt.type !== 'flag' && q.options.every((o) => o.flag);
  const colorStyle = q.optionStyle === 'color';
  const tiles = flagStyle || countryTiles || colorStyle;
  const max = q.compare ? Math.max(...Object.values(q.compare.values)) : 1;
  const cols = tiles ? (q.options.length % 3 === 0 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2') : 'grid-cols-1 sm:grid-cols-2';
  return (
    <div className="question-body space-y-5">
      <PromptView prompt={q.prompt} onSkip={onSkip} physMap answered={answered} />
      <div className={`quiz-options grid gap-3 ${cols}`}>
        {q.options.map((o, i) => {
          const isAns = o.id === q.answer, isChosen = o.id === chosen;
          const state = answered ? (isAns ? 'correct' : isChosen ? 'wrong' : 'idle') : 'live';
          const gone = removed.has(o.id);
          return (
            <motion.button
              key={o.id} type="button" onClick={() => choose(o.id)} disabled={answered || gone}
              animate={state === 'wrong' ? { x: [0, -6, 6, -4, 4, 0] } : state === 'correct' && isChosen ? { scale: [1, 1.03, 1] } : {}}
              className={`quiz-option group relative flex rounded-2xl border-2 font-semibold shadow-sm transition active:scale-[0.98]
                ${tiles ? `quiz-tile ${flagStyle ? 'quiz-flag-tile' : ''} flex-col items-center justify-center gap-2.5 px-3 text-center ${colorStyle ? 'min-h-[104px] py-3' : countryTiles ? 'min-h-[124px] py-4' : 'min-h-[132px] py-4'} ${answered && q.compare ? 'has-compare !pb-9' : ''}` : 'min-h-[60px] items-center gap-3 px-4 py-3 text-left text-[1.05rem]'}
                ${state === 'correct' ? 'border-good bg-good/10' : state === 'wrong' ? 'border-bad bg-bad/10' : state === 'idle' ? 'border-line bg-surface opacity-60' : 'border-line bg-surface hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-card'}
                ${gone ? 'pointer-events-none opacity-25' : ''}`}
            >
              <span className={`kbd hidden sm:inline ${tiles ? 'absolute left-2.5 top-2.5' : ''}`}>{i + 1}</span>
              {flagStyle
                ? <Flag code={o.flag} className="h-20 w-28 rounded-md shadow-card" alt={answered ? o.label : tx.t('quiz.flagOption', { n: i + 1 })} />
                : colorStyle
                  ? <span className="h-10 w-10 rounded-full border border-black/20 shadow-card sm:h-12 sm:w-12" style={{ background: o.color }} aria-hidden />
                : countryTiles
                  ? <Flag code={o.flag} className="h-12 w-16 rounded-md object-cover shadow-card ring-1 ring-black/10" />
                  : q.optionStyle === 'country' && answered && o.flag ? <Flag code={o.flag} className="h-4 w-6" /> : null}
              {(!flagStyle || answered) && <span className={tiles ? 'text-[0.95rem] leading-snug [overflow-wrap:anywhere]' : 'min-w-0 [overflow-wrap:anywhere]'}>{o.label}</span>}
              {state === 'correct' && <Check className={`h-5 w-5 shrink-0 text-good ${tiles ? 'absolute right-2.5 top-2.5' : 'ml-auto'}`} />}
              {state === 'wrong' && <X className={`h-5 w-5 shrink-0 text-bad ${tiles ? 'absolute right-2.5 top-2.5' : 'ml-auto'}`} />}
              {answered && q.compare && (
                <span className="absolute inset-x-4 bottom-2 flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><motion.span className={`block h-full rounded-full ${isAns ? 'bg-good' : 'bg-muted/50'}`} initial={{ width: 0 }} animate={{ width: `${(q.compare.values[o.id] / max) * 100}%` }} transition={{ duration: 0.8 }} /></span>
                  <span className="text-[11px] font-bold text-muted">{fmtMetric(tx, q.compare.metric, q.compare.values[o.id])}</span>
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
      {practice && !answered && q.options.length > 2 && <div className="flex justify-center"><HintButton onClick={hint} used={hintUsed} /></div>}
    </div>
  );
}

// ------------------------------------------------------------------------------------- typed
export function TypeQuestion({ q, onAnswer, answered, practice, onSkip }: QProps<TypeQ>) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const [val, setVal] = useState('');
  const [given, setGiven] = useState<{ text: string; ok: boolean } | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  useEffect(() => { setVal(''); setGiven(null); setHintUsed(false); }, [q.id]);
  const submitText = (text: string) => {
    if (answered || !text.trim()) return;
    let ok: boolean;
    let countries: AnswerResult['countries'];
    let picked: string | undefined;
    if (q.answerCountry) {
      const m = bestMatch(text, atlas.playable, countrySpell);
      ok = !!m && (m.item.id === q.answerCountry || !!q.alsoRight?.includes(m.item.id));
      picked = m?.item.id;
      if (m && q.prompt.type === 'map') countries = { guesses: [m.item.id], target: q.answerCountry };
    } else ok = q.suggestFrom === 'cities' ? isCity(text, q.accepted, cityNames(atlas, tx)) : isAccepted(text, q.accepted);
    setGiven({ text, ok });
    onAnswer({ countries, score: ok ? 1 : 0, correct: ok, picked, given: text, expected: q.display, hints: hintUsed ? 1 : 0 });
  };
  return (
    <div className="question-body space-y-5">
      <PromptView prompt={q.prompt} onSkip={onSkip} />
      <div className="mx-auto w-full max-w-md space-y-2">
        {q.suggestFrom === 'countries' ? (
          <CountryInput onPick={(c, raw) => submitText(raw.length > 2 && bestMatch(raw, atlas.playable, countrySpell)?.item.id === c.id ? raw : c.name.nl)} autoFocus disabled={answered} placeholder={t('quiz.typeAnswer')} hideFlags={q.prompt.type === 'flag'} minChars={q.prompt.type === 'flag' ? 3 : 1} />
        ) : q.suggestFrom === 'cities' ? (
          <SuggestInput key={q.id} items={cityNames(atlas, tx)} spell={(c) => c.spell} render={(c) => <span className="font-medium">{c.label}</span>} onPick={(c) => submitText(c.label)} onRaw={submitText}
            autoFocus disabled={answered} placeholder={t('quiz.typeCity')} button={t('quiz.check')} />
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); submitText(val); }} className="flex gap-2">
            <input className="input" autoFocus value={val} onChange={(e) => setVal(e.target.value)} disabled={answered} placeholder={t('quiz.typeAnswer')} aria-label={t('quiz.typeAnswer')} autoComplete="off" spellCheck={false} />
            <button className="btn-primary" disabled={answered || !val.trim()}>{t('quiz.check')}</button>
          </form>
        )}
        {given && (
          <div className={`rounded-xl px-3 py-2 text-sm font-semibold ${given.ok ? 'bg-good/10 text-good' : 'bg-bad/10 text-bad'}`}>
            {given.ok ? t('quiz.accepted', { text: given.text }) : t('quiz.notAccepted', { text: given.text, answer: q.display })}
          </div>
        )}
        {practice && !answered && q.hint && <div className="flex justify-center"><HintButton onClick={() => setHintUsed(true)} used={hintUsed} /></div>}
        {hintUsed && !answered && q.hint && <p className="text-center text-sm text-muted">{q.hint}</p>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------- find on map
export function MapClickQuestion({ q, onAnswer, answered, practice, regionFocus, showTarget = 0 }: QProps<MapClickQ>) {
  const atlas = useAtlas();
  const { name, t } = useT();
  const mapRef = useRef<MapHandle>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [clicked, setClicked] = useState<string | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  useEffect(() => { setClicked(null); setHintUsed(false); }, [q.id]);
  const marks: Record<string, CountryMark> = {};
  if (answered) {
    marks[q.target] = 'correct';
    if (clicked && clicked !== q.target) marks[clicked] = 'wrong';
  } else if (hintUsed) {
    const t = atlas.byId.get(q.target)!;
    for (const c of atlas.playable) if (c.continent === t.continent && c.id !== q.target) marks[c.id] = 'hint';
  }
  const click = (id: string) => {
    if (answered) return;
    const c = atlas.byId.get(id);
    if (!c?.sovereign) return;
    setClicked(id);
    const ok = id === q.target;
    onAnswer({ countries: { guesses: [id], target: q.target }, score: ok ? 1 : 0, correct: ok, picked: id, given: name(c), expected: name(atlas.byId.get(q.target)), hints: hintUsed ? 1 : 0, detail: ok ? undefined : t('quiz.youClicked', { name: name(c) }) });
    if (!ok) setTimeout(() => mapRef.current?.flyTo([q.target, id], { maxZoom: 6 }), 200);
  };
  useEffect(() => {
    if (!showTarget) return;
    boxRef.current?.scrollIntoView?.({ block: 'nearest' });
    mapRef.current?.flyTo([q.target], { maxZoom: 6 });
  }, [showTarget, q.target]);
  // After a wrong click, name both countries on the map so the player sees what they clicked
  const labels: MapMarker[] = [];
  // (no click is known when a left quiz is reopened on its last answer)
  if (answered && clicked !== q.target) {
    for (const id of [clicked, q.target]) {
      const c = id ? atlas.byId.get(id) : undefined;
      if (c) labels.push({ id: `lbl-${id}`, lng: c.centroid[0], lat: c.centroid[1], kind: 'dot', color: id === clicked ? 'var(--bad-fill)' : 'var(--good-fill)', label: id === clicked ? t('quiz.youClicked', { name: name(c) }) : name(c) });
    }
  }
  return (
    <div className="space-y-3">
      <div ref={boxRef} className={`overflow-hidden rounded-2xl border border-line ${MAP_H}`}>
        <WorldMap ref={mapRef} layer="plain" quiz marks={marks} markers={labels} onCountryClick={click} focusIds={regionFocus} showLabels={false} />
      </div>
      {practice && !answered && <div className="flex justify-center"><HintButton onClick={() => { setHintUsed(true); const t = atlas.byId.get(q.target)!; mapRef.current?.flyTo(atlas.playable.filter((c) => c.continent === t.continent).map((c) => c.id)); }} used={hintUsed} /></div>}
    </div>
  );
}

// ------------------------------------------------------------------------------------- pinpoint
/**
 * Which physical layers a pinpoint map needs: a quiz map is otherwise bare land and sea, so a lake or river that
 * is asked would simply not be there. All of that kind are drawn, unlabelled, so the map does not give it away.
 */
export function pinLayers(q: MapPointQ): PhysLayers | undefined {
  const m = /^(?:pin|phys):(\w+):/.exec(q.items[0] ?? '');
  const kind = m?.[1];
  if (!kind || kind === 'city') return undefined;
  return { lakes: true, rivers: kind === 'river', ranges: kind === 'range' || kind === 'peak', deserts: kind === 'desert' };
}
export function MapPointQuestion({ q, onAnswer, answered, practice, regionFocus, physGeoms, difficulty }: QProps<MapPointQ>) {
  const tx = useT();
  const [guess, setGuess] = useState<[number, number] | null>(null);
  const [dist, setDist] = useState<number | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  const mapRef = useRef<MapHandle>(null);
  useEffect(() => { setGuess(null); setDist(null); setHintUsed(false); }, [q.id]);
  const confirm = () => {
    if (!guess || answered) return;
    const geom = q.target.featureId ? physGeoms?.get(q.target.featureId) : null;
    const center: [number, number] = [q.target.lng, q.target.lat];
    const { km: d, point } = geom ? nearestPointToGeometry(guess, geom) : { km: distanceKm(guess, center), point: center };
    setDist(d);
    const score = q.dagprik ? pinScore(d) : q.pointScore ? Math.max(pinpointScore(Math.max(0, d - q.tolerance), difficulty), d <= q.tolerance ? 1 : 0) : d <= q.tolerance ? 1 : d <= q.tolerance * 3 ? 0.5 : 0;
    const ok = q.pointScore ? score >= 0.7 : score >= 1;
    onAnswer({ pin: { from: guess, to: point, km: d }, score, correct: ok, given: tx.t('quiz.kmAway', { km: tx.num(Math.round(d)) }), expected: q.target.name, hints: hintUsed ? 1 : 0, points: Math.round(score * 1000), detail: tx.t('quiz.kmAway', { km: tx.num(Math.round(d)) }) });
    // show both the guess and the answer
    setTimeout(() => mapRef.current?.flyToPoints([guess, [q.target.lng, q.target.lat]]), 100);
  };
  const markers: MapMarker[] = [];
  if (guess) markers.push({ lng: guess[0], lat: guess[1], kind: answered ? 'guess' : 'pin' });
  if (answered) markers.push({ lng: q.target.lng, lat: q.target.lat, kind: 'target', label: q.dagprik ? q.title : q.target.name });
  const hintIds = q.focus ?? regionFocus;
  const layers = useMemo(() => pinLayers(q), [q]);
  return (
    <div className="space-y-3">
      <div className={`relative overflow-hidden rounded-2xl border border-line ${MAP_H} ${q.dagprik && answered ? 'dagprik-answered' : ''}`}>
        <WorldMap ref={mapRef} layer="plain" quiz showLabels={false} onMapClick={(ll) => !answered && setGuess(ll)} markers={markers}
          lines={answered && guess ? [{ from: guess, to: [q.target.lng, q.target.lat], dashed: true }] : undefined}
          highlightFeature={answered ? q.target.featureId ?? null : null} physicalOverlay={false} physLayers={layers}
          focusIds={hintUsed ? hintIds : regionFocus} />
        {!answered && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <button type="button" className="btn-primary pointer-events-auto shadow-lift" disabled={!guess} onClick={confirm}><Check className="h-4 w-4" />{guess ? tx.t('quiz.confirmPin') : tx.t('quiz.placePin')}</button>
          </div>
        )}
        {answered && dist != null && (
          <div className="absolute left-3 top-3 rounded-xl bg-navy/90 px-3 py-2 text-sm font-bold text-white shadow-lift">{tx.t('quiz.kmAway', { km: tx.num(Math.round(dist)) })}</div>
        )}
      </div>
      {q.dagprik && answered && (
        <article className="card flex items-start gap-3 p-3.5 sm:gap-4 sm:p-4" data-testid="dagprik-story">
          {q.dagprik.wiki && <WikiImage title={q.dagprik.wiki} className="h-24 w-24 shrink-0 rounded-xl sm:h-32 sm:w-48" alt="" hideCaption fallback={<></>} />}
          <div className="min-w-0 flex-1">
            <h3 className="font-bold">{q.target.name}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{q.dagprik.story}</p>
          </div>
        </article>
      )}
      {practice && !answered && q.hint && (
        <div className="flex items-center justify-center gap-3">
          <HintButton onClick={() => setHintUsed(true)} used={hintUsed} />
          {hintUsed && <span className="text-sm text-muted">{q.hint}</span>}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------- neighbours
export function NeighborsQuestion({ q, onAnswer, answered }: QProps<NeighborsQ>) {
  const atlas = useAtlas();
  const tx = useT();
  const [found, setFound] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => { setFound([]); setWrong([]); setDone(false); }, [q.id]);
  const finish = (f = found, w = wrong) => {
    if (done) return;
    setDone(true);
    const score = neighborScore(f.length, q.answer.length, w.length);
    onAnswer({
      score, correct: f.length === q.answer.length && w.length === 0, hints: 0,
      given: tx.t('quiz.foundOf', { found: f.length, total: q.answer.length }),
      expected: q.answer.map((id) => tx.name(atlas.byId.get(id))).join(', '),
      points: f.length,
      itemScores: Object.fromEntries(q.answer.map((id) => [`loc:${id}`, f.includes(id) ? 1 : 0])),
    });
  };
  const add = (id: string) => {
    if (done || answered || id === q.country || found.includes(id) || wrong.includes(id)) return;
    const c = atlas.byId.get(id);
    if (!c?.sovereign && !q.answer.includes(id)) return;
    if (q.answer.includes(id)) {
      const f = [...found, id];
      setFound(f);
      if (f.length === q.answer.length) finish(f, wrong);
    } else setWrong((w) => [...w, id]);
  };
  const marks: Record<string, CountryMark> = { [q.country]: 'end' }; // distinct (orange) from found neighbours (green)
  found.forEach((id) => (marks[id] = 'correct'));
  wrong.forEach((id) => (marks[id] = 'wrong'));
  if (done) q.answer.filter((id) => !found.includes(id)).forEach((id) => (marks[id] = 'hint'));
  const remaining = q.answer.length - found.length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="chip chip-on">{tx.t('quiz.remaining', { n: remaining })}</span>
          {wrong.length > 0 && <span className="chip text-bad">{tx.t('quiz.wrongN', { n: wrong.length })}</span>}
        </div>
        {!done && <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => finish()}><FlagIcon className="h-4 w-4" />{tx.t('quiz.done')}</button>}
      </div>
      {!done && <div className="mx-auto max-w-md"><CountryInput autoFocus onPick={(c) => add(c.id)} placeholder={tx.t('quiz.typeNeighbor')} exclude={new Set([...found, ...wrong, q.country])} /></div>}
      <div className={`overflow-hidden rounded-2xl border border-line ${MAP_H}`}>
        {/* Not clickable on purpose: tapping the countries next to the highlighted one would give the answers away. */}
        <WorldMap layer="plain" quiz marks={marks} focusIds={[q.country, ...q.answer]} showLabels={false} />
      </div>
      {(found.length > 0 || wrong.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {found.map((id) => <span key={id} className="chip border-good/40 bg-good/10 text-good"><Flag code={atlas.byId.get(id)?.cca2} className="h-3 w-4" />{tx.name(atlas.byId.get(id))}</span>)}
          {wrong.map((id) => <span key={id} className="chip border-bad/40 bg-bad/10 text-bad line-through">{tx.name(atlas.byId.get(id))}</span>)}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------- border challenge
export function BorderQuestion({ q, onAnswer, answered }: QProps<BorderQ>) {
  const atlas = useAtlas();
  const tx = useT();
  const [route, setRoute] = useState<string[]>([q.from]);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => { setRoute([q.from]); setError(null); setInvalid(0); setDone(false); }, [q.id, q.from]);
  const borders = (id: string) => atlas.byId.get(id)?.borders ?? [];
  const finish = (r: string[], gaveUp = false) => {
    setDone(true);
    const valid = !gaveUp && r[r.length - 1] === q.to;
    const score = Math.max(0, routeScore(r.length, q.shortest.length, valid) - invalid * 0.05);
    onAnswer({
      score: Math.round(score * 100) / 100, correct: valid && r.length === q.shortest.length, hints: 0,
      given: valid ? r.map((id) => tx.name(atlas.byId.get(id))).join(' → ') : tx.t('quiz.gaveUp'),
      expected: q.shortest.map((id) => tx.name(atlas.byId.get(id))).join(' → '),
      points: valid ? r.length - 2 : 0,
      detail: valid ? tx.t('quiz.routeLen', { used: r.length - 2, best: q.shortest.length - 2 }) : undefined,
    });
  };
  const add = (id: string) => {
    if (done || answered) return;
    const last = route[route.length - 1];
    if (route.includes(id)) { setError(tx.t('quiz.alreadyInRoute', { country: tx.name(atlas.byId.get(id)) })); return; }
    if (!borders(last).includes(id)) {
      setError(tx.t('quiz.noBorder', { a: tx.name(atlas.byId.get(id)), b: tx.name(atlas.byId.get(last)) }));
      setInvalid((n) => n + 1);
      return;
    }
    setError(null);
    const r = [...route, id];
    setRoute(r);
    if (id === q.to) finish(r);
  };
  const marks: Record<string, CountryMark> = {};
  route.forEach((id) => (marks[id] = 'route'));
  marks[q.from] = 'start';
  marks[q.to] = 'end';
  if (done) q.shortest.slice(1, -1).forEach((id) => { if (!route.includes(id)) marks[id] = 'target'; });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {route.map((id, i) => (
          <span key={id} className="flex items-center gap-2">
            {i > 0 && <ArrowRight className="h-3.5 w-3.5 text-faint" />}
            <span className={`chip ${i === 0 ? 'border-good/40 bg-good/10 text-good' : ''}`}><Flag code={atlas.byId.get(id)?.cca2} className="h-3 w-4" />{tx.name(atlas.byId.get(id))}</span>
          </span>
        ))}
        {!done && <><ArrowRight className="h-3.5 w-3.5 text-faint" /><span className="chip border-dashed">…</span><ArrowRight className="h-3.5 w-3.5 text-faint" /><span className="chip border-warn/50 bg-warn/10 text-warn"><Flag code={atlas.byId.get(q.to)?.cca2} className="h-3 w-4" />{tx.name(atlas.byId.get(q.to))}</span></>}
      </div>
      <div className={`overflow-hidden rounded-2xl border border-line ${MAP_H}`}>
        {/* Not clickable on purpose: countries are typed, tapping them on the map would make the route too easy. */}
        <WorldMap layer="plain" quiz marks={marks} focusIds={q.shortest} focusMaxZoom={6} showLabels={done} />
      </div>
      {error && <div className="rounded-xl bg-bad/10 px-3 py-2 text-sm font-semibold text-bad" role="alert">{error}</div>}
      {!done && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="flex-1"><CountryInput autoFocus onPick={(c) => add(c.id)} placeholder={tx.t('quiz.typeNext')} exclude={new Set(route)} /></div>
          <button type="button" className="btn-secondary" onClick={() => route.length > 1 && setRoute(route.slice(0, -1))} disabled={route.length <= 1}><Undo2 className="h-4 w-4" />{tx.t('quiz.undo')}</button>
          <button type="button" className="btn-ghost" onClick={() => finish(route, true)}>{tx.t('quiz.giveUp')}</button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------- mystery country
export function MysteryQuestion({ q, onAnswer, answered }: QProps<MysteryQ>) {
  const atlas = useAtlas();
  const tx = useT();
  const [shown, setShown] = useState(1);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => { setShown(1); setGuesses([]); setDone(false); }, [q.id]);
  const target = atlas.byId.get(q.country)!;
  const end = (solved: boolean, used: number, tried = guesses) => {
    setDone(true);
    setShown(q.clues.length);
    const score = mysteryScore(used, q.clues.length, solved);
    onAnswer({ score, correct: solved && score >= 0.5, hints: 0, given: tried.length ? tx.name(atlas.byId.get(tried[tried.length - 1])) : '—', expected: tx.name(target), points: solved ? q.clues.length - used + 1 : 0, detail: solved ? tx.t('quiz.cluesUsed', { n: used }) : undefined });
  };
  const guess = (c: Country) => {
    if (done || answered) return;
    const tried = [...guesses, c.id];
    setGuesses(tried);
    if (c.id === q.country) end(true, shown, tried);
    else if (shown >= q.clues.length) end(false, shown, tried);
    else setShown((s) => s + 1);
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <ol className="space-y-2">
        {q.clues.map((c, i) => (
          <motion.li key={c.label} initial={false} animate={{ opacity: i < shown ? 1 : 0.45 }} className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 ${i < shown ? 'border-line bg-surface' : 'border-dashed border-line bg-raised'}`}>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-raised font-mono text-xs font-bold text-muted">{i + 1}</span>
            <span className="label w-28 shrink-0 sm:w-32">{c.label}</span>
            <span className="text-sm font-semibold">{i < shown ? c.value : '•••'}</span>
          </motion.li>
        ))}
      </ol>
      <div className="space-y-3">
        {!done && (
          <>
            <CountryInput onPick={guess} autoFocus placeholder={tx.t('quiz.guessCountry')} exclude={new Set(guesses)} />
            <button type="button" className="btn-secondary w-full" disabled={shown >= q.clues.length} onClick={() => setShown((s) => Math.min(q.clues.length, s + 1))}><Eye className="h-4 w-4" />{tx.t('quiz.nextClue')}</button>
            <button type="button" className="btn-ghost w-full" onClick={() => end(false, shown)}>{tx.t('quiz.giveUp')}</button>
          </>
        )}
        {guesses.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {guesses.map((id) => <span key={id} className={`chip ${id === q.country ? 'border-good/40 bg-good/10 text-good' : 'border-bad/40 bg-bad/10 text-bad'}`}>{tx.name(atlas.byId.get(id))}</span>)}
          </div>
        )}
        {done && (
          <div className={`overflow-hidden rounded-2xl border border-line h-64`}>
            <WorldMap layer="plain" quiz marks={{ [q.country]: 'correct' }} focusIds={[q.country, ...target.borders]} showLabels={false} />
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------- ranking (drag & drop)
export function OrderQuestion({ q, onAnswer, answered }: QProps<OrderQ>) {
  const atlas = useAtlas();
  const tx = useT();
  const [order, setOrder] = useState(q.ids);
  useEffect(() => setOrder(q.ids), [q.id, q.ids]);
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= order.length || answered) return;
    const o = order.slice();
    [o[i], o[j]] = [o[j], o[i]];
    setOrder(o);
  };
  const submit = () => {
    const s = Math.round(orderScore(order, q.correct) * 100) / 100;
    onAnswer({ score: s, correct: s >= 0.999, hints: 0, given: order.map((id) => tx.name(atlas.byId.get(id))).join(' › '), expected: q.correct.map((id) => tx.name(atlas.byId.get(id))).join(' › '), points: Math.round(s * 100) });
  };
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-faint"><span>{tx.t(`rank.top.${q.metric}` as never)}</span></div>
      <Reorder.Group axis="y" values={order} onReorder={answered ? () => {} : setOrder} className="space-y-2">
        {order.map((id, i) => {
          const c = atlas.byId.get(id)!;
          const right = answered && q.correct[i] === id;
          return (
            <Reorder.Item key={id} value={id} dragListener={!answered}
              className={`flex touch-none items-center gap-3 rounded-2xl border-2 bg-surface px-3 py-2.5 shadow-sm ${answered ? (right ? 'border-good/70' : 'border-bad/60') : 'cursor-grab border-line active:cursor-grabbing'}`}>
              <GripVertical className="h-4 w-4 shrink-0 text-faint" />
              <span className="font-mono text-xs font-bold text-muted">{i + 1}</span>
              <Flag code={c.cca2} className="h-5 w-7" />
              <span className="flex-1 font-semibold">{tx.name(c)}</span>
              {answered ? (
                <span className="text-right text-xs font-bold text-muted">{fmtMetric(tx, q.metric, q.values[id])}<br /><span className={right ? 'text-good' : 'text-bad'}>#{q.correct.indexOf(id) + 1}</span></span>
              ) : (
                <span className="flex flex-col">
                  <button type="button" className="rounded p-0.5 hover:bg-raised" onClick={() => move(i, -1)} aria-label={tx.t('quiz.moveUp')}><ChevronUp className="h-4 w-4" /></button>
                  <button type="button" className="rounded p-0.5 hover:bg-raised" onClick={() => move(i, 1)} aria-label={tx.t('quiz.moveDown')}><ChevronDown className="h-4 w-4" /></button>
                </span>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-faint"><span>{tx.t(`rank.bottom.${q.metric}` as never)}</span></div>
      {!answered && <button type="button" className="btn-primary w-full" onClick={submit}><Check className="h-4 w-4" />{tx.t('quiz.check')}</button>}
    </div>
  );
}

// ------------------------------------------------------------------------------------- matching
export function MatchQuestion({ q, onAnswer, answered }: QProps<MatchQ>) {
  const tx = useT();
  const right = useMemo(() => q.pairs.map((p) => p.id).sort(() => Math.random() - 0.5), [q.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [left, setLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => { setLeft(null); setMatched([]); setMistakes(0); }, [q.id]);
  const pickRight = (id: string) => {
    if (!left || answered) return;
    if (id === left) {
      const m = [...matched, id];
      setMatched(m);
      setLeft(null);
      if (m.length === q.pairs.length) {
        const score = Math.max(0, Math.round((q.pairs.length / (q.pairs.length + mistakes * 0.6)) * 100) / 100);
        onAnswer({ score, correct: mistakes === 0, hints: 0, given: tx.t('quiz.mistakesN', { n: mistakes }), expected: q.pairs.some((p) => p.flag) ? '' : q.pairs.map((p) => `${p.left} – ${p.right}`).join(', '), points: q.pairs.length - mistakes, itemScores: Object.fromEntries(q.pairs.map((p) => [`${q.skill}:${p.id}`, mistakes === 0 ? 1 : 0.6])) });
      }
    } else {
      setMistakes((n) => n + 1);
      setFlash(id);
      setTimeout(() => setFlash(null), 450);
    }
  };
  const byId = new Map(q.pairs.map((p) => [p.id, p]));
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5">
      <div className="space-y-2">
        {q.pairs.map((p, i) => {
          const done = matched.includes(p.id);
          return <button key={p.id} type="button" disabled={done || answered} onClick={() => setLeft(p.id)} className={`w-full rounded-xl border-2 px-3 py-3 text-left text-sm font-semibold transition ${done ? 'border-good/50 bg-good/10 text-good' : left === p.id ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-accent/50'} ${p.flag ? 'match-flag-tile grid !min-h-[60px] place-items-center !py-1.5' : ''}`} aria-pressed={left === p.id}>{p.flag ? <Flag code={p.flag} className="h-11 w-16" alt={done ? p.left : tx.t('quiz.flagOption', { n: i + 1 })} /> : p.left}</button>;
        })}
      </div>
      <div className="space-y-2">
        {right.map((id) => {
          const done = matched.includes(id);
          return <motion.button key={id} type="button" disabled={done || answered} onClick={() => pickRight(id)} animate={flash === id ? { x: [0, -5, 5, 0] } : {}} className={`w-full rounded-xl border-2 px-3 py-3 text-left text-sm font-semibold transition ${done ? 'border-good/50 bg-good/10 text-good' : flash === id ? 'border-bad bg-bad/10' : 'border-line bg-surface hover:border-accent/50'} ${!left && !done ? 'opacity-70' : ''} ${byId.get(id)!.flag ? '!min-h-[60px]' : ''}`}>{byId.get(id)!.right}</motion.button>;
        })}
      </div>
      <p className="col-span-2 text-center text-xs text-muted">{tx.t(q.skill === 'flag' ? 'quiz.matchHelpFlags' : 'quiz.matchHelp')}</p>
    </div>
  );
}

/** The story of a place, shown after the answer: its name, a fact and a photo when we have one. */
export function StoryCard({ story }: { story: NonNullable<Question['story']> }) {
  return (
    <article className="quiz-story card mx-auto mt-4 flex max-w-2xl items-start gap-3 p-3.5 sm:gap-4 sm:p-4" data-testid="quiz-story">
      {story.wiki && <WikiImage title={story.wiki} className="h-24 w-24 shrink-0 rounded-xl sm:h-32 sm:w-48" alt="" hideCaption fallback={<></>} />}
      <div className="min-w-0 flex-1">
        <h3 className="font-bold leading-tight">{story.name}</h3>
        <p className="text-xs font-semibold text-muted">{story.place}</p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{story.text}</p>
      </div>
    </article>
  );
}

export function QuestionView(props: QProps<Question>) {
  const { q } = props;
  switch (q.kind) {
    case 'hot-cold': return <HotColdQuestion key={q.id} {...(props as QProps<HotColdQ>)} />;
    case 'hop': return <HopQuestion key={q.id} {...(props as QProps<HopQ>)} />;
    case 'estimate': return <EstimateQuestion key={q.id} {...(props as QProps<EstimateQ>)} />;
    case 'choice': return <ChoiceQuestion {...(props as QProps<ChoiceQ>)} />;
    case 'type': return <TypeQuestion {...(props as QProps<TypeQ>)} />;
    case 'map-click': return <MapClickQuestion {...(props as QProps<MapClickQ>)} />;
    case 'map-point': return q.photo ? <PhotoPinQuestion key={q.id} {...(props as QProps<MapPointQ>)} /> : <MapPointQuestion {...(props as QProps<MapPointQ>)} />;
    case 'neighbors': return <NeighborsQuestion {...(props as QProps<NeighborsQ>)} />;
    case 'border': return <BorderQuestion {...(props as QProps<BorderQ>)} />;
    case 'mystery': return <MysteryQuestion {...(props as QProps<MysteryQ>)} />;
    case 'order': return <OrderQuestion {...(props as QProps<OrderQ>)} />;
    case 'match': return <MatchQuestion {...(props as QProps<MatchQ>)} />;
  }
}
