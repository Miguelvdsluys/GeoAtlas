/**
 * The levels of the games with a page of their own. Everything a level asks is written out here, so a level is the same
 * for everyone, every time, whatever changes in the atlas or in the lists of the games.
 *
 * NEVER change, reorder or renumber a level that is live: the scores of friends belong to it. Add new ones with a new
 * number. The place in the list is the place in the ladder; number 10 is always the last one (the master level).
 */
import type { RegionId } from '@/lib/quiz/types';
import type { Tier } from '@/lib/levels';

interface Base { /** fixed number in the id */ id: number; tier: Tier }
/** A country, one of the three games, and the regions that are asked (their ids on the map). */
export interface RegionLevelData extends Base { c: string; game: 'find' | 'name' | 'capital'; ask: string[] }
/** Five countries to draw. */
export interface DrawLevelData extends Base { region: RegionId; ask: string[] }
/** `map:<state>`, `year:<state>:<the four years>`, `name:<country>` or `city:<old name in English>|<three others>`. */
export interface HistoryLevelData extends Base { ask: string[] }

const r = (id: number, tier: Tier, c: string, game: RegionLevelData['game'], ask: string): RegionLevelData => ({ id, tier, c, game, ask: ask.split(', ').map((x) => (['USA', 'POL', 'SWE', 'JPN', 'MEX', 'CAN', 'BRA', 'ARG', 'AUS', 'ZAF'].includes(c) ? `${c === 'ARG' ? 'AR' : { USA: 'US', POL: 'PL', SWE: 'SE', JPN: 'JP', MEX: 'MX', CAN: 'CA', BRA: 'BR', AUS: 'AU', ZAF: 'ZA' }[c]}-${x}` : x)) });
const NLD = 'Friesland, Drenthe, Overijssel, Flevoland, Gelderland, Noord-Holland, Zuid-Holland, Zeeland, Noord-Brabant, Limburg';
const BEL = 'West-Vlaanderen, Oost-Vlaanderen, Limburg, Vlaams-Brabant, Waals-Brabant, Henegouwen, Luxemburg';
const DEU = 'Schleswig-Holstein, Niedersachsen, Mecklenburg-Vorpommern, Brandenburg, Sachsen-Anhalt, Sachsen, Thüringen, Hessen, Nordrhein-Westfalen, Rheinland-Pfalz, Saarland, Baden-Württemberg, Bayern';
const FRA = "Hauts-de-France, Normandie, Île-de-France, Grand Est, Bretagne, Pays de la Loire, Centre-Val de Loire, Bourgogne-Franche-Comté, Nouvelle-Aquitaine, Auvergne-Rhône-Alpes, Occitanie, Provence-Alpes-Côte-d'Azur, Corse";
export const REGION_LEVELS: RegionLevelData[] = [
  r(1, 'beginner', 'NLD', 'find', `${NLD}, Groningen, Utrecht`),
  r(2, 'beginner', 'BEL', 'find', `${BEL}, Antwerpen, Brussels, Namen, Luik`),
  r(3, 'beginner', 'DEU', 'find', 'Bayern, Berlin, Hamburg, Nordrhein-Westfalen, Niedersachsen, Hessen, Sachsen, Baden-Württemberg, Schleswig-Holstein, Bremen'),
  r(4, 'beginner', 'ITA', 'find', 'Sicily, Sardegna, Toscana, Lombardia, Piemonte, Veneto, Lazio, Campania, Apulia, Calabria'),
  r(5, 'beginner', 'GBR', 'find', 'Scotland, Wales, Northern Ireland, Greater London, South West, South East, East, North West'),
  r(6, 'beginner', 'ESP', 'find', 'Cataluña, Andalucía, Galicia, Madrid, Valenciana, País Vasco, Islas Baleares, Canary Is., Aragón, Asturias'),
  r(7, 'beginner', 'USA', 'find', 'CA, TX, FL, AK, HI, NY, WA, NV, AZ, CO, ME, LA'),
  r(8, 'beginner', 'AUS', 'find', 'WA, NT, SA, QLD, NSW, ACT, VIC, TAS'),

  r(9, 'medium', 'NLD', 'name', `${NLD}, Groningen, Utrecht`),
  r(11, 'medium', 'FRA', 'find', FRA),
  r(12, 'medium', 'AUT', 'find', 'Vorarlberg, Tirol, Salzburg, Kärnten, Steiermark, Oberösterreich, Niederösterreich, Wien, Burgenland'),
  r(13, 'medium', 'POL', 'find', 'PM, ZP, MZ, SL, MA, DS, WP, LD'),
  r(14, 'medium', 'JPN', 'find', '01, 13, 26, 27, 34, 47, 42, 02, 46, 07'),
  r(15, 'medium', 'ZAF', 'find', 'WC, NC, EC, FS, NL, NW, GT, MP, LP'),
  r(16, 'medium', 'USA', 'find', 'IL, MI, MN, GA, TN, VA, NM, UT, OR, MT, OK, PA, NC, KS'),
  r(17, 'medium', 'CAN', 'find', 'BC, AB, SK, MB, ON, QC, NB, NS, PE, NL, YT, NT, NU'),
  r(18, 'medium', 'MEX', 'find', 'BCN, BCS, SON, CHH, YUC, ROO, CHP, OAX, VER, JAL'),
  r(19, 'medium', 'BRA', 'find', 'AM, BA, SP, RJ, PA, MT, RS, MG, CE, DF'),

  r(20, 'advanced', 'NLD', 'capital', NLD),
  r(21, 'advanced', 'BEL', 'name', `${BEL}, Antwerpen, Brussels, Namen, Luik`),
  r(22, 'advanced', 'DEU', 'name', `${DEU}, Hamburg, Bremen, Berlin`),
  r(23, 'advanced', 'ITA', 'find', "Valle d'Aosta, Liguria, Trentino-Alto Adige, Friuli-Venezia Giulia, Emilia-Romagna, Umbria, Marche, Abruzzo, Molise, Basilicata"),
  r(24, 'advanced', 'CHE', 'find', 'Genève, Vaud, Valais, Ticino, Graubünden, Bern, Zürich, Luzern, Basel-Stadt, Jura, Uri, St. Gallen'),
  r(25, 'advanced', 'SWE', 'find', 'M, AB, I, BD, O, K, W, N, AC, H'),
  r(26, 'advanced', 'USA', 'find', 'AL, MS, SC, KY, WI, IA, MO, AR, ND, SD, NE, WY'),
  r(27, 'advanced', 'USA', 'find', 'MA, CT, RI, NH, VT, NJ, DE, MD, WV, OH, IN, ID'),
  r(28, 'advanced', 'ARG', 'find', 'C, B, V, Z, M, X, A, N, U, L, J, Q'),
  r(29, 'advanced', 'AUS', 'capital', 'WA, NT, SA, QLD, NSW, VIC, TAS'),

  r(30, 'expert', 'BEL', 'capital', BEL),
  r(31, 'expert', 'DEU', 'capital', DEU),
  r(32, 'expert', 'FRA', 'name', FRA),
  r(33, 'expert', 'ITA', 'capital', 'Lombardia, Piemonte, Veneto, Liguria, Toscana, Lazio, Campania, Sicily, Sardegna, Emilia-Romagna, Apulia, Umbria'),
  r(34, 'expert', 'POL', 'find', 'WN, PD, LB, KP, OP, SK, LU, PK'),
  r(35, 'expert', 'JPN', 'find', '15, 20, 22, 23, 28, 33, 36, 39, 40, 43, 05, 17'),
  r(36, 'expert', 'USA', 'capital', 'CA, NY, TX, FL, WA, NV, IL, MI, PA, OR, KY, MO, AK, SD, VT'),
  r(37, 'expert', 'CAN', 'capital', 'BC, AB, SK, MB, ON, NB, NS, PE, NL, YT, NT, NU'),
  r(38, 'expert', 'MEX', 'find', 'COA, NLE, TAM, SIN, DUR, ZAC, GUA, MIC, GRO, CAM, TAB, PUE'),
  r(39, 'expert', 'BRA', 'find', 'AC, RR, AP, RO, MS, TO, GO, MA, PI, PE, PR, SC'),
  r(10, 'expert', 'USA', 'name', 'NM, UT, ID, MT, WY, NE, KS, IA, MO, AR, MS, AL, TN, KY, IN, WV, SC, MD, CT, NH'),
];

