// Curated facts for the "Weetjes" quiz. Only well-established, uncontroversial years are listed; countries whose
// independence date is disputed or has several common answers (e.g. Mexico, Greece, Colombia) are left out on purpose.

/** Year of independence, with the country it became independent from (ISO3), where that is clear. */
export const INDEPENDENCE: Record<string, { year: number; from?: string }> = {
  USA: { year: 1776, from: 'GBR' }, HTI: { year: 1804, from: 'FRA' }, PRY: { year: 1811, from: 'ESP' }, ARG: { year: 1816, from: 'ESP' },
  CHL: { year: 1818, from: 'ESP' }, PER: { year: 1821, from: 'ESP' }, BRA: { year: 1822, from: 'PRT' }, BOL: { year: 1825, from: 'ESP' },
  BEL: { year: 1830, from: 'NLD' }, PAN: { year: 1903, from: 'COL' }, NOR: { year: 1905, from: 'SWE' }, BGR: { year: 1908 },
  ALB: { year: 1912 }, FIN: { year: 1917, from: 'RUS' }, EGY: { year: 1922, from: 'GBR' }, IRL: { year: 1922, from: 'GBR' },
  IRQ: { year: 1932, from: 'GBR' }, LBN: { year: 1943, from: 'FRA' }, IDN: { year: 1945, from: 'NLD' }, PHL: { year: 1946, from: 'USA' },
  SYR: { year: 1946, from: 'FRA' }, JOR: { year: 1946, from: 'GBR' }, IND: { year: 1947, from: 'GBR' }, PAK: { year: 1947, from: 'GBR' },
  ISR: { year: 1948 }, MMR: { year: 1948, from: 'GBR' }, LKA: { year: 1948, from: 'GBR' }, LBY: { year: 1951 },
  KHM: { year: 1953, from: 'FRA' }, LAO: { year: 1953, from: 'FRA' }, MAR: { year: 1956, from: 'FRA' }, TUN: { year: 1956, from: 'FRA' },
  SDN: { year: 1956 }, GHA: { year: 1957, from: 'GBR' }, MYS: { year: 1957, from: 'GBR' }, GIN: { year: 1958, from: 'FRA' },
  NGA: { year: 1960, from: 'GBR' }, SEN: { year: 1960, from: 'FRA' }, MDG: { year: 1960, from: 'FRA' }, COD: { year: 1960, from: 'BEL' },
  CYP: { year: 1960, from: 'GBR' }, SOM: { year: 1960 }, CMR: { year: 1960, from: 'FRA' }, CIV: { year: 1960, from: 'FRA' },
  SLE: { year: 1961, from: 'GBR' }, KWT: { year: 1961, from: 'GBR' }, DZA: { year: 1962, from: 'FRA' }, JAM: { year: 1962, from: 'GBR' },
  UGA: { year: 1962, from: 'GBR' }, RWA: { year: 1962, from: 'BEL' }, BDI: { year: 1962, from: 'BEL' }, TTO: { year: 1962, from: 'GBR' },
  KEN: { year: 1963, from: 'GBR' }, MLT: { year: 1964, from: 'GBR' }, ZMB: { year: 1964, from: 'GBR' }, MWI: { year: 1964, from: 'GBR' },
  SGP: { year: 1965, from: 'MYS' }, GMB: { year: 1965, from: 'GBR' }, MDV: { year: 1965, from: 'GBR' }, BWA: { year: 1966, from: 'GBR' },
  LSO: { year: 1966, from: 'GBR' }, GUY: { year: 1966, from: 'GBR' }, BRB: { year: 1966, from: 'GBR' }, MUS: { year: 1968, from: 'GBR' },
  SWZ: { year: 1968, from: 'GBR' }, FJI: { year: 1970, from: 'GBR' }, BGD: { year: 1971, from: 'PAK' }, ARE: { year: 1971, from: 'GBR' },
  QAT: { year: 1971, from: 'GBR' }, BHR: { year: 1971, from: 'GBR' }, BHS: { year: 1973, from: 'GBR' }, MOZ: { year: 1975, from: 'PRT' },
  AGO: { year: 1975, from: 'PRT' }, SUR: { year: 1975, from: 'NLD' }, PNG: { year: 1975, from: 'AUS' }, CPV: { year: 1975, from: 'PRT' },
  SYC: { year: 1976, from: 'GBR' }, DJI: { year: 1977, from: 'FRA' }, ZWE: { year: 1980, from: 'GBR' }, NAM: { year: 1990, from: 'ZAF' },
  UKR: { year: 1991 }, KAZ: { year: 1991 }, BLR: { year: 1991 }, UZB: { year: 1991 }, SVN: { year: 1991 }, HRV: { year: 1991 },
  CZE: { year: 1993 }, SVK: { year: 1993 }, ERI: { year: 1993, from: 'ETH' }, TLS: { year: 2002, from: 'IDN' },
  MNE: { year: 2006, from: 'SRB' }, SSD: { year: 2011, from: 'SDN' },
};

/** Year a country joined the EU (or its predecessor). The six founders (1958) are left out: that answer is too easy to guess. */
export const EU_JOIN: Record<string, number> = {
  DNK: 1973, IRL: 1973, GRC: 1981, ESP: 1986, PRT: 1986, AUT: 1995, FIN: 1995, SWE: 1995,
  CYP: 2004, CZE: 2004, EST: 2004, HUN: 2004, LVA: 2004, LTU: 2004, MLT: 2004, POL: 2004, SVK: 2004, SVN: 2004,
  BGR: 2007, ROU: 2007, HRV: 2013,
};

/** Year euro coins and banknotes came into use in a country. */
export const EURO_CASH: Record<string, number> = {
  AUT: 2002, BEL: 2002, FIN: 2002, FRA: 2002, DEU: 2002, GRC: 2002, IRL: 2002, ITA: 2002, LUX: 2002, NLD: 2002, PRT: 2002, ESP: 2002,
  SVN: 2007, CYP: 2008, MLT: 2008, SVK: 2009, EST: 2011, LVA: 2014, LTU: 2015, HRV: 2023, BGR: 2026,
};

/** Countries whose largest city is not the capital (city name as in the atlas data, plus a Dutch spelling where it differs). */
export const LARGEST_CITY: Record<string, { en: string; nl?: string }> = {
  AUS: { en: 'Sydney' }, BRA: { en: 'São Paulo' }, CAN: { en: 'Toronto' }, CHN: { en: 'Shanghai', nl: 'Shanghai' }, IND: { en: 'Mumbai' },
  KAZ: { en: 'Almaty' }, MAR: { en: 'Casablanca' }, MMR: { en: 'Yangon' }, NZL: { en: 'Auckland' }, NGA: { en: 'Lagos' },
  PAK: { en: 'Karachi' }, CHE: { en: 'Zürich', nl: 'Zürich' }, TUR: { en: 'Istanbul' }, ARE: { en: 'Dubai' }, USA: { en: 'New York', nl: 'New York' },
  VNM: { en: 'Ho Chi Minh City', nl: 'Ho Chi Minhstad' }, TZA: { en: 'Dar es Salaam' }, BOL: { en: 'Santa Cruz de la Sierra' },
  BEN: { en: 'Cotonou' },
};
