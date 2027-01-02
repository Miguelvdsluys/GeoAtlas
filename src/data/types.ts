import type { Feature as GeoFeature, Geometry } from 'geojson';
import type { Topology, GeometryCollection } from 'topojson-specification';

export type Continent = 'europe' | 'asia' | 'africa' | 'north-america' | 'south-america' | 'oceania' | 'antarctica' | 'other';
export type Status = 'un' | 'observer' | 'partial' | 'territory' | 'special';
export type Lang = 'nl' | 'en';
export interface LocalName { nl: string; en: string }

export interface Capital { en: string; nl: string; alt: string[]; lat: number; lng: number; approx: boolean }
export interface City { name: string; nl?: string; lat: number; lng: number; pop: number; popYear?: number; popSource?: string; cap: boolean }
export interface Landmark { wiki: string; kind: string; nl: string; en: string; lat: number; lng: number }

export interface Country {
  id: string;
  cca2: string;
  ccn3: string | null;
  status: Status;
  sovereign: boolean;
  name: LocalName;
  official: LocalName;
  alt: string[];
  capitals: Capital[];
  continent: Continent;
  subregion: string | null;
  area: number | null;
  /** People and area that decide how well known the country counts as, when newer figures would shuffle the levels. */
  fameBy?: [people: number, area: number];
  population: { value: number; year: number; source: 'wb' | 'ne' | 'official' } | null;
  density: number | null;
  borders: string[];
  landlocked: boolean;
  latlng: [number, number];
  centroid: [number, number];
  bounds: [[number, number], [number, number]];
  languages: { code: string; en: string }[];
  currencies: { code: string; name: string; symbol: string }[];
  tld: string[];
  timezones: number[];
  zones: string[];
  capitalTz: string | null;
  seas: string[];
  rivers: string[];
  lakes: string[];
  ranges: string[];
  landscapes: string[];
  islands: string[];
  peaks: string[];
  highest: { name: string; elevation: number } | null;
  climate: { k: string; p: number }[];
  cities: City[];
  landmarks: Landmark[];
  flag: string;
  flagColors: string[];
  demonym: string | null;
}

export type FeatureKind =
  | 'river' | 'lake' | 'range' | 'desert' | 'plateau' | 'island' | 'islands' | 'peninsula' | 'plain' | 'basin' | 'delta'
  | 'tundra' | 'valley' | 'lowland' | 'wetland' | 'isthmus' | 'foothills' | 'gorge' | 'ocean' | 'sea' | 'gulf' | 'bay'
  | 'strait' | 'peak' | 'waterfall' | 'cape';

export interface PhysFeature {
  id: string;
  kind: FeatureKind;
  name: LocalName;
  countries: string[];
  rank?: number;
  lat: number;
  lng: number;
  elevation?: number;
  length?: number | null;
  areaKm2?: number;
  point?: boolean;
  region?: string | null;
}

export interface AtlasMeta {
  generated: string;
  sources: Record<string, string>;
  koppen: string[];
}

export type CountryShape = GeoFeature<Geometry, Record<string, never>> & { id: string };

export interface AtlasData {
  meta: AtlasMeta;
  countries: Country[];
  byId: Map<string, Country>;
  /** Countries used in quizzes: sovereign states (UN members, observers, partially recognised) */
  playable: Country[];
  topo: Topology<{ countries: GeometryCollection }>;
  shapes: CountryShape[];
  shapeById: Map<string, CountryShape>;
  /** Simplified shapes (same ids) for drawing the whole map quickly; equals `shapes` when not loaded. */
  shapesLo: CountryShape[];
  features: PhysFeature[];
  featureById: Map<string, PhysFeature>;
  physical: {
    rivers: GeoFeature[];
    lakes: GeoFeature[];
    regions: GeoFeature[];
    marine: GeoFeature[];
  } | null;
}