const d = (id: number, tier: Tier, region: RegionId, ask: string): DrawLevelData => ({ id, tier, region, ask: ask.split(' ') });
export const DRAW_LADDER: DrawLevelData[] = [
  d(1, 'beginner', 'world', 'ITA AUS FRA USA BRA'),
  d(2, 'beginner', 'europe', 'NLD BEL DEU ESP PRT'),
  d(3, 'beginner', 'europe', 'GBR IRL ISL POL GRC'),
  d(4, 'beginner', 'europe', 'NOR SWE FIN CHE AUT'),
  d(5, 'beginner', 'asia', 'IND CHN JPN THA SAU'),
  d(6, 'beginner', 'africa', 'EGY ZAF MDG MAR SOM'),
  d(7, 'beginner', 'south-america', 'ARG CHL PER COL VEN'),

  d(8, 'medium', 'world', 'CAN MEX CUB NZL TUR'),
  d(9, 'medium', 'europe', 'DNK CZE HUN ROU UKR'),
  d(11, 'medium', 'asia', 'VNM KOR PAK IRN KAZ'),
  d(12, 'medium', 'africa', 'NGA KEN ETH COD DZA'),
  d(13, 'medium', 'africa', 'LBY SDN NER GHA TUN'),

  d(14, 'advanced', 'europe', 'HRV SRB BGR ALB SVK'),
  d(15, 'advanced', 'asia', 'AFG IRQ MMR NPL KHM'),
  d(16, 'advanced', 'africa', 'AGO MOZ TZA CMR SEN'),
  d(17, 'advanced', 'north-america', 'GTM HND NIC CRI PAN'),
  d(18, 'advanced', 'south-america', 'BOL PRY URY ECU GUY'),

  d(19, 'expert', 'europe', 'LTU LVA EST BLR MDA'),
  d(20, 'expert', 'asia', 'UZB TKM KGZ TJK MNG'),
  d(21, 'expert', 'africa', 'TCD MLI ZMB ZWE BWA'),
  d(22, 'expert', 'africa', 'GAB COG CAF UGA BFA'),
  d(10, 'expert', 'world', 'GMB ERI LAO JOR BIH SUR NAM OMN'),
];

