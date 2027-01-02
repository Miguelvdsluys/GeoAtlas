import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Banknote, BookOpen, CalendarDays, Check, ChevronDown, Clock, ExternalLink, GraduationCap, HelpCircle, Languages, Lock, Luggage, PhoneCall, Plane, Plug, RotateCcw, Route, Sparkles, Thermometer, Trash2, X, type LucideIcon } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useGoBack } from '@/hooks/useGoBack';
import { useToday } from '@/hooks/useToday';
import { BackButton, Confetti, Modal, PageHeader, ProgressBar } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WikiImage } from '@/components/quiz/WikiImage';
import { checkAchievements } from '@/components/quiz/rewards';
import { PlanTrip, countdown } from '@/components/travel/TripCards';
import { travelPlaceById } from '@/lib/overseas';
import { countryPhoto } from '@/lib/photos';
import { randomRng } from '@/lib/random';
import { sfx } from '@/lib/sound';
import { PREP_PASS, daysLeft, nextLessonDay, openLessons, prepKey, type TripPlan } from '@/lib/trips';
import { finalQuiz, lessons, practical, prepXp, questionOfDay, type Lesson, type LessonCat, type PracticalId, type PrepQuestion } from '@/lib/tripDeck';

const PRACTICAL_ICONS: Record<PracticalId, LucideIcon> = { temp: Thermometer, time: Clock, money: Banknote, plug: Plug, sos: PhoneCall, road: Route, language: Languages };
const CATS: LessonCat[] = ['phrase', 'place', 'food', 'tip', 'culture', 'facts'];

export default function TripPrepPage() {
  const atlas = useAtlas();
  const [params] = useSearchParams();
  const id = params.get('c') ?? '';
  const plan = useProgress((s) => s.trips?.[id]);
  const c = travelPlaceById(atlas).get(id);
  // no such trip (any more), for example from an old notification
  if (!c || !plan || plan.off) return <Navigate to="/travels" replace />;
  return <Trip key={id} c={c} plan={plan} />;
}

