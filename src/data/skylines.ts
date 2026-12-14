/**
 * Cities for the skyline quiz: the lead photo of their English Wikipedia article (a skyline, panorama or montage).
 * `fame` 1 = recognised by most people, 3 = for experts.
 */
export interface SkylineCity { id: string; c: string; nl: string; en: string; wiki: string; fame: 1 | 2 | 3 }

type Row = [c: string, fame: 1 | 2 | 3, en: string, nl?: string, wiki?: string];

const ROWS: Row[] = [
  // Europe
  ['FRA', 1, 'Paris', 'Parijs'], ['GBR', 1, 'London', 'Londen'], ['NLD', 1, 'Amsterdam'], ['ITA', 1, 'Rome'], ['ESP', 1, 'Barcelona'],
  ['DEU', 1, 'Berlin', 'Berlijn'], ['CZE', 2, 'Prague', 'Praag'], ['AUT', 2, 'Vienna', 'Wenen'], ['HUN', 2, 'Budapest'],
  ['PRT', 2, 'Lisbon', 'Lissabon'], ['GRC', 1, 'Athens', 'Athene'], ['RUS', 1, 'Moscow', 'Moskou'], ['ITA', 1, 'Venice', 'Venetië'],
  ['HRV', 2, 'Dubrovnik'], ['DNK', 2, 'Copenhagen', 'Kopenhagen'], ['SWE', 2, 'Stockholm'], ['BEL', 2, 'Brussels', 'Brussel'],
  ['DEU', 2, 'Frankfurt'], ['RUS', 2, 'Saint Petersburg', 'Sint-Petersburg'], ['ITA', 2, 'Florence'], ['ISL', 3, 'Reykjavík'],
  ['NOR', 2, 'Oslo'], ['POL', 2, 'Warsaw', 'Warschau'], ['POL', 3, 'Kraków', 'Krakau'], ['ESP', 2, 'Seville', 'Sevilla'],
  ['PRT', 2, 'Porto'], ['CHE', 2, 'Zürich'], ['BEL', 2, 'Bruges', 'Brugge'], ['IRL', 2, 'Dublin'], ['GBR', 2, 'Edinburgh'],
  ['ESP', 1, 'Madrid'], ['FIN', 3, 'Helsinki'], ['EST', 3, 'Tallinn'], ['ROU', 3, 'Bucharest', 'Boekarest'], ['SRB', 3, 'Belgrade', 'Belgrado'],
  ['MLT', 3, 'Valletta'], ['UKR', 2, 'Kyiv', 'Kyiv'], ['LVA', 3, 'Riga'], ['SVN', 3, 'Ljubljana'], ['ITA', 2, 'Milan', 'Milaan'],
  // Asia
  ['JPN', 1, 'Tokyo'], ['CHN', 1, 'Shanghai', 'Shanghai'], ['ARE', 1, 'Dubai'], ['KOR', 1, 'Seoul'], ['THA', 1, 'Bangkok'],
  ['MYS', 2, 'Kuala Lumpur'], ['IND', 1, 'Mumbai'], ['TWN', 2, 'Taipei'], ['QAT', 2, 'Doha'], ['CHN', 1, 'Beijing', 'Peking'],
  ['ISR', 2, 'Jerusalem', 'Jeruzalem'], ['VNM', 2, 'Hanoi'], ['JPN', 2, 'Kyoto'], ['ARE', 2, 'Abu Dhabi'], ['SAU', 3, 'Riyadh', 'Riyad'],
  ['IDN', 2, 'Jakarta'], ['PHL', 2, 'Manila'], ['VNM', 3, 'Ho Chi Minh City', 'Ho Chi Minhstad'], ['SGP', 1, 'Singapore', 'Singapore', 'Marina Bay, Singapore'],
  ['GEO', 3, 'Tbilisi'], ['TUR', 1, 'Istanbul'], ['IND', 2, 'New Delhi'], ['NPL', 3, 'Kathmandu'], ['KAZ', 3, 'Astana'], ['UZB', 3, 'Samarkand'],
  ['JOR', 3, 'Amman'], ['LBN', 3, 'Beirut', 'Beiroet'], ['IRN', 3, 'Tehran', 'Teheran'], ['AZE', 3, 'Baku', 'Bakoe'],
  // North America
  ['USA', 1, 'New York City', 'New York'], ['USA', 1, 'Chicago'], ['CAN', 1, 'Toronto'], ['USA', 1, 'San Francisco'], ['USA', 1, 'Los Angeles'],
  ['USA', 1, 'Las Vegas'], ['USA', 2, 'Miami'], ['MEX', 1, 'Mexico City', 'Mexico-Stad'], ['CAN', 2, 'Vancouver'], ['PAN', 2, 'Panama City', 'Panama-Stad'],
  ['CUB', 2, 'Havana', 'Havana'], ['CAN', 2, 'Montreal'], ['USA', 2, 'Seattle'], ['USA', 2, 'Washington, D.C.'], ['DOM', 3, 'Santo Domingo'],
  ['GTM', 3, 'Guatemala City', 'Guatemala-Stad'], ['CRI', 3, 'San José, Costa Rica', 'San José'], ['MEX', 3, 'Guadalajara'],
  // South America
  ['BRA', 1, 'Rio de Janeiro'], ['ARG', 1, 'Buenos Aires'], ['PER', 2, 'Lima'], ['COL', 2, 'Bogotá'], ['CHL', 2, 'Santiago'],
  ['BRA', 2, 'São Paulo'], ['COL', 2, 'Cartagena, Colombia', 'Cartagena'], ['COL', 3, 'Medellín'], ['ECU', 3, 'Quito'],
  ['URY', 3, 'Montevideo'], ['BOL', 3, 'La Paz'], ['PER', 2, 'Cusco'], ['VEN', 3, 'Caracas'], ['PRY', 3, 'Asunción'],
  // Africa
  ['ZAF', 1, 'Cape Town', 'Kaapstad'], ['EGY', 1, 'Cairo', 'Caïro'], ['MAR', 2, 'Marrakesh', 'Marrakesh'], ['KEN', 2, 'Nairobi'],
  ['NGA', 2, 'Lagos'], ['ZAF', 2, 'Johannesburg'], ['MAR', 2, 'Casablanca'], ['TUN', 3, 'Tunis'], ['SEN', 3, 'Dakar'],
  ['ETH', 3, 'Addis Ababa', 'Addis Abeba'], ['GHA', 3, 'Accra'], ['TZA', 3, 'Dar es Salaam'], ['AGO', 3, 'Luanda'], ['RWA', 3, 'Kigali'],
  ['DZA', 3, 'Algiers', 'Algiers'], ['TZA', 3, 'Stone Town'], ['NAM', 3, 'Windhoek'],
  // Oceania
  ['AUS', 1, 'Sydney'], ['AUS', 2, 'Melbourne'], ['NZL', 2, 'Auckland'], ['NZL', 3, 'Wellington'], ['AUS', 3, 'Brisbane'], ['AUS', 3, 'Perth'],
  ['FJI', 3, 'Suva'],
];

export const SKYLINES: SkylineCity[] = ROWS.map(([c, fame, en, nl, wiki]) => ({
  id: `${c.toLowerCase()}-${en.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}`, c, fame, en: en.replace(/, (Colombia|Costa Rica)$/, ''), nl: nl ?? en.replace(/, (Colombia|Costa Rica)$/, ''), wiki: wiki ?? en,
}));