const h = (id: number, tier: Tier, ask: string): HistoryLevelData => ({ id, tier, ask: ask.split('; ') });
export const HISTORY_LEVELS: HistoryLevelData[] = [
  h(1, 'beginner', 'map:czechoslovakia; map:uk-netherlands; name:IDN; name:SUR; name:LKA; name:IRN; city:Leningrad|Danzig|Christiania|Titograd; city:Constantinople|Stalingrad|Königsberg|Karl-Marx-Stadt'),
  h(2, 'beginner', 'map:serbia-montenegro; map:pakistan-two; year:ussr:1973|1982|1991|2000; name:THA; name:MMR; name:SWZ; city:Bombay|Edo|Batavia|Dacca; city:Saigon|Rangoon|Madras|Frunze'),
  h(3, 'beginner', 'map:sudan-one; map:british-india; year:czechoslovakia:1965|1974|1983|1992; name:COD; name:ZWE; name:NRU; city:Batavia|Bombay|Saigon|Edo; city:Stalingrad|Leningrad|Königsberg|Danzig'),
  h(4, 'medium', 'map:yugoslavia; map:malaysia-singapore; year:sudan-one:1984|1993|2002|2011; name:IRQ; name:TWN; name:BGD; city:Dacca|Rangoon|Madras|Batavia; city:Edo|Frunze|Saigon|Rangoon'),
  h(5, 'medium', 'map:ussr; map:ethiopia-eritrea; year:british-india:1929|1938|1947|1956; name:WSM; name:JOR; name:KHM; city:Danzig|Königsberg|Karl-Marx-Stadt|Christiania; city:Rangoon|Dacca|Saigon|Bombay'),
  h(6, 'medium', 'map:kalmar; map:indochina; year:uk-netherlands:1790|1810|1830|1850; name:ETH; name:ZMB; name:NAM; city:Madras|Bombay|Dacca|Rangoon; city:Königsberg|Danzig|Leningrad|Stalingrad'),
  h(7, 'advanced', 'map:austria-hungary; map:uar; year:yugoslavia:1983|1992|2001|2010; name:GHA; name:GUY; name:GNB; city:Christiania|Titograd|Danzig|Karl-Marx-Stadt; city:Karl-Marx-Stadt|Danzig|Königsberg|Titograd'),
  h(8, 'advanced', 'map:gran-colombia; map:senegambia; year:austria-hungary:1900|1909|1918|1927; name:BFA; name:GNQ; name:BLZ; city:Titograd|Constantinople|Karl-Marx-Stadt|Stalingrad; city:Léopoldville|Fort-Lamy|Salisbury|Bathurst'),
  h(9, 'advanced', 'map:poland-lithuania; map:rhodesia-nyasaland; year:malaysia-singapore:1956|1965|1974|1983; name:HTI; name:MDG; name:BEN; city:Salisbury|Lourenço Marques|Léopoldville|Santa Isabel; city:Frunze|Dacca|Rangoon|Edo'),
  h(11, 'expert', 'map:central-america; map:german-east-africa; year:uar:1943|1952|1961|1970; name:LSO; name:BOL; name:DJI; city:Lourenço Marques|Salisbury|Bathurst|Fort-Lamy; city:Fort-Lamy|Léopoldville|Santa Isabel|Bathurst'),
  h(12, 'expert', 'map:french-west-africa; year:gran-colombia:1811|1831|1851|1871; year:ethiopia-eritrea:1975|1984|1993|2002; name:BWA; name:MWI; name:MLI; city:Santa Isabel|Bathurst|Léopoldville|Lourenço Marques; city:Bathurst|Fort-Lamy|Salisbury|Santa Isabel'),
  h(10, 'expert', 'map:french-equatorial-africa; map:austria-hungary; map:french-west-africa; year:poland-lithuania:1755|1775|1795|1815; year:central-america:1801|1821|1841|1861; year:senegambia:1971|1980|1989|1998; name:VUT; name:KIR; name:TUV; name:CAF; city:Fort-Lamy|Bathurst|Salisbury|Lourenço Marques; city:Frunze|Madras|Dacca|Rangoon'),
];