function Trip({ c, plan }: { c: Country; plan: TripPlan }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, lang, name } = tx;
  const today = useToday();
  const navigate = useNavigate();
  const { endTrip, setTravel } = useProgress.getState();
  const best = useProgress((s) => s.records[prepKey(c.id)]?.value);
  const [quiz, setQuiz] = useState(0);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  useBackHandler(quiz > 0 && (() => setQuiz(0)));
  const deck = useMemo(() => lessons(atlas, c, tx), [atlas, c, tx]);
  const facts = useMemo(() => practical(c, plan.day, tx), [c, plan.day, tx]);
  const left = daysLeft(plan, today);
  const count = openLessons(plan, deck.length, today);
  // what you already read stays readable when you move the date
  const open = useMemo(() => deck.filter((l, i) => i < count || plan.seen?.includes(l.id)), [deck, count, plan.seen]);
  const nextDay = nextLessonDay(plan, deck.length, today);
  const photo = countryPhoto(c);
  if (quiz) return <FinalQuiz key={quiz} c={c} plan={plan} onRestart={() => setQuiz((n) => n + 1)} onClose={() => setQuiz(0)} />;

  return (
    <div className="mx-auto max-w-3xl space-y-5" data-testid="trip-page">
      <PageHeader eyebrow={t('prep.title')} title={name(c)} icon={<Flag code={c.cca2} className="h-6 w-9 rounded-sm" />} />
      <section className="relative overflow-hidden rounded-3xl bg-navy text-white">
        {photo && <div className="absolute inset-0"><WikiImage title={photo.en} photo={photo} className="h-full w-full" alt="" hideCaption fallback={<span />} /></div>}
        <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/60 to-navy/10" />
        <div className="relative flex min-h-[13rem] flex-col justify-end p-5">
          <div className="font-display text-3xl font-semibold leading-tight" data-testid="trip-countdown">{countdown(tx, left)}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/80">
            <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{tx.date(plan.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
            <button type="button" className="font-semibold text-white underline underline-offset-2" onClick={() => setEditing(true)} data-testid="trip-edit">{t('prep.editTitle')}</button>
          </div>
          {photo && <a href={photo.page} target="_blank" rel="noreferrer" className="mt-2 text-[10px] text-white/60 hover:underline">{photo[lang]} · {t('img.credit')}</a>}
        </div>
      </section>
      <PlanTrip open={editing} onClose={() => setEditing(false)} edit={c.id} />

      {left < 0 && (
        <section className="card card-pad space-y-3 border-good/40 bg-good/10" data-testid="trip-back">
          <h2 className="h-display text-xl">{t('prep.howWasIt')}</h2>
          <p className="text-sm text-muted">{t('prep.howWasItText')}</p>
          <button type="button" className="btn-primary" data-testid="trip-been" onClick={() => { setTravel(c.id, 'been'); endTrip(c.id); checkAchievements(atlas); navigate('/travels', { replace: true }); }}><Plane className="h-4 w-4" />{t('prep.markBeen')}</button>
        </section>
      )}

      <Today c={c} open={open} plan={plan} nextDay={nextDay} />
      <DayQuestion key={today} c={c} open={open} plan={plan} today={today} />

      <section className="card card-pad flex flex-wrap items-center gap-4">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${nextDay ? 'bg-raised text-muted' : 'bg-accent/15 text-accent'}`}>{nextDay ? <Lock className="h-5 w-5" /> : <GraduationCap className="h-6 w-6" />}</span>
        <div className="min-w-0 flex-1 basis-48"><h2 className="h-display text-xl">{t('prep.quiz')}</h2>
          <p className="text-sm text-muted">{nextDay ? t('prep.quizLocked', { date: tx.date(lastDay(plan, deck.length, today), { day: 'numeric', month: 'long' }) }) : best === undefined ? t('prep.quizText', { pct: PREP_PASS }) : t(best >= PREP_PASS ? 'prep.quizPassed' : 'prep.quizBest', { pct: best })}</p></div>
        {!nextDay && <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => setQuiz(1)} data-testid="trip-quiz">{t(best === undefined ? 'prep.quizStart' : 'quiz.playAgain')}<ArrowRight className="h-4 w-4" /></button>}
      </section>

      <section className="card card-pad" data-testid="trip-practical">
        <h2 className="h-display mb-3 text-xl">{t('prep.practical')}</h2>
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {facts.map((f) => { const I = PRACTICAL_ICONS[f.id]; return (
            <li key={f.id} className="flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ocean/15 text-ocean"><I className="h-5 w-5" /></span>
              <div className="min-w-0"><div className="text-xs font-semibold text-muted">{t(`prep.p.${f.id}`)}</div><div className="font-semibold leading-snug">{f.value}</div><div className="mt-0.5 text-xs text-muted">{f.text}</div></div></li>
          ); })}
        </ul>
        <a className="mt-5 flex items-center gap-2 text-sm font-semibold text-accent hover:underline" href={lang === 'nl' ? 'https://www.nederlandwereldwijd.nl/reisadvies' : 'https://www.gov.uk/foreign-travel-advice'} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4 shrink-0" />{t('prep.advice')}</a>
        <p className="mt-1 text-xs text-muted">{t('prep.adviceText')}</p>
      </section>

      <Learned open={open} plan={plan} total={deck.length} />

      <div className="flex flex-wrap items-center justify-between gap-3"><BackButton />
        <button type="button" className="btn-ghost text-sm text-muted" onClick={() => setRemoving(true)} data-testid="trip-remove"><Trash2 className="h-4 w-4" />{t('prep.remove')}</button></div>
      <Modal open={removing} onClose={() => setRemoving(false)} title={t('prep.removeTitle', { country: name(c) })}>
        <p className="text-sm text-muted">{t('prep.removeText')}</p>
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn-primary" data-testid="trip-remove-ok" onClick={() => { endTrip(c.id); navigate('/travels', { replace: true }); }}>{t('prep.remove')}</button><button type="button" className="btn-secondary" onClick={() => setRemoving(false)}>{t('common.cancel')}</button></div>
      </Modal>
    </div>
  );
}

/** The day on which the last lesson opens: from then on you can take the final quiz. */
function lastDay(plan: TripPlan, total: number, today: string): string {
  let d = today;
  for (let n = nextLessonDay(plan, total, d); n; n = nextLessonDay(plan, total, d)) d = n;
  return d;
}

function LessonBody({ l, big = false }: { l: Lesson; big?: boolean }) {
  const { t } = useT();
  return (
    <div>
      {l.photo && <WikiImage key={l.id} title={l.title} photo={l.photo} className={`mb-3 w-full rounded-2xl ${big ? 'h-52 sm:h-64' : 'h-40'}`} alt={l.title} fallback={<span />} />}
      {big && <div className="label mb-1">{t(`prep.cat.${l.cat}`)}</div>}
      <div className={`font-display font-semibold leading-tight ${big ? 'text-2xl' : 'text-base'}`}>{l.title}</div>
      {l.sound && <div className={big ? 'mt-1 text-lg text-accent' : 'text-sm text-accent'}>{l.sound}</div>}
      <p className={`mt-1 ${big ? '' : 'text-sm text-muted'}`}>{l.text}</p>
    </div>
  );
}

/** What opened since you were last here, one at a time. */
function Today({ c, open, plan, nextDay }: { c: Country; open: Lesson[]; plan: TripPlan; nextDay: string | null }) {
  const tx = useT();
  const { t } = tx;
  const see = useProgress((s) => s.seeLessons);
  const fresh = open.filter((l) => !plan.seen?.includes(l.id));
  // how many there were when this row of lessons started, for "2 van 5"
  const [start, setStart] = useState(fresh.length);
  useEffect(() => { setStart((n) => (fresh.length > n || !fresh.length ? fresh.length : n)); }, [fresh.length]);
  const total = Math.max(start, fresh.length);
  const l = fresh[0];
  return (
    <section className="card card-pad" data-testid="trip-today">
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="h-display flex items-center gap-2 text-xl"><Sparkles className="h-5 w-5 text-sand" />{t('prep.newTitle')}</h2>{l && total > 1 && <span className="chip tabular-nums">{total - fresh.length + 1}/{total}</span>}</div>
      {l
        ? <><LessonBody l={l} big /><button type="button" className="btn-primary mt-4 w-full sm:w-auto" onClick={() => see(c.id, [l.id])} data-testid="trip-lesson-next">{fresh.length > 1 ? t('quiz.next') : t('prep.read')}{fresh.length > 1 ? <ArrowRight className="h-4 w-4" /> : <Check className="h-4 w-4" />}</button></>
        : <p className="text-sm text-muted" data-testid="trip-all-read">{nextDay ? t('prep.comeBack', { date: tx.date(nextDay, { weekday: 'long', day: 'numeric', month: 'long' }) }) : t('prep.allRead')}</p>}
    </section>
  );
}

function Options({ q, given, onGive }: { q: PrepQuestion; given: string | null; onGive: (o: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {q.options.map((o) => (
        <button key={o} type="button" disabled={given !== null} onClick={() => onGive(o)} data-right={o === q.answer || undefined}
          className={`rounded-xl border-2 px-4 py-3 text-left font-semibold transition ${given !== null && o === q.answer ? 'border-good bg-good/15' : given === o ? 'border-bad bg-bad/15' : 'border-line bg-surface enabled:hover:border-accent'}`}>{o}</button>
      ))}
    </div>
  );
}
function Verdict({ right, q, children }: { right: boolean; q: PrepQuestion; children?: ReactNode }) {
  const { t } = useT();
  return (
    <div className={`mt-3 rounded-xl p-4 ${right ? 'bg-good/15' : 'bg-bad/15'}`} role="status" data-testid="prep-feedback">
      <div className="mb-1 flex items-center gap-2 font-bold">{right ? <Check className="h-5 w-5 text-good" /> : <X className="h-5 w-5 text-bad" />}{t(right ? 'quiz.correct' : 'quiz.wrong')}</div>
      <p className="text-sm">{q.explain}</p>{children}
    </div>
  );
}

function DayQuestion({ c, open, plan, today }: { c: Country; open: Lesson[]; plan: TripPlan; today: string }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const answer = useProgress((s) => s.answerTripDay);
  const done = plan.days?.[today];
  const [given, setGiven] = useState<string | null>(null);
  // about what you have read; the first question waits until you read something
  const read = useMemo(() => open.filter((l) => plan.seen?.includes(l.id)), [open, plan.seen]);
  const [q, setQ] = useState<PrepQuestion | null>(null);
  const ready = read.length > 0;
  useEffect(() => { setQ((cur) => cur ?? (ready ? questionOfDay(atlas, c, plan, read, today, tx) : null)); }, [atlas, c, plan, read, ready, today, tx]);
  useEffect(() => { setQ(null); setGiven(null); }, [tx.lang]);
  return (
    <section className="card card-pad" data-testid="trip-question">
      <h2 className="h-display mb-2 flex items-center gap-2 text-xl"><HelpCircle className="h-5 w-5 text-accent" />{t('prep.question')}</h2>
      {done !== undefined && given === null ? <p className="text-sm text-muted">{t(done ? 'prep.questionRight' : 'prep.questionWrong')}</p>
        : !q ? <p className="text-sm text-muted">{t('prep.questionWait')}</p>
          : <><p className="mb-3 font-semibold">{q.prompt}</p>
            <Options q={q} given={given} onGive={(o) => { const right = o === q.answer; setGiven(o); answer(c.id, right); if (right) sfx.correct(); else sfx.wrong(); checkAchievements(atlas); }} />
            {given !== null && <Verdict right={given === q.answer} q={q} />}</>}
    </section>
  );
}

/** Everything you read so far, per subject. */
function Learned({ open, plan, total }: { open: Lesson[]; plan: TripPlan; total: number }) {
  const { t } = useT();
  const [cat, setCat] = useState<LessonCat | null>(null);
  const read = open.filter((l) => plan.seen?.includes(l.id));
  if (!read.length) return null;
  return (
    <section className="card card-pad" data-testid="trip-learned">
      <h2 className="h-display flex items-center gap-2 text-xl"><BookOpen className="h-5 w-5 text-good" />{t('prep.learned')}</h2>
      <p className="mb-2 mt-1 text-sm text-muted">{t('prep.learnedText', { n: read.length, total })}</p>
      <ProgressBar value={read.length / total} color="bg-good" label={t('prep.learned')} />
      <div className="mt-3 divide-y divide-line">
        {CATS.map((k) => { const list = read.filter((l) => l.cat === k); if (!list.length) return null; return (
          <div key={k}>
            <button type="button" className="flex w-full items-center gap-2 py-3 text-left font-semibold" aria-expanded={cat === k} onClick={() => setCat(cat === k ? null : k)} data-testid={`learned-${k}`}><span className="flex-1">{t(`prep.cat.${k}`)}</span><span className="text-sm tabular-nums text-muted">{list.length}</span><ChevronDown className={`h-4 w-4 text-muted transition ${cat === k ? 'rotate-180' : ''}`} /></button>
            {cat === k && <ul className="grid gap-4 pb-4 sm:grid-cols-2">{list.map((l) => <li key={l.id}><LessonBody l={l} /></li>)}</ul>}
          </div>
        ); })}
      </div>
    </section>
  );
}

function FinalQuiz({ c, plan, onRestart, onClose }: { c: Country; plan: TripPlan; onRestart: () => void; onClose: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const back = useGoBack();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const round = useMemo(() => finalQuiz(atlas, c, plan.day, tx, randomRng()), []);
  const [given, setGiven] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [xp, setXp] = useState(0);
  const q = round[i];
  const done = i >= round.length;
  const right = given.filter((g, n) => g === round[n].answer).length;
  const pct = Math.round((right / round.length) * 100);
  useGameScreen(!done, i);
  const give = (o: string) => {
    if (given.length > i) return;
    const list = [...given, o];
    setGiven(list);
    if (o === q.answer) sfx.correct(); else sfx.wrong();
    if (list.length < round.length) return;
    const good = list.filter((g, n) => g === round[n].answer).length;
    const score = Math.round((good / round.length) * 100);
    const st = useProgress.getState();
    // only doing better than before earns XP, so repeating the quiz of one country is no gold mine
    const before = Math.round(((st.records[prepKey(c.id)]?.value ?? 0) / 100) * round.length);
    const gain = prepXp(Math.max(0, good - before));
    setXp(gain);
    st.addGameResult(gain, { 'prep:quizzes': 1 });
    st.setRecord(prepKey(c.id), score);
    checkAchievements(atlas);
  };
  if (done) {
    return (
      <div className="mx-auto max-w-3xl">
        <Confetti show={pct >= PREP_PASS} />
        <PageHeader eyebrow={t('prep.title')} title={name(c)} icon={<Flag code={c.cca2} className="h-6 w-9 rounded-sm" />} />
        <div className="card p-5 sm:p-6" data-testid="prep-result">
          <div className="flex items-end justify-between gap-3"><div><div className="stat-value">{right}/{round.length}</div><div className="text-sm text-muted">{pct}%</div></div>{xp > 0 && <div className="font-display text-xl font-semibold text-accent">+{xp} XP</div>}</div>
          <p className="mt-3 flex items-start gap-2 font-semibold"><Luggage className="mt-0.5 h-5 w-5 shrink-0 text-sand" />{t(pct >= PREP_PASS ? 'prep.ready' : 'prep.notReady', { country: name(c), pct: PREP_PASS })}</p>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn-primary" onClick={onRestart} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button><button type="button" className="btn-secondary" onClick={onClose} data-testid="prep-close">{t('prep.toTrip')}</button></div>
        </div>
        <ul className="card mt-4 divide-y divide-line text-sm">{round.map((x, n) => <li key={x.id} className="flex items-start gap-3 px-4 py-3">{given[n] === x.answer ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-good" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-bad" />}<span><span className="text-muted">{x.prompt}</span><br /><b>{x.answer}</b></span></li>)}</ul>
        <div className="mt-5"><BackButton /></div>
      </div>
    );
  }
  const answered = given.length > i;
  return (
    <div className="mx-auto max-w-3xl" data-testid="prep-play">
      <div className="mb-4 flex items-center gap-3">
        <button type="button" className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={back} aria-label={t('quiz.stop')} data-testid="prep-stop"><X className="h-5 w-5" /></button>
        <div className="flex-1"><ProgressBar value={given.length / round.length} label={t('quiz.progress')} /></div><span className="chip tabular-nums">{i + 1}/{round.length}</span>
      </div>
      <h1 className="h-display mb-4 text-xl sm:text-2xl">{q.prompt}</h1>
      <Options q={q} given={answered ? given[i] : null} onGive={give} />
      {answered && <Verdict right={given[i] === q.answer} q={q}><div className="mt-3 flex justify-end"><button type="button" className="btn-primary w-full sm:w-auto" data-testid="prep-next" onClick={() => { if (i + 1 >= round.length) sfx.finish(); setI(i + 1); }}>{i + 1 >= round.length ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" /></button></div></Verdict>}
    </div>
  );
}
