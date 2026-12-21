import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Clock3, Moon, Play, RotateCcw, Sun, Sunrise, Sunset, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { PageHeader, ProgressBar } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { Globe } from '@/components/map/Globe';
import type { MapMarker } from '@/components/map/WorldMap';
import { clockPlaces, clockQuiz, clockXp, fmtClock, localMinutes, sunAltitude, sunPhase, sunRising, type ClockPlace, type ClockQ, type SunPhase } from '@/lib/clock';
import { randomRng } from '@/lib/random';
import { zoneOffsetMinutes } from '@/lib/geo';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';
import { useBackHandler } from '@/hooks/useBackHandler';

const FEATURED = ['NLD', 'GBR', 'USA', 'MEX', 'BRA', 'ZAF', 'EGY', 'ARE', 'IND', 'CHN', 'JPN', 'AUS', 'NZL'];

/** The current time, ticking every second (aligned to the full second). */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const tick = () => { const d = new Date(); setNow(d); id = setTimeout(tick, 1000 - d.getMilliseconds() + 5); };
    id = setTimeout(tick, 1000 - new Date().getMilliseconds() + 5);
    return () => clearTimeout(id);
  }, []);
  return now;
}
const pad2 = (n: number) => String(n).padStart(2, '0');

const PhaseIcon = ({ p, className = 'h-4 w-4' }: { p: SunPhase; className?: string }) =>
  p === 'day' ? <Sun className={`${className} text-warn`} /> : p === 'twilight' ? <Sunset className={`${className} text-orange-400`} /> : <Moon className={`${className} text-sky-400`} />;

export default function ClockPage() {
  const [quiz, setQuiz] = useState(0);
  useBackHandler(!!quiz && (() => setQuiz(0)));
  if (quiz) return <ClockQuiz key={quiz} onExit={() => setQuiz(0)} onRestart={() => setQuiz((n) => n + 1)} />;
  return <ClockOverview onQuiz={() => setQuiz(1)} />;
}

