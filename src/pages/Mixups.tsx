import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, ArrowRight, Check, Lightbulb, Play, RotateCcw, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { TRICKS } from '@/data/tricks';
import { useT, type T } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGameScreen } from '@/hooks/useGameScreen';
import { randomRng } from '@/lib/random';
import { sfx } from '@/lib/sound';
import { PAIR_PASS, directionOf, ownNeighbours, pairItem, pairOf, pairRound, pairXp, trickFor, type PairQuestion } from '@/lib/mixups';
import { Flag, Silhouette } from '@/components/map/Silhouette';
import { WorldMap, type CountryMark } from '@/components/map/WorldMap';
import { mixupUrl, useMixups } from '@/components/quiz/MixupHint';
import { checkAchievements } from '@/components/quiz/rewards';
import { BackButton, Confetti, PageHeader, ProgressBar } from '@/components/ui';

const CLASSICS_SHOWN = 6;

export default function MixupsPage() {
  const atlas = useAtlas();
  const [params] = useSearchParams();
  const pair = pairOf(atlas, params.get('pair'));
  // canonical key, also when the link had the two the other way round
  const key = pair ? pair.map((c) => c.id).sort().join('~') : null;
  return key ? <PairView key={key} id={key} /> : <Overview />;
}

// ------------------------------------------------------------------------------------- overview
function PairLink({ id, sub }: { id: string; sub?: string }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const [a, b] = pairOf(atlas, id)!;
  return (
    <Link to={mixupUrl(id)} state={{ overview: true }} className="card group flex items-center gap-3 p-3.5 transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift" data-testid={`pair-${id}`}>
      <span className="flex shrink-0 items-center gap-1"><Flag code={a.cca2} className="h-6 w-9 rounded" /><Flag code={b.cca2} className="h-6 w-9 rounded" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{t('mix.and', { a: name(a), b: name(b) })}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-1" />
    </Link>
  );
}

