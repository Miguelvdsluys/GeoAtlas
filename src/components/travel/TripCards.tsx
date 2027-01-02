import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, Plus, TentTree } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import type { T } from '@/i18n';
import type { Country } from '@/data/types';
import { useProgress } from '@/state/progress';
import { useToday } from '@/hooks/useToday';
import { CountryInput, Modal } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { travelPlaceById, travelPlaces } from '@/lib/overseas';
import { addDays } from '@/lib/random';
import { travelIds } from '@/lib/travel';
import { activeTrips, daysLeft, type TripPlan } from '@/lib/trips';

export const tripUrl = (id: string) => `/travels/prep?c=${id}`;
/** Places where nobody lives or goes on holiday: nothing to prepare for. */
const NO_TRIP = new Set(['ATA', 'ATF', 'HMD', 'IOT', 'SGS', 'UMI', 'PCN', 'ESH']);
export const tripPlaces = (places: Country[]) => places.filter((c) => !NO_TRIP.has(c.id));

export function countdown(tx: T, left: number): string {
  if (left < 0) return tx.t('prep.gone');
  return left === 0 ? tx.t('prep.today') : left === 1 ? tx.t('prep.tomorrow') : tx.t('prep.inDays', { n: left });
}

function TripRow({ id, plan, today }: { id: string; plan: TripPlan; today: string }) {
  const atlas = useAtlas();
  const tx = useT();
  const c = travelPlaceById(atlas).get(id);
  if (!c) return null;
  const left = daysLeft(plan, today);
  return (
    <Link to={tripUrl(id)} state={{ fromApp: true }} data-testid={`trip-${id}`} className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition hover:border-accent/40 hover:shadow-lift">
      <Flag code={c.cca2} className="h-7 w-10 shrink-0 rounded" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-base font-semibold leading-tight">{tx.name(c)}</span>
        <span className="block text-sm text-muted">{countdown(tx, left)} · {tx.t(left < 0 ? 'prep.askBeen' : plan.days?.[today] === undefined ? 'prep.newToday' : 'prep.doneToday')}</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
    </Link>
  );
}

/** "Klaar voor vertrek" in Mijn reizen: your trips with a countdown, and a button to add one. */
export function TripsSection() {
  const { t } = useT();
  const today = useToday();
  const all = useProgress((s) => s.trips);
  const trips = useMemo(() => activeTrips(all), [all]);
  const [adding, setAdding] = useState(false);
  return (
    <section className="card card-pad space-y-3" data-testid="trips">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sand/20 text-sand"><TentTree className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1"><h2 className="h-display text-xl">{t('prep.title')}</h2><p className="text-sm text-muted">{t('prep.intro')}</p></div>
      </div>
      {trips.map(([id, plan]) => <TripRow key={id} id={id} plan={plan} today={today} />)}
      <button type="button" className={trips.length ? 'btn-secondary' : 'btn-primary'} onClick={() => setAdding(true)} data-testid="trip-add"><Plus className="h-4 w-4" />{t('prep.add')}</button>
      <PlanTrip open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}

/** The next trip on the dashboard; nothing when you have none. */
export function NextTripCard() {
  const today = useToday();
  const all = useProgress((s) => s.trips);
  const next = activeTrips(all).find(([, p]) => daysLeft(p, today) >= 0) ?? activeTrips(all)[0];
  return next ? <div data-testid="next-trip"><TripRow id={next[0]} plan={next[1]} today={today} /></div> : null;
}

/** Choose a country and a day of departure; with `edit` only the day of a trip you already have. */
export function PlanTrip({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: string }) {
  const { t } = useT();
  return <Modal open={open} onClose={onClose} title={t(edit ? 'prep.editTitle' : 'prep.add')}><PlanForm onClose={onClose} edit={edit} /></Modal>;
}
function PlanForm({ onClose, edit }: { onClose: () => void; edit?: string }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const navigate = useNavigate();
  const today = useToday();
  const travel = useProgress((s) => s.travel);
  const trips = useProgress((s) => s.trips);
  const save = useProgress((s) => s.planTrip);
  const places = travelPlaceById(atlas);
  const pool = useMemo(() => tripPlaces(travelPlaces(atlas)), [atlas]);
  const wishes = useMemo(() => travelIds(travel, 'wish').filter((id) => pool.some((c) => c.id === id) && (!trips?.[id] || trips[id].off)).slice(0, 8), [travel, trips, pool]);
  const [id, setId] = useState(edit ?? '');
  const [day, setDay] = useState(edit ? trips?.[edit]?.day ?? '' : '');
  const max = addDays(today, 730);
  const ok = !!id && /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today && day <= max;
  const c = places.get(id);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!ok) return; save(id, day); onClose(); if (!edit) navigate(tripUrl(id), { state: { fromApp: true } }); }}>
      {!edit && <div className="space-y-2">
        <div className="text-sm font-semibold">{t('prep.where')}</div>
        {c
          ? <div className="flex items-center gap-3 rounded-xl border border-accent bg-accent/10 px-3 py-2.5" data-testid="trip-chosen"><Flag code={c.cca2} className="h-5 w-7 rounded-sm" /><span className="min-w-0 flex-1 font-semibold">{name(c)}</span><button type="button" className="btn-ghost text-sm" onClick={() => setId('')}>{t('prep.change')}</button></div>
          : <>
            <CountryInput pool={pool} onPick={(x) => setId(x.id)} placeholder={t('prep.wherePlaceholder')} />
            {wishes.length > 0 && <div className="flex flex-wrap gap-2"><span className="w-full text-xs text-muted">{t('prep.fromWish')}</span>{wishes.map((w) => <button key={w} type="button" className="chip" onClick={() => setId(w)}><Flag code={places.get(w)?.cca2} className="h-3.5 w-5 rounded-sm" />{name(places.get(w))}</button>)}</div>}
          </>}
      </div>}
      <label className="block space-y-2"><span className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-4 w-4" />{t('prep.when')}</span>
        <input type="date" className="input w-full" min={today} max={max} value={day} onChange={(e) => setDay(e.target.value)} data-testid="trip-date" /></label>
      {day && (day < today || day > max) && <p className="text-sm text-bad" role="alert">{t('prep.badDate')}</p>}
      <p className="text-xs text-muted">{t('prep.private')}</p>
      <button type="submit" className="btn-primary w-full" disabled={!ok} data-testid="trip-save">{t(edit ? 'prep.save' : 'prep.start')}</button>
    </form>
  );
}
