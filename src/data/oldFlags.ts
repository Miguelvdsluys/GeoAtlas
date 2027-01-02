import type { LocalName } from './types';

/**
 * Former flags of countries, and flags of countries that no longer exist. Pictures: public/old-flags/<id>.webp, made
 * from public domain files of Wikimedia Commons, a few simple ones redrawn (scripts/build-old-flags.mjs).
 */
export interface OldFlag {
  /** never changes: levels and results use it */
  id: string;
  /** today's country */
  c: string;
  from: number;
  to: number;
  note: LocalName;
}
/** A country that is gone; `c` is the country of today that is shown with it. */
export interface LostFlag extends OldFlag, LocalName {}

const f = (id: string, to: number, nl: string, en: string): OldFlag => ({ id, c: id.slice(0, 3), from: Number(id.slice(4)), to, note: { nl, en } });
export const OLD_FLAGS: OldFlag[] = [
  f('ZAF-1928', 1994, 'Na het einde van de apartheid koos het land een nieuwe vlag, met zes kleuren.', 'After apartheid ended, the country chose a new flag with six colours.'),
  f('CAN-1957', 1965, 'In 1965 kwam het rode esdoornblad ervoor in de plaats.', 'The red maple leaf replaced it in 1965.'),
  f('LBY-1977', 2011, 'Helemaal groen, zonder teken of letter: in die tijd de enige landsvlag ter wereld van één kleur.', 'Plain green, without any sign or letter: the only national flag of a single colour at the time.'),
  f('IRQ-1991', 2004, 'In 1991 kwam de Arabische tekst tussen de sterren. De sterren zijn inmiddels verdwenen.', 'The Arabic text was added between the stars in 1991. The stars have since disappeared.'),
  f('IRQ-1959', 1963, 'De gele zon in het midden stond voor de Koerden.', 'The yellow sun in the middle stood for the Kurds.'),
  f('IRN-1964', 1980, 'De leeuw met de zon verdween na de revolutie van 1979.', 'The lion and sun disappeared after the revolution of 1979.'),
  f('ETH-1897', 1974, 'De gekroonde leeuw was het teken van de keizers. De laatste was Haile Selassie.', 'The crowned lion was the sign of the emperors. The last one was Haile Selassie.'),
  f('RWA-1961', 2001, 'De R moest het verschil maken met de vlag van Guinee, die dezelfde kleuren heeft.', 'The R had to tell it apart from the flag of Guinea, which has the same colours.'),
  f('MWI-2010', 2012, 'De zon stond hier helemaal boven de horizon. Na twee jaar kwam de oude vlag met de opkomende zon terug.', 'Here the sun stood fully risen. After two years the older flag with the rising sun came back.'),
  f('MMR-1974', 2010, 'Het tandwiel en de rijst stonden voor arbeiders en boeren.', 'The cogwheel and rice stood for workers and farmers.'),
  f('GEO-1990', 2004, 'Na de Rozenrevolutie kwam de vlag met de vijf kruisen.', 'After the Rose Revolution came the flag with the five crosses.'),
  f('VEN-1954', 2006, 'Zeven sterren. In 2006 kwam er een achtste bij.', 'Seven stars. An eighth was added in 2006.'),
  f('COD-1971', 1997, 'Uit de tijd dat het land Zaïre heette.', 'From the time the country was called Zaire.'),
  f('COD-1966', 1971, 'De vlag van nu, uit 2006, lijkt er sterk op.', 'Today’s flag, from 2006, looks a lot like it.'),
  f('BFA-1959', 1984, 'Het land heette toen Opper-Volta. De banen stonden voor de Zwarte, Witte en Rode Volta, drie rivieren.', 'The country was called Upper Volta. The bands stood for the Black, White and Red Volta, three rivers.'),
  f('BEN-1975', 1990, 'Van de socialistische volksrepubliek. Daarna kwam de vlag van 1959 weer terug.', 'Of the socialist people’s republic. Afterwards the flag of 1959 came back.'),
  f('COG-1970', 1991, 'De hamer en de schoffel horen bij de socialistische volksrepubliek.', 'The hammer and hoe belonged to the socialist people’s republic.'),
  f('SYC-1977', 1996, 'De witte golf stond voor de oceaan. Nu heeft de vlag vijf schuine stralen.', 'The white wave stood for the ocean. Today’s flag has five slanting rays.'),
  f('LAO-1952', 1975, 'Een olifant met drie hoofden onder een parasol, van het koninkrijk dat "land van een miljoen olifanten" heette.', 'A three-headed elephant under a parasol, from the kingdom known as the "land of a million elephants".'),
  f('THA-1855', 1916, 'Een witte olifant, het dier van de koning. Het land heette toen Siam.', 'A white elephant, the king’s animal. The country was called Siam.'),
  f('CHN-1889', 1912, 'De draak van de Qing-dynastie, de laatste keizers.', 'The dragon of the Qing dynasty, the last emperors.'),
  f('CHN-1912', 1928, 'Vijf strepen, voor vijf volken in één republiek.', 'Five stripes, for five peoples in one republic.'),
  f('MNG-1945', 1992, 'Bijna de vlag van nu. Alleen de gele ster bovenaan verdween.', 'Almost today’s flag. Only the yellow star at the top disappeared.'),
  f('EGY-1922', 1958, 'De halvemaan met drie sterren kwam van het koninkrijk.', 'The crescent with three stars came from the kingdom.'),
  f('ESP-1931', 1939, 'In de Tweede Republiek was de onderste baan paars.', 'In the Second Republic the lowest band was purple.'),
  f('PRT-1830', 1910, 'Blauw en wit waren de kleuren van het koninkrijk. De republiek koos groen en rood.', 'Blue and white were the colours of the kingdom. The republic chose green and red.'),
  f('ITA-1861', 1946, 'In het midden het wapen van de koninklijke familie Savoye.', 'In the middle the arms of the royal house of Savoy.'),
  f('HUN-1949', 1956, 'Tijdens de opstand van 1956 knipten mensen het communistische wapen uit de vlag.', 'During the uprising of 1956 people cut the communist emblem out of the flag.'),
  f('ROU-1965', 1989, 'Tijdens de revolutie van 1989 knipten betogers het wapen eruit.', 'During the revolution of 1989 protesters cut out the emblem.'),
  f('ALB-1946', 1992, 'De ster boven de adelaar was van de communisten.', 'The star above the eagle was the communists’.'),
  f('BIH-1992', 1998, 'De lelies kwamen uit het wapen van middeleeuwse Bosnische koningen.', 'The lilies came from the arms of medieval Bosnian kings.'),
  f('MKD-1992', 1995, 'Griekenland vond dat deze zon Grieks was. In 1995 kwam er een andere zon.', 'Greece considered this sun Greek. A different sun replaced it in 1995.'),
  f('BLR-1991', 1995, 'Na een referendum in 1995 kwam er een vlag die lijkt op die uit de Sovjettijd.', 'After a referendum in 1995 came a flag that looks like the one from Soviet times.'),
  f('GRC-1822', 1978, 'De vlag met strepen hoorde lang bij de zee, deze bij het land.', 'The striped flag long belonged to the sea, this one to the land.'),
  f('USA-1777', 1795, 'Dertien sterren en dertien strepen, voor de eerste dertien staten.', 'Thirteen stars and thirteen stripes, for the first thirteen states.'),
  f('USA-1912', 1959, '48 sterren: Alaska en Hawaï waren nog geen staat.', '48 stars: Alaska and Hawaii were not states yet.'),
  f('BRA-1870', 1889, 'De vlag van het keizerrijk. De gele ruit op groen is gebleven.', 'The flag of the empire. The yellow diamond on green has stayed.'),
  f('HTI-1964', 1986, 'Onder de familie Duvalier was het blauw vervangen door zwart.', 'Under the Duvalier family, blue was replaced by black.'),
  f('ERI-1952', 1961, 'De olijftak staat ook nu nog op de vlag.', 'The olive branch is still on the flag today.'),
  f('SDN-1956', 1970, 'Blauw voor de Nijl, geel voor de Sahara en groen voor het landbouwgebied.', 'Blue for the Nile, yellow for the Sahara and green for the farmland.'),
  f('MRT-1959', 2017, 'In 2017 kwam er boven en onder een rode baan bij.', 'In 2017 a red band was added at the top and the bottom.'),
  f('GHA-1964', 1966, 'De gele baan was twee jaar lang wit.', 'The yellow band was white for two years.'),
  f('KGZ-1992', 2023, 'De zonnestralen waren golvend. Sinds eind 2023 zijn ze recht.', 'The sun’s rays were wavy. Since the end of 2023 they have been straight.'),
  f('HKG-1959', 1997, 'Uit de Britse tijd. In 1997 kwam de bloem van de orchideeënboom.', 'From the British period. In 1997 came the flower of the orchid tree.'),
  f('SUR-1959', 1975, 'Vijf sterren in vijf kleuren, voor de bevolkingsgroepen. Bij de onafhankelijkheid kwam er één gele ster.', 'Five stars in five colours, for the groups of people. At independence they became one yellow star.'),
  f('NOR-1844', 1899, 'In de hoek het teken van de unie met Zweden. Spotters noemden het de haringsalade.', 'In the corner the sign of the union with Sweden. Mockers called it the herring salad.'),
  f('SWE-1844', 1905, 'In de hoek het teken van de unie met Noorwegen. Die eindigde in 1905.', 'In the corner the sign of the union with Norway, which ended in 1905.'),
  f('OMN-1970', 1995, 'De rode baan was smaller dan de andere twee. Nu zijn ze alle drie even breed.', 'The red band was narrower than the other two. Now all three are equally wide.'),
  f('BHR-1972', 2002, 'Acht witte punten. Nu zijn het er vijf.', 'Eight white points. Now there are five.'),
  f('MLI-1959', 1961, 'Het zwarte figuurtje heet een kanaga en komt van de Dogon.', 'The black figure is called a kanaga and comes from the Dogon people.'),
  f('CMR-1961', 1975, 'Twee sterren, voor de twee delen van het land. Daarna bleef er één over.', 'Two stars, for the two parts of the country. Afterwards one remained.'),
  f('VCT-1979', 1985, 'Met een blad van de broodvruchtboom. Nu staan er drie groene ruiten.', 'With a leaf of the breadfruit tree. Now there are three green diamonds.'),
  f('SYR-1980', 2024, 'De twee groene sterren verdwenen na de val van president Assad.', 'The two green stars disappeared after the fall of president Assad.'),
  f('ECU-1845', 1860, 'Daarna kwam het geel, blauw en rood terug.', 'After this, yellow, blue and red came back.'),
  f('RUS-1954', 1991, 'De vlag van de Russische deelrepubliek binnen de Sovjet-Unie.', 'The flag of the Russian republic within the Soviet Union.'),
  f('DEU-1867', 1918, 'De vlag van het keizerrijk. Zwart, rood en goud kwam in 1919.', 'The flag of the empire. Black, red and gold came in 1919.'),
  f('GTM-1858', 1871, 'Rood en geel, de kleuren van Spanje, waren er voor een paar jaar bij gezet.', 'Red and yellow, the colours of Spain, were added for a few years.'),
  f('BDI-1962', 1966, 'In het midden een trommel, het teken van de koning.', 'In the middle a drum, the sign of the king.'),
  f('GAB-1959', 1960, 'Met nog een kleine Franse vlag in de hoek.', 'Still with a small French flag in the corner.'),
];