function Overview() {
  const atlas = useAtlas();
  const { t } = useT();
  const { open, solved } = useMixups();
  const [all, setAll] = useState(false);
  const classics = useMemo(() => {
    const mine = new Set([...open, ...solved].map((m) => m.key));
    return Object.keys(TRICKS).filter((k) => !mine.has(k) && pairOf(atlas, k));
  }, [atlas, open, solved]);
  const grid = 'grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3';
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={t('nav.quizzes')} title={t('mix.title')} subtitle={t('mix.subtitle')} icon={<ArrowLeftRight className="h-6 w-6" />} />
      <section data-testid="mixups-open">
        <h2 className="h-display mb-3 text-xl">{t('mix.yours')}</h2>
        {open.length ? (
          <div className={grid}>{open.map((m) => <PairLink key={m.key} id={m.key} sub={`${m.n === 1 ? t('mix.once') : t('mix.times', { n: m.n })}${m.s ? ` · ${t(`skill.${m.s}`)}` : ''}`} />)}</div>
        ) : <p className="card card-pad text-sm text-muted">{t('mix.yoursEmpty')}</p>}
      </section>
      {classics.length > 0 && (
        <section data-testid="mixups-classics">
          <h2 className="h-display text-xl">{t('mix.classics')}</h2>
          <p className="mb-3 text-sm text-muted">{t('mix.classicsText')}</p>
          <div className={grid}>{(all ? classics : classics.slice(0, CLASSICS_SHOWN)).map((k) => <PairLink key={k} id={k} />)}</div>
          {!all && classics.length > CLASSICS_SHOWN && <button type="button" className="btn-secondary mt-3" onClick={() => setAll(true)}>{t('mix.more')}</button>}
        </section>
      )}
      {solved.length > 0 && (
        <section data-testid="mixups-solved">
          <h2 className="h-display mb-3 flex items-center gap-2 text-xl"><Check className="h-5 w-5 text-good" />{t('mix.solved')}</h2>
          <div className={grid}>{solved.map((m) => <PairLink key={m.key} id={m.key} />)}</div>
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------- one pair
/** What sets the two apart, from the data: where they lie and which neighbour only one of them has. */
function differences(tx: T, a: Country, b: Country, byId: (id: string) => Country | undefined): string[] {
  const { t, name } = tx;
  const dir = directionOf(a, b);
  const out = [dir ? t('mix.dir', { a: name(a), b: name(b), dir: t(`dir.${dir}`) }) : t('mix.continents', { a: name(a), b: name(b), ca: tx.continent(a.continent), cb: tx.continent(b.continent) })];
  for (const [x, y] of [[a, b], [b, a]]) {
    const own = ownNeighbours(x, y).map((id) => name(byId(id))).filter(Boolean).slice(0, 3);
    if (own.length) { out.push(t('mix.onlyA', { a: name(x), list: own.length > 1 ? t('mix.and', { a: own.slice(0, -1).join(', '), b: own[own.length - 1] }) : own[0] })); break; }
  }
  return out;
}

function TrickCard({ id }: { id: string }) {
  const atlas = useAtlas();
  const tx = useT();
  const [a, b] = pairOf(atlas, id)!;
  const trick = trickFor(id, tx.lang);
  return (
    <div className="flex gap-3 rounded-2xl border border-sand/40 bg-sand/10 p-4" data-testid="pair-trick">
      <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-sand" />
      <div className="min-w-0">
        <div className="label">{tx.t(trick ? 'mix.trick' : 'mix.difference')}</div>
        <p className="mt-1 font-semibold leading-relaxed">{trick ?? differences(tx, a, b, (x) => atlas.byId.get(x)).join(' ')}</p>
      </div>
    </div>
  );
}

function PairView({ id }: { id: string }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const navigate = useNavigate();
  const { state } = useLocation();
  const fromOverview = !!(state as { overview?: boolean } | null)?.overview;
  const { open } = useMixups();
  const [round, setRound] = useState(0);
  const pair = pairOf(atlas, id)!;
  const skill = useProgress((s) => s.mixups?.[id]?.s);
  const next = open.find((m) => m.key !== id)?.key;
  if (round) {
    return <PairRound key={round} id={id} questions={() => pairRound(atlas, id, randomRng(), skill)} onExit={() => setRound(0)} onAgain={() => setRound((n) => n + 1)}
      onNext={next ? () => navigate(mixupUrl(next), { replace: true, state }) : undefined} />;
  }
  const neighbours = (c: Country) => c.borders.map((x) => name(atlas.byId.get(x))).filter(Boolean).join(', ') || t('mix.noNeighbours');
  const rows: [string, string, string][] = ([
    [t('mix.capital'), tx.capitals(pair[0]), tx.capitals(pair[1])],
    [t('mix.continent'), tx.continent(pair[0].continent), tx.continent(pair[1].continent)],
    [t('mix.neighbours'), neighbours(pair[0]), neighbours(pair[1])],
    [t('mix.area'), tx.km2(pair[0].area), tx.km2(pair[1].area)],
    [t('mix.people'), tx.people(pair[0].population?.value), tx.people(pair[1].population?.value)],
  ] as [string, string, string][]).filter(([, x, y]) => x !== y);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <BackButton />
        {!fromOverview && <Link to="/mixups" replace className="btn-ghost">{t('mix.allPairs')}</Link>}
      </div>
      <h1 className="h-display text-3xl">{t('mix.and', { a: name(pair[0]), b: name(pair[1]) })}</h1>
      <TrickCard id={id} />
      <button type="button" className="btn-primary w-full" onClick={() => setRound(1)} data-testid="pair-start"><Play className="h-4 w-4" />{t('mix.practise')}</button>
      <div className="card overflow-hidden" data-testid="pair-compare">
        <div className="grid grid-cols-2 divide-x divide-line">
          {pair.map((c, i) => (
            <div key={c.id} className="min-w-0 p-4 text-center">
              <Flag code={c.cca2} className="mx-auto h-16 w-24 rounded-md shadow-card" />
              <div className={`mt-3 font-display text-lg font-semibold leading-tight [overflow-wrap:anywhere] ${TONE[i]}`}>{name(c)}</div>
              <div className={`mx-auto mt-2 h-28 w-28 ${TONE[i]}`}><Silhouette id={c.id} size={112} title={name(c)} /></div>
            </div>
          ))}
        </div>
        <dl>
          {rows.map(([label, x, y]) => (
            <div key={label} className="border-t border-line px-4 py-2.5">
              <dt className="label text-center">{label}</dt>
              <div className="mt-1 grid grid-cols-2 gap-4 text-center text-sm font-semibold">
                <dd className="min-w-0 [overflow-wrap:anywhere]">{x}</dd><dd className="min-w-0 [overflow-wrap:anywhere]">{y}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
      <div className="h-[280px] overflow-hidden rounded-2xl border border-line sm:h-[340px]">
        <WorldMap layer="plain" fills={{ [pair[0].id]: FILL[0], [pair[1].id]: FILL[1] }} focusIds={pair.map((c) => c.id)} focusMaxZoom={10} showLabels={false}
          markers={pair.map((c, i) => ({ lng: c.centroid[0], lat: c.centroid[1], kind: 'dot' as const, label: name(c), color: FILL[i] }))} ariaLabel={t('mix.and', { a: name(pair[0]), b: name(pair[1]) })} />
      </div>
    </div>
  );
}
/** One colour per country, the same on the outline and on the map. */
const TONE = ['text-accent', 'text-warn'];
const FILL = ['rgb(var(--accent))', 'rgb(var(--warn))'];

// ------------------------------------------------------------------------------------- practice round
function PairRound({ id, questions, onExit, onAgain, onNext }: { id: string; questions: () => PairQuestion[]; onExit: () => void; onAgain: () => void; onNext?: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const pair = pairOf(atlas, id)!;
  const [qs] = useState(questions);
  const [i, setI] = useState(0);
  const [given, setGiven] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const lock = useRef(false);
  const start = useRef(Date.now());
  const done = i >= qs.length;
  useGameScreen(!done, i);
  useBackHandler(onExit);
  useEffect(() => { start.current = Date.now(); lock.current = false; }, [i]);
  const passed = score >= PAIR_PASS;

  if (done) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Confetti show={passed} />
        <div className="card card-pad text-center" data-testid="pair-result">
          <div className="flex justify-center gap-2">{pair.map((c) => <Flag key={c.id} code={c.cca2} className="h-10 w-14 rounded-md shadow-card" />)}</div>
          <h2 className="h-display mt-4 text-2xl">{t(passed ? 'mix.passed' : 'mix.failed')}</h2>
          <div className="mt-1 font-semibold">{t('mix.score', { n: score, total: qs.length })} <span className="text-accent">+{pairXp(score)} XP</span></div>
          <p className="mt-2 text-sm text-muted">{passed ? t('mix.passedText', { a: name(pair[0]), b: name(pair[1]) }) : t('mix.failedText', { pass: PAIR_PASS, total: qs.length })}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-secondary" onClick={onExit}>{t('common.back')}</button>
            <button type="button" className={passed && onNext ? 'btn-secondary' : 'btn-primary'} onClick={onAgain}><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>
            {passed && onNext && <button type="button" className="btn-primary" onClick={onNext} data-testid="pair-next">{t('mix.nextPair')}<ArrowRight className="h-4 w-4" /></button>}
          </div>
        </div>
        {!passed && <TrickCard id={id} />}
      </div>
    );
  }

  const q = qs[i];
  const right = atlas.byId.get(q.answer)!;
  const last = i === qs.length - 1;
  const answer = (c: string) => {
    if (lock.current) return;
    lock.current = true;
    setGiven(c);
    const ok = c === q.answer;
    const st = useProgress.getState();
    const item = pairItem(q);
    // with two choices a right answer proves less, so it counts like an answer with a hint
    if (item) st.recordAnswer(item, { score: ok ? 1 : 0, ms: Date.now() - start.current, hints: 1 });
    if (ok) sfx.correct(); else sfx.wrong();
    const total = score + (ok ? 1 : 0);
    setScore(total);
    if (last) {
      st.addGameResult(pairXp(total), { 'mixups:rounds': 1, ...(total === qs.length ? { 'mixups:perfect': 1 } : {}) });
      if (total >= PAIR_PASS) st.passMixup(atlas, id);
      checkAchievements(atlas);
    }
  };
  const next = () => { setGiven(null); setI((n) => n + 1); if (last) sfx.finish(); };
  const title = t(`mix.q.${q.kind}`, { country: name(q.kind === 'neighbour' ? atlas.byId.get(q.via!) : right), capital: tx.capital(right.capitals[0]) });
  const ids = pair.map((c) => c.id);
  const marks: Record<string, CountryMark> = {};
  if (q.kind === 'map') marks[q.answer] = 'target';
  if (q.kind === 'find') for (const x of ids) marks[x] = !given ? 'target' : x === q.answer ? 'correct' : given === x ? 'wrong' : 'target';
  const flags = q.kind === 'which-flag';
  return (
    <div className="mx-auto max-w-2xl" data-testid="pair-round" data-kind={q.kind}>
      <div className="mb-4 flex items-center gap-3">
        <button type="button" className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={onExit} aria-label={t('quiz.stop')}><X className="h-5 w-5" /></button>
        <div className="flex-1"><ProgressBar value={i / qs.length} label={t('quiz.progress')} /></div>
        <span className="chip tabular-nums">{i + 1}/{qs.length}</span>
      </div>
      <h2 className="h-display mb-5 text-center text-2xl leading-tight sm:text-3xl">{title}</h2>
      {q.kind === 'flag' && <Flag code={right.cca2} className="mx-auto mb-5 h-32 w-48 rounded-md shadow-card" />}
      {q.kind === 'shape' && <div className="mx-auto mb-5 h-48 w-48 text-ink"><Silhouette id={right.id} size={200} /></div>}
      {(q.kind === 'map' || q.kind === 'find') && (
        <div className="mb-5 h-[300px] overflow-hidden rounded-2xl border border-line sm:h-[380px]">
          <WorldMap layer="plain" quiz marks={marks} focusIds={ids} focusMaxZoom={10} showLabels={false}
            onCountryClick={q.kind === 'find' ? (c) => { if (ids.includes(c)) answer(c); } : undefined} />
        </div>
      )}
      {q.kind === 'find' ? !given && <p className="text-center text-sm text-muted">{t('mix.findHint')}</p> : (
        <div className="grid grid-cols-2 gap-3">
          {pair.map((c) => {
            const ok = given && c.id === q.answer, wrong = given === c.id && !ok;
            return (
              <button key={c.id} type="button" disabled={!!given} onClick={() => answer(c.id)} data-testid={`pick-${c.id}`} aria-label={flags && !given ? t('quiz.flagOption', { n: pair.indexOf(c) + 1 }) : undefined}
                className={`card flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-2 p-4 text-center font-semibold transition ${ok ? 'border-good bg-good/15' : wrong ? 'border-bad bg-bad/10' : 'hover:border-accent/50'}`}>
                {flags && <Flag code={c.cca2} className="h-20 w-28 rounded-md shadow-card" />}
                {(!flags || given) && <span className="[overflow-wrap:anywhere]">{name(c)}</span>}
              </button>
            );
          })}
        </div>
      )}
      {given && (
        <div className="mt-5 space-y-4" role="status">
          <div className={`text-center font-bold ${given === q.answer ? 'text-good' : 'text-bad'}`}>{given === q.answer ? t('quiz.correct') : `${t('quiz.wrong')}. ${t('quiz.answerWas', { answer: name(right) })}`}</div>
          {given !== q.answer && <TrickCard id={id} />}
          <div className="flex justify-end"><button type="button" className="btn-primary" onClick={next} autoFocus data-testid="pair-continue">{t(last ? 'quiz.results' : 'quiz.next')}<ArrowRight className="h-4 w-4" /></button></div>
        </div>
      )}
    </div>
  );
}
