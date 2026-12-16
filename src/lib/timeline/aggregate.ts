/**
 * Turns the points of a Timeline export into visited countries and towns. Points are first collected per grid cell
 * of about 1 km and per day (earliest and latest time, and whether there was a stop), so millions of points become a
 * few thousand cells; then each cell is geocoded once (see geocode.ts). Exact coordinates and times are dropped as soon
 * as they are counted, and only the summary below leaves this module.
 */
import { Geocoder, type CityRow } from './geocode';

interface DaySpan { min: number; max: number; visit: boolean }
interface Cell { lat: number; lng: number; days: Map<number, DaySpan>; undatedVisit: boolean; undated: boolean }

export interface ImportedCountry {
  id: string;
  /** Days with at least one point in this country. */
  days: number;
  y0: number | null;
  y1: number | null;
  /** A real stay (a stop, several hours or more than one day) rather than passing through. */
  stayed: boolean;
}
export interface ImportedCity {
  /** GeoNames id */
  id: string;
  name: string;
  country: string;
  /** Centre of the town (public data), not your location. */
  lat: number;
  lng: number;
  pop: number;
  days: number;
  y0: number | null;
  y1: number | null;
}
export interface ImportSummary {
  points: number;
  countries: ImportedCountry[];
  cities: ImportedCity[];
  y0: number | null;
  y1: number | null;
}

const DAY = 86_400_000;
const CITY_MIN_MS = 45 * 60_000;
const COUNTRY_STAY_MS = 3 * 3_600_000;

export class Aggregator {
  points = 0;
  private cells = new Map<string, Cell>();
  /** Days are counted in the device's time zone. */
  constructor(private tzOffsetMin = new Date().getTimezoneOffset()) {}

  add(lat: number, lng: number, time: number | null, visit: boolean) {
    this.points++;
    const ky = Math.round(lat * 100), kx = Math.round(lng * 100);
    const key = `${ky},${kx}`;
    let c = this.cells.get(key);
    if (!c) { c = { lat: ky / 100, lng: kx / 100, days: new Map(), undatedVisit: false, undated: false }; this.cells.set(key, c); }
    if (time == null || !Number.isFinite(time)) { c.undated = true; if (visit) c.undatedVisit = true; return; }
    const day = Math.floor((time - this.tzOffsetMin * 60_000) / DAY);
    const d = c.days.get(day);
    if (!d) c.days.set(day, { min: time, max: time, visit });
    else { if (time < d.min) d.min = time; if (time > d.max) d.max = time; if (visit) d.visit = true; }
  }

  get cellCount() { return this.cells.size; }

  summarize(geo: Geocoder): ImportSummary {
    type Acc = { days: Map<number, DaySpan>; undatedVisit: boolean };
    const countries = new Map<string, Acc>();
    const cities = new Map<number, Acc & { row: CityRow; country: string }>();
    const merge = (into: Map<number, DaySpan>, from: Map<number, DaySpan>) => {
      for (const [k, v] of from) {
        const d = into.get(k);
        if (!d) into.set(k, { ...v });
        else { d.min = Math.min(d.min, v.min); d.max = Math.max(d.max, v.max); d.visit ||= v.visit; }
      }
    };
    for (const c of this.cells.values()) {
      const city = geo.cityAt(c.lat, c.lng);
      const country = geo.placeAt(c.lat, c.lng) ?? (city ? geo.cityCountry(city) : geo.nearbyCountry(c.lat, c.lng));
      if (country) {
        let a = countries.get(country);
        if (!a) { a = { days: new Map(), undatedVisit: false }; countries.set(country, a); }
        merge(a.days, c.days);
        a.undatedVisit ||= c.undatedVisit;
      }
      if (city) {
        const cc = geo.cityCountry(city);
        if (!cc) continue;
        let a = cities.get(city[0]);
        if (!a) { a = { days: new Map(), undatedVisit: false, row: city, country: cc }; cities.set(city[0], a); }
        merge(a.days, c.days);
        a.undatedVisit ||= c.undatedVisit;
      }
    }
    const year = (day: number) => new Date(day * DAY + this.tzOffsetMin * 60_000 + DAY / 2).getFullYear();
    const years = (days: number[]) => (days.length ? [year(Math.min(...days)), year(Math.max(...days))] as const : [null, null] as const);

    const outCountries: ImportedCountry[] = [];
    for (const [id, a] of countries) {
      const days = [...a.days.keys()];
      const stayed = a.undatedVisit || days.length >= 2 || [...a.days.values()].some((d) => d.visit || d.max - d.min >= COUNTRY_STAY_MS);
      const [y0, y1] = years(days);
      outCountries.push({ id, days: days.length, y0, y1, stayed });
    }
    const outCities: ImportedCity[] = [];
    for (const a of cities.values()) {
      const real = [...a.days].filter(([, d]) => d.visit || d.max - d.min >= CITY_MIN_MS).map(([k]) => k);
      if (!real.length && !a.undatedVisit) continue;
      const [y0, y1] = years(real);
      const r = a.row;
      outCities.push({ id: String(r[0]), name: r[1], country: a.country, lat: r[3], lng: r[4], pop: r[5], days: real.length, y0, y1 });
    }
    outCountries.sort((x, y) => y.days - x.days || x.id.localeCompare(y.id));
    outCities.sort((x, y) => y.days - x.days || y.pop - x.pop);
    const allYears = outCountries.flatMap((c) => (c.y0 != null && c.y1 != null ? [c.y0, c.y1] : []));
    return {
      points: this.points,
      countries: outCountries,
      cities: outCities,
      y0: allYears.length ? Math.min(...allYears) : null,
      y1: allYears.length ? Math.max(...allYears) : null,
    };
  }

  /** Forget everything that was read. */
  clear() { this.cells.clear(); this.points = 0; }
}