const l = (id: string, nl: string, en: string, c: string, from: number, to: number, noteNl: string, noteEn: string): LostFlag => ({ id, nl, en, c, from, to, note: { nl: noteNl, en: noteEn } });
export const LOST_FLAGS: LostFlag[] = [
  l('ussr', 'de Sovjet-Unie', 'the Soviet Union', 'RUS', 1922, 1991, 'De hamer en sikkel stonden voor arbeiders en boeren.', 'The hammer and sickle stood for workers and farmers.'),
  l('yugoslavia', 'Joegoslavië', 'Yugoslavia', 'SRB', 1946, 1992, 'De ster was van de partizanen van Tito.', 'The star was that of Tito’s partisans.'),
  l('ddr', 'Oost-Duitsland', 'East Germany', 'DEU', 1959, 1990, 'Dezelfde kleuren als West-Duitsland, met een hamer, een passer en graan erbij.', 'The same colours as West Germany, with a hammer, a compass and grain added.'),
  l('austria-hungary', 'Oostenrijk-Hongarije', 'Austria-Hungary', 'AUT', 1867, 1918, 'Zwart en geel waren de kleuren van de keizers, de familie Habsburg.', 'Black and yellow were the colours of the emperors, the Habsburg family.'),
  l('antilles', 'de Nederlandse Antillen', 'the Netherlands Antilles', 'CUW', 1986, 2010, 'Vijf sterren voor vijf eilanden. Tot Aruba in 1986 apart ging, waren het er zes.', 'Five stars for five islands. There were six until Aruba went its own way in 1986.'),
  l('west-indies', 'de West-Indische Federatie', 'the West Indies Federation', 'TTO', 1958, 1962, 'Tien Britse gebieden in de Caraïben, waaronder Jamaica, Barbados en Trinidad. Het duurde maar vier jaar.', 'Ten British territories in the Caribbean, including Jamaica, Barbados and Trinidad. It lasted only four years.'),
  l('south-yemen', 'Zuid-Jemen', 'South Yemen', 'YEM', 1967, 1990, 'In 1990 werden Noord- en Zuid-Jemen één land. Driehoek en ster verdwenen.', 'In 1990 North and South Yemen became one country. The triangle and star disappeared.'),
  l('serbia-montenegro', 'Servië en Montenegro', 'Serbia and Montenegro', 'SRB', 1992, 2006, 'De vlag van Joegoslavië, maar dan zonder ster.', 'The flag of Yugoslavia, but without the star.'),
  l('great-britain', 'het koninkrijk Groot-Brittannië', 'the Kingdom of Great Britain', 'GBR', 1707, 1800, 'Er ontbreekt iets: het rode schuine kruis van Ierland kwam er pas in 1801 bij.', 'Something is missing: the red diagonal cross of Ireland was only added in 1801.'),
];
export const ALL_OLD: (OldFlag | LostFlag)[] = [...OLD_FLAGS, ...LOST_FLAGS];
/** Flags that are (almost) the same: never wrong answers for each other. */
export const LOOKALIKES: string[][] = [['BFA-1959', 'DEU-1867'], ['RUS-1954', 'ussr', 'COG-1970'], ['yugoslavia', 'serbia-montenegro'], ['NOR-1844', 'SWE-1844'], ['USA-1777', 'USA-1912'], ['IRQ-1991', 'SYR-1980'], ['COD-1966', 'COD-1971'], ['CAN-1957', 'HKG-1959']];