function ClockOverview({ onQuiz }: { onQuiz: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, capital } = tx;
  const now = useNow();
  // the sun moves slowly: sunrise/sunset lists and the globe follow the minute, the clocks the second
  const minuteKey = Math.floor(now.getTime() / 60000);
  const slow = useMemo(() => new Date(minuteKey * 60000), [minuteKey]);
  const secs = pad2(now.getSeconds());
  const places = useMemo(() => clockPlaces(atlas), [atlas]);
  const featured = useMemo(() => FEATURED.map((id) => places.find((p) => p.c.id === id)).filter(Boolean) as ClockPlace[], [places]);
  const myOffset = -now.getTimezoneOffset();
  // capitals where the sun is just coming up or going down (within ~4° of the horizon)
  const edge = useMemo(() => places.slice(0, 150).map((p) => ({ p, alt: sunAltitude(p.lat, p.lng, slow) })).filter((x) => Math.abs(x.alt + 0.833) < 4), [places, slow]);
  const sunrise = useMemo(() => edge.filter((x) => sunRising(x.p.lat, x.p.lng, slow)).slice(0, 6), [edge, slow]);
  const sunset = useMemo(() => edge.filter((x) => !sunRising(x.p.lat, x.p.lng, slow)).slice(0, 6), [edge, slow]);
  const dayShare = useMemo(() => Math.round((places.filter((p) => sunPhase(p.lat, p.lng, slow) === 'day').length / places.length) * 100), [places, slow]);
  const markers: MapMarker[] = useMemo(() => featured.map((p) => ({ lng: p.lng, lat: p.lat, kind: 'capital', color: sunPhase(p.lat, p.lng, slow) === 'day' ? '#f0b84d' : '#5b8def' })), [featured, slow]);
  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('clock.title')} subtitle={t('clock.subtitle')} icon={<Clock3 className="h-6 w-6" />}
        actions={<button className="btn-primary" onClick={onQuiz} data-testid="clock-quiz"><Play className="h-4 w-4" />{t('clock.quiz')}</button>} />
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="card overflow-hidden">
          <div className="aspect-square max-h-[520px] w-full"><Globe dayNight autoRotate markers={markers} ariaLabel={t('clock.globe')} /></div>
          <p className="border-t border-line p-3 text-sm text-muted">{t('clock.dayShare', { pct: dayShare })}</p>
        </div>
        <div className="space-y-4">
          <div className="card p-4">
            <div className="label mb-2">{t('clock.clocks')}</div>
            <ul className="divide-y divide-line" data-testid="clock-list">
              {featured.map((p) => {
                const lm = localMinutes(p.zone, now);
                const off = zoneOffsetMinutes(p.zone, now);
                const diff = off == null ? 0 : Math.round((off - myOffset) / 30) / 2;
                const ph = sunPhase(p.lat, p.lng, slow);
                return (
                  <li key={p.c.id} className="flex items-center gap-2.5 py-2">
                    <Flag code={p.c.cca2} className="h-3.5 w-5 shrink-0" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{capital(p.c.capitals[0])}</span><span className="text-[11px] text-muted">{name(p.c)}{diff ? ` · ${diff > 0 ? '+' : ''}${tx.num1(diff)} ${t('clock.hours')}` : ` · ${t('clock.sameTime')}`}</span></span>
                    <PhaseIcon p={ph} />
                    <span className="w-[4.5rem] text-right font-mono text-sm font-semibold tabular-nums" data-testid="clock-time">{lm ? <>{fmtClock(lm.min)}<span className="text-muted">:{secs}</span></> : '—'}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SunList icon={<Sunrise className="h-4 w-4 text-warn" />} title={t('clock.sunrise')} list={sunrise.map((x) => x.p)} empty={t('clock.none')} />
            <SunList icon={<Sunset className="h-4 w-4 text-orange-400" />} title={t('clock.sunset')} list={sunset.map((x) => x.p)} empty={t('clock.none')} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SunList({ icon, title, list, empty }: { icon: React.ReactNode; title: string; list: ClockPlace[]; empty: string }) {
  const { capital } = useT();
  return (
    <div className="card p-4">
      <div className="label mb-2 flex items-center gap-1.5">{icon}{title}</div>
      {list.length ? (
        <ul className="space-y-1.5 text-sm">
          {list.map((p) => <li key={p.c.id} className="flex items-center gap-2"><Flag code={p.c.cca2} className="h-3 w-4 rounded-sm" />{capital(p.c.capitals[0])}</li>)}
        </ul>
      ) : <p className="text-sm text-muted">{empty}</p>}
    </div>
  );
}

function ClockQuiz({ onExit, onRestart }: { onExit: () => void; onRestart: () => void }) {
  const atlas = useAtlas();
  const { t, name, capital } = useT();
  const [qs] = useState<ClockQ[]>(() => clockQuiz(atlas, randomRng()));
  const [i, setI] = useState(0);
  const [given, setGiven] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const addGame = useProgress((s) => s.addGameResult);
  const setRecord = useProgress((s) => s.setRecord);
  const done = i >= qs.length;
  useGameScreen(!done, i);
  const q = qs[i];

  const answer = (v: string) => {
    if (given) return;
    setGiven(v);
    const ok = v === q.answer;
    if (ok) { setScore((s) => s + 1); sfx.correct(); } else sfx.wrong();
    if (i === qs.length - 1) {
      const correct = score + (ok ? 1 : 0);
      addGame(clockXp(correct, qs.length), { 'clock:quiz': 1, ...(correct === qs.length ? { 'clock:perfect': 1 } : {}) });
      setRecord('clock:best', correct);
      checkAchievements(atlas);
    }
  };
  const next = () => { setGiven(null); setI((n) => n + 1); if (i === qs.length - 1) sfx.finish(); };

  if (done) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="card card-pad text-center" data-testid="clock-result">
          <Clock3 className="mx-auto h-10 w-10 text-accent" />
          <h2 className="h-display mt-3 text-2xl">{t('clock.result', { n: score, total: qs.length })}</h2>
          <div className="mt-1 font-semibold text-accent">+{clockXp(score, qs.length)} XP</div>
          <div className="mt-5 flex justify-center gap-2">
            <button className="btn-secondary" onClick={onExit}>{t('common.back')}</button>
            <button className="btn-primary" onClick={onRestart}><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>
          </div>
        </div>
      </div>
    );
  }

  const title = q.kind === 'time' ? t('clock.qTime', { city: capital(q.place.c.capitals[0]), country: name(q.place.c) })
    : q.kind === 'sun' ? t('clock.qSun', { city: capital(q.place.c.capitals[0]), country: name(q.place.c) }) : t('clock.qLatest');
  const options: { v: string; label: React.ReactNode }[] = q.kind === 'time' ? q.options.map((o) => ({ v: o, label: <span className="font-mono text-lg">{o}</span> }))
    : q.kind === 'sun' ? q.options.map((o) => ({ v: o, label: <span className="flex items-center gap-2"><PhaseIcon p={o} />{t(`clock.${o}`)}</span> }))
      : q.places.map((p) => ({ v: p.c.id, label: <span className="flex items-center gap-2"><Flag code={p.c.cca2} className="h-4 w-6 rounded-sm" />{capital(p.c.capitals[0])}</span> }));
  const reveal = (v: string) => {
    if (q.kind !== 'latest') return null;
    const p = q.places.find((x) => x.c.id === v)!;
    const lm = localMinutes(p.zone, new Date());
    return lm ? <span className="ml-auto font-mono text-sm text-muted">{fmtClock(lm.min)}{lm.day ? ` (${lm.day > 0 ? '+1' : '−1'})` : ''}</span> : null;
  };
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center gap-3">
        <button className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={onExit} aria-label={t('quiz.stop')}><X className="h-5 w-5" /></button>
        <div className="flex-1"><ProgressBar value={i / qs.length} label={t('quiz.progress')} /></div>
        <span className="chip tabular-nums">{i + 1}/{qs.length}</span>
      </div>
      <h2 className="h-display mb-5 text-center text-2xl leading-tight sm:text-3xl">{title}</h2>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {options.map((o) => {
          const right = given && o.v === q.answer, wrong = given === o.v && o.v !== q.answer;
          return (
            <button key={o.v} type="button" disabled={!!given} onClick={() => answer(o.v)}
              className={`card flex items-center gap-2 p-4 text-left font-semibold transition ${right ? 'border-good bg-good/15' : wrong ? 'border-bad bg-bad/10' : 'hover:border-accent/50'}`}>
              {o.label}{given && reveal(o.v)}{right && <Check className="ml-auto h-5 w-5 text-good" />}
            </button>
          );
        })}
      </div>
      {given && (
        <div className="mt-5 flex justify-end">
          <button className="btn-primary" onClick={next} autoFocus data-testid="clock-next">{i === qs.length - 1 ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
