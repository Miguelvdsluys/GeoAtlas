import type { LocalName } from './types';

/** Countries and empires that no longer exist, and the countries of today that lay in them. */
export interface LostState extends LocalName {
  id: string;
  from: number;
  /** the year it ended */
  to: number;
  /** today's countries that belonged to it (almost) entirely */
  now: string[];
  /** countries of which only a part belonged to it, or only for a while: neither right nor wrong when you tap them */
  partly?: string[];
  story: LocalName;
}

export const LOST_STATES: LostState[] = [
  { id: 'ussr', nl: 'de Sovjet-Unie', en: 'the Soviet Union', from: 1922, to: 1991, now: ['RUS', 'UKR', 'BLR', 'MDA', 'EST', 'LVA', 'LTU', 'GEO', 'ARM', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK'],
    story: { nl: 'Het grootste land ter wereld viel eind 1991 uiteen in vijftien landen. De Baltische staten waren er sinds 1940 tegen hun wil bij.', en: 'The largest country in the world split into fifteen countries at the end of 1991. The Baltic states had been part of it against their will since 1940.' } },
  { id: 'yugoslavia', nl: 'Joegoslavië', en: 'Yugoslavia', from: 1918, to: 1992, now: ['SVN', 'HRV', 'BIH', 'SRB', 'MNE', 'MKD', 'XKX'],
    story: { nl: 'De naam betekent "land van de Zuid-Slaven". Vanaf 1991 viel het in een reeks oorlogen uit elkaar.', en: 'The name means "land of the South Slavs". From 1991 it fell apart in a series of wars.' } },
  { id: 'czechoslovakia', nl: 'Tsjecho-Slowakije', en: 'Czechoslovakia', from: 1918, to: 1992, now: ['CZE', 'SVK'], partly: ['UKR'],
    story: { nl: 'Op 1 januari 1993 ging het vreedzaam uit elkaar. Dat heet de Fluwelen Scheiding.', en: 'It split peacefully on 1 January 1993. This is called the Velvet Divorce.' } },
  { id: 'austria-hungary', nl: 'Oostenrijk-Hongarije', en: 'Austria-Hungary', from: 1867, to: 1918, now: ['AUT', 'HUN', 'CZE', 'SVK', 'SVN', 'HRV', 'BIH'], partly: ['ITA', 'POL', 'UKR', 'ROU', 'SRB', 'MNE'],
    story: { nl: 'Een keizerrijk met twee hoofdsteden, Wenen en Boedapest. Na de Eerste Wereldoorlog viel het uiteen.', en: 'An empire with two capitals, Vienna and Budapest. It fell apart after the First World War.' } },
  { id: 'uk-netherlands', nl: 'het Verenigd Koninkrijk der Nederlanden', en: 'the United Kingdom of the Netherlands', from: 1815, to: 1830, now: ['NLD', 'BEL'], partly: ['LUX'],
    story: { nl: 'Na Napoleon werden Noord en Zuid één land onder koning Willem I. In 1830 kwam België in opstand.', en: 'After Napoleon, north and south became one country under King William I. Belgium rose up in 1830.' } },
  { id: 'kalmar', nl: 'de Unie van Kalmar', en: 'the Kalmar Union', from: 1397, to: 1523, now: ['DNK', 'NOR', 'SWE'], partly: ['FIN', 'ISL', 'GBR', 'DEU'],
    story: { nl: 'Drie koninkrijken onder één vorst, begonnen door koningin Margaretha I. Zweden stapte er in 1523 uit.', en: 'Three kingdoms under one monarch, started by Queen Margaret I. Sweden left in 1523.' } },
  { id: 'poland-lithuania', nl: 'het Pools-Litouwse Gemenebest', en: 'the Polish–Lithuanian Commonwealth', from: 1569, to: 1795, now: ['POL', 'LTU', 'BLR'], partly: ['LVA', 'UKR', 'EST', 'RUS', 'SVK', 'MDA'],
    story: { nl: 'Eeuwenlang een van de grootste landen van Europa. Rusland, Pruisen en Oostenrijk verdeelden het onder elkaar.', en: 'One of the largest countries in Europe for centuries. Russia, Prussia and Austria divided it among themselves.' } },
  { id: 'serbia-montenegro', nl: 'Servië en Montenegro', en: 'Serbia and Montenegro', from: 2003, to: 2006, now: ['SRB', 'MNE'], partly: ['XKX'],
    story: { nl: 'Het laatste restje van Joegoslavië. Montenegro koos in 2006 met een krappe meerderheid voor onafhankelijkheid.', en: 'The last remnant of Yugoslavia. Montenegro narrowly voted for independence in 2006.' } },
  { id: 'gran-colombia', nl: 'Groot-Colombia', en: 'Gran Colombia', from: 1819, to: 1831, now: ['COL', 'VEN', 'ECU', 'PAN'], partly: ['PER', 'BRA', 'GUY', 'CRI', 'NIC'],
    story: { nl: 'De droom van vrijheidsstrijder Simón Bolívar: één groot land in het noorden van Zuid-Amerika. Het hield maar twaalf jaar stand.', en: 'The dream of freedom fighter Simón Bolívar: one big country in northern South America. It lasted only twelve years.' } },
  { id: 'central-america', nl: 'de Federale Republiek van Centraal-Amerika', en: 'the Federal Republic of Central America', from: 1823, to: 1841, now: ['GTM', 'SLV', 'HND', 'NIC', 'CRI'], partly: ['MEX', 'BLZ', 'PAN'],
    story: { nl: 'Vijf landen waren even samen één republiek. Hun vlaggen lijken daardoor nog steeds op elkaar: blauw met wit.', en: 'Five countries were briefly one republic. That is why many of their flags still look alike: blue and white.' } },
  { id: 'british-india', nl: 'Brits-Indië', en: 'British India', from: 1858, to: 1947, now: ['IND', 'PAK', 'BGD'], partly: ['MMR', 'YEM'],
    story: { nl: 'In 1947 werd het onafhankelijk en meteen in tweeën gedeeld: India en Pakistan. Bangladesh volgde in 1971. Birma was er tot 1937 bij.', en: 'In 1947 it became independent and was split in two at once: India and Pakistan. Bangladesh followed in 1971. Burma was part of it until 1937.' } },
  { id: 'pakistan-two', nl: 'Pakistan met twee delen', en: 'Pakistan in two parts', from: 1947, to: 1971, now: ['PAK', 'BGD'],
    story: { nl: 'West- en Oost-Pakistan lagen zo’n 1.600 kilometer uit elkaar, met India ertussen. Het oosten werd in 1971 een eigen land.', en: 'West and East Pakistan lay about 1,600 kilometres apart, with India in between. The east became its own country in 1971.' } },
  { id: 'indochina', nl: 'Frans-Indochina', en: 'French Indochina', from: 1887, to: 1954, now: ['VNM', 'LAO', 'KHM'], partly: ['CHN'],
    story: { nl: 'Een Franse kolonie in Zuidoost-Azië. Je koopt er nog altijd stokbrood op straat.', en: 'A French colony in Southeast Asia. You can still buy baguettes in the street there.' } },
  { id: 'malaysia-singapore', nl: 'Maleisië met Singapore', en: 'Malaysia with Singapore', from: 1963, to: 1965, now: ['MYS', 'SGP'],
    story: { nl: 'Singapore hoorde er nog geen twee jaar bij. In 1965 werd het uit de federatie gezet.', en: 'Singapore belonged to it for less than two years. In 1965 it was expelled from the federation.' } },
  { id: 'uar', nl: 'de Verenigde Arabische Republiek', en: 'the United Arab Republic', from: 1958, to: 1961, now: ['EGY', 'SYR'], partly: ['PSE'],
    story: { nl: 'Twee landen die niet eens aan elkaar grenzen werden één staat. Na drie jaar stapte een van de twee eruit.', en: 'Two countries that don’t even share a border became one state. After three years one of them left.' } },
  { id: 'sudan-one', nl: 'Soedan als één land', en: 'Sudan as one country', from: 1956, to: 2011, now: ['SDN', 'SSD'],
    story: { nl: 'Tot 2011 was dit het grootste land van Afrika. Toen werd het zuiden onafhankelijk, het jongste land ter wereld.', en: 'Until 2011 this was the largest country in Africa. Then the south became independent, the youngest country in the world.' } },
  { id: 'ethiopia-eritrea', nl: 'Ethiopië met een kust', en: 'Ethiopia with a coast', from: 1952, to: 1993, now: ['ETH', 'ERI'],
    story: { nl: 'Toen Eritrea in 1993 onafhankelijk werd, verloor Ethiopië zijn hele kust aan de Rode Zee.', en: 'When Eritrea became independent in 1993, Ethiopia lost its whole Red Sea coast.' } },
  { id: 'french-west-africa', nl: 'Frans-West-Afrika', en: 'French West Africa', from: 1895, to: 1958, now: ['MRT', 'SEN', 'MLI', 'GIN', 'CIV', 'BFA', 'BEN', 'NER'], partly: ['TGO'],
    story: { nl: 'Acht koloniën, bestuurd vanuit Dakar. Bijna allemaal werden ze in 1960 onafhankelijk.', en: 'Eight colonies, governed from Dakar. Almost all of them became independent in 1960.' } },
  { id: 'french-equatorial-africa', nl: 'Frans-Equatoriaal-Afrika', en: 'French Equatorial Africa', from: 1910, to: 1958, now: ['GAB', 'COG', 'CAF', 'TCD'], partly: ['CMR'],
    story: { nl: 'Vier koloniën op een rij, van de oceaan tot diep in de Sahara. Brazzaville was de hoofdstad.', en: 'Four colonies in a row, from the ocean deep into the Sahara. Brazzaville was the capital.' } },
  { id: 'rhodesia-nyasaland', nl: 'de Federatie van Rhodesië en Nyasaland', en: 'the Federation of Rhodesia and Nyasaland', from: 1953, to: 1963, now: ['ZMB', 'ZWE', 'MWI'],
    story: { nl: 'Een Britse federatie in het zuiden van Afrika die maar tien jaar duurde.', en: 'A British federation in southern Africa that lasted only ten years.' } },
  { id: 'german-east-africa', nl: 'Duits-Oost-Afrika', en: 'German East Africa', from: 1885, to: 1919, now: ['TZA', 'RWA', 'BDI'], partly: ['MOZ', 'KEN'],
    story: { nl: 'Bijna drie keer zo groot als Duitsland nu. Na de Eerste Wereldoorlog verdeelden Groot-Brittannië en België het.', en: 'Almost three times the size of Germany today. Britain and Belgium divided it after the First World War.' } },
  { id: 'senegambia', nl: 'Senegambia', en: 'Senegambia', from: 1982, to: 1989, now: ['SEN', 'GMB'],
    story: { nl: 'Kijk op de kaart: het ene land ligt bijna helemaal in het andere. Zeven jaar lang werkten ze als één confederatie samen.', en: 'Look at the map: one country lies almost entirely inside the other. For seven years they were one confederation.' } },
];

/** A former name of a country: `until` is when the name changed. */
export interface OldName extends LocalName { c: string; until: number; note: LocalName }
const old = (nl: string, en: string, c: string, until: number, noteNl: string, noteEn: string): OldName => ({ nl, en, c, until, note: { nl: noteNl, en: noteEn } });
export const OLD_NAMES: OldName[] = [
  old('Ceylon', 'Ceylon', 'LKA', 1972, 'De thee heet nog steeds ceylonthee.', 'The tea is still called Ceylon tea.'),
  old('Birma', 'Burma', 'MMR', 1989, 'Het leger veranderde de naam in Myanmar.', 'The army changed the name to Myanmar.'),
  old('Perzië', 'Persia', 'IRN', 1935, 'De sjah vroeg de wereld om voortaan de eigen naam Iran te gebruiken.', 'The shah asked the world to use the local name, Iran.'),
  old('Siam', 'Siam', 'THA', 1939, 'De siamees, de kat, komt hiervandaan.', 'The Siamese cat comes from here.'),
  old('Opper-Volta', 'Upper Volta', 'BFA', 1984, 'De nieuwe naam betekent ongeveer "land van de eerlijke mensen".', 'The new name means roughly "land of honest people".'),
  old('Dahomey', 'Dahomey', 'BEN', 1975, 'Dahomey was eerst een machtig koninkrijk, beroemd om zijn vrouwelijke soldaten.', 'Dahomey was first a powerful kingdom, famous for its women soldiers.'),
  old('Zaïre', 'Zaire', 'COD', 1997, 'President Mobutu koos de naam in 1971. Na zijn val ging die weer weg.', 'President Mobutu chose the name in 1971. It went when he fell.'),
  old('Rhodesië', 'Rhodesia', 'ZWE', 1980, 'Genoemd naar de Brit Cecil Rhodes.', 'Named after the British businessman Cecil Rhodes.'),
  old('Noord-Rhodesië', 'Northern Rhodesia', 'ZMB', 1964, 'De nieuwe naam komt van de rivier de Zambezi.', 'The new name comes from the Zambezi river.'),
  old('Nyasaland', 'Nyasaland', 'MWI', 1964, 'Genoemd naar het grote meer langs het land.', 'Named after the great lake along the country.'),
  old('Bechuanaland', 'Bechuanaland', 'BWA', 1966, 'De naam komt van de Tswana, het grootste volk van het land.', 'The name comes from the Tswana, the largest people of the country.'),
  old('Basutoland', 'Basutoland', 'LSO', 1966, 'Het land ligt helemaal binnen Zuid-Afrika.', 'The country lies entirely inside South Africa.'),
  old('Zuidwest-Afrika', 'South West Africa', 'NAM', 1990, 'Eerst van Duitsland, daarna bestuurd door Zuid-Afrika.', 'First German, then governed by South Africa.'),
  old('de Goudkust', 'the Gold Coast', 'GHA', 1957, 'Bij de onafhankelijkheid koos het land de naam van een oud West-Afrikaans rijk.', 'At independence the country took the name of an old West African empire.'),
  old('Frans-Soedan', 'French Sudan', 'MLI', 1960, 'Het heeft niets te maken met het Soedan van nu.', 'It has nothing to do with today’s Sudan.'),
  old('Abessinië', 'Abyssinia', 'ETH', 1941, 'Zo noemden Europeanen het oude keizerrijk in de hooglanden.', 'That is what Europeans called the old empire in the highlands.'),
  old('Swaziland', 'Swaziland', 'SWZ', 2018, 'De koning veranderde de naam op de vijftigste verjaardag van het land.', 'The king changed the name on the country’s fiftieth birthday.'),
  old('Nieuwe Hebriden', 'New Hebrides', 'VUT', 1980, 'Frankrijk en Groot-Brittannië bestuurden de eilanden samen.', 'France and Britain governed the islands together.'),
  old('de Gilberteilanden', 'the Gilbert Islands', 'KIR', 1979, 'De nieuwe naam is "Gilberts" in de eigen taal.', 'The new name is "Gilberts" in the local language.'),
  old('de Ellice-eilanden', 'the Ellice Islands', 'TUV', 1976, 'De nieuwe naam betekent "acht staan samen": acht bewoonde eilanden.', 'The new name means "eight standing together": eight inhabited islands.'),
  old('Brits-Honduras', 'British Honduras', 'BLZ', 1973, 'Het is het enige land in Centraal-Amerika waar Engels de officiële taal is.', 'It is the only country in Central America with English as its official language.'),
  old('Brits-Guiana', 'British Guiana', 'GUY', 1966, 'Ernaast lagen ook een Nederlands en een Frans Guyana.', 'There were a Dutch and a French Guiana next to it.'),
  old('Nederlands-Guyana', 'Dutch Guiana', 'SUR', 1954, 'In 1975 werd het land onafhankelijk van Nederland.', 'In 1975 the country became independent from the Netherlands.'),
  old('Nederlands-Indië', 'the Dutch East Indies', 'IDN', 1949, 'De onafhankelijkheid werd uitgeroepen in 1945, maar Nederland erkende die pas in 1949.', 'Independence was declared in 1945, but the Netherlands only recognised it in 1949.'),
  old('Oost-Pakistan', 'East Pakistan', 'BGD', 1971, 'De nieuwe naam betekent "land van de Bengalen".', 'The new name means "land of the Bengalis".'),
  old('Transjordanië', 'Transjordan', 'JOR', 1949, 'De naam betekent "aan de overkant van de Jordaan".', 'The name means "across the Jordan river".'),
  old('Mesopotamië', 'Mesopotamia', 'IRQ', 1921, 'De naam betekent "land tussen de rivieren": de Eufraat en de Tigris.', 'The name means "land between the rivers": the Euphrates and the Tigris.'),
  old('Formosa', 'Formosa', 'TWN', 1945, 'Portugese zeelui noemden het eiland "Ilha Formosa": mooi eiland.', 'Portuguese sailors called the island "Ilha Formosa": beautiful island.'),
  old('Portugees-Guinea', 'Portuguese Guinea', 'GNB', 1974, 'De hoofdstad zit nu in de naam, om verwarring met het buurland te voorkomen.', 'The capital is now part of the name, to avoid confusion with its neighbour.'),
  old('Spaans-Guinea', 'Spanish Guinea', 'GNQ', 1968, 'Spaans is er nog altijd een officiële taal.', 'Spanish is still an official language there.'),
  old('Ubangi-Shari', 'Ubangi-Shari', 'CAF', 1958, 'Genoemd naar twee rivieren.', 'Named after two rivers.'),
  old('Frans-Somaliland', 'French Somaliland', 'DJI', 1967, 'Het land kijkt uit op de smalle doorgang naar de Rode Zee.', 'The country looks out on the narrow entrance to the Red Sea.'),
  old('Opper-Peru', 'Upper Peru', 'BOL', 1825, 'De nieuwe naam eert vrijheidsstrijder Simón Bolívar.', 'The new name honours freedom fighter Simón Bolívar.'),
  old('Saint-Domingue', 'Saint-Domingue', 'HTI', 1804, 'De tot slaaf gemaakte bevolking versloeg het Franse leger en stichtte een eigen land.', 'The enslaved people defeated the French army and founded their own country.'),
  old('West-Samoa', 'Western Samoa', 'WSM', 1997, 'Het oostelijke deel van de eilanden hoort bij de Verenigde Staten.', 'The eastern part of the islands belongs to the United States.'),
  old('Kampuchea', 'Kampuchea', 'KHM', 1989, 'Die naam gebruikte ook het wrede bewind van de Rode Khmer.', 'The brutal Khmer Rouge regime used that name too.'),
  old('de Malagassische Republiek', 'the Malagasy Republic', 'MDG', 1975, 'De bewoners en hun taal heten nog steeds Malagassisch.', 'The people and their language are still called Malagasy.'),
  old('Nauru', 'Nauru', 'NRU', 2026, 'De nieuwe naam is die van de bewoners zelf. In de negentiende eeuw heette het nog Pleasant Island.', 'The new name is the islanders’ own. In the nineteenth century it was known as Pleasant Island.'),
];

/** Cities that got another name. `region` keeps the wrong answers nearby. */
export interface OldCity { old: LocalName; now: LocalName; c: string; until: number; region: 'europe' | 'asia' | 'africa' }
const city = (oldNl: string, oldEn: string, nowNl: string, nowEn: string, c: string, until: number, region: OldCity['region']): OldCity => ({ old: { nl: oldNl, en: oldEn }, now: { nl: nowNl, en: nowEn }, c, until, region });
export const OLD_CITIES: OldCity[] = [
  city('Leningrad', 'Leningrad', 'Sint-Petersburg', 'Saint Petersburg', 'RUS', 1991, 'europe'),
  city('Stalingrad', 'Stalingrad', 'Wolgograd', 'Volgograd', 'RUS', 1961, 'europe'),
  city('Christiania', 'Christiania', 'Oslo', 'Oslo', 'NOR', 1925, 'europe'),
  city('Karl-Marx-Stadt', 'Karl-Marx-Stadt', 'Chemnitz', 'Chemnitz', 'DEU', 1990, 'europe'),
  city('Danzig', 'Danzig', 'Gdańsk', 'Gdańsk', 'POL', 1945, 'europe'),
  city('Koningsbergen', 'Königsberg', 'Kaliningrad', 'Kaliningrad', 'RUS', 1946, 'europe'),
  city('Titograd', 'Titograd', 'Podgorica', 'Podgorica', 'MNE', 1992, 'europe'),
  city('Constantinopel', 'Constantinople', 'Istanbul', 'Istanbul', 'TUR', 1930, 'europe'),
  city('Saigon', 'Saigon', 'Ho Chi Minhstad', 'Ho Chi Minh City', 'VNM', 1976, 'asia'),
  city('Bombay', 'Bombay', 'Mumbai', 'Mumbai', 'IND', 1995, 'asia'),
  city('Madras', 'Madras', 'Chennai', 'Chennai', 'IND', 1996, 'asia'),
  city('Batavia', 'Batavia', 'Jakarta', 'Jakarta', 'IDN', 1942, 'asia'),
  city('Edo', 'Edo', 'Tokio', 'Tokyo', 'JPN', 1868, 'asia'),
  city('Rangoon', 'Rangoon', 'Yangon', 'Yangon', 'MMR', 1989, 'asia'),
  city('Dacca', 'Dacca', 'Dhaka', 'Dhaka', 'BGD', 1982, 'asia'),
  city('Frunze', 'Frunze', 'Bisjkek', 'Bishkek', 'KGZ', 1991, 'asia'),
  city('Léopoldville', 'Léopoldville', 'Kinshasa', 'Kinshasa', 'COD', 1966, 'africa'),
  city('Salisbury', 'Salisbury', 'Harare', 'Harare', 'ZWE', 1982, 'africa'),
  city('Lourenço Marques', 'Lourenço Marques', 'Maputo', 'Maputo', 'MOZ', 1976, 'africa'),
  city('Fort-Lamy', 'Fort-Lamy', 'N’Djamena', 'N’Djamena', 'TCD', 1973, 'africa'),
  city('Santa Isabel', 'Santa Isabel', 'Malabo', 'Malabo', 'GNQ', 1973, 'africa'),
  city('Bathurst', 'Bathurst', 'Banjul', 'Banjul', 'GMB', 1973, 'africa'),
];
