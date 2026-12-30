/**
 * World cities for the city quiz: facts (one is the clue, another the story after the answer) and numbers to estimate
 * on a slider. `fame` 1 = known by most people, 3 = for experts. The facts never name the city, so each can be a clue.
 * Every number names the English Wikipedia article it was checked against (December 2026). Only numbers that stay
 * true belong here: no populations or visitor counts.
 */
export type CityNumberKind = 'year' | 'm' | 'km' | 'count';
export interface CityNumber { kind: CityNumberKind; value: number; nl: string; en: string; source: string }
export interface CityFacts {
  id: string;
  c: string;
  fame: 1 | 2 | 3;
  nl: string;
  en: string;
  /** Other spellings that count as right. */
  alt: string[];
  lat: number;
  lng: number;
  facts: { nl: string; en: string }[];
  numbers: CityNumber[];
  /** English Wikipedia title, for the photo (when we host one). */
  wiki: string;
}

type Pair = [nl: string, en: string];
type Num = [kind: CityNumberKind, value: number, nl: string, en: string, source: string];
type Row = [c: string, fame: 1 | 2 | 3, name: string | Pair, lat: number, lng: number, facts: Pair[], numbers: Num[], opt?: { alt?: string[]; wiki?: string }];

const ROWS: Row[] = [
  // ------------------------------------------------------------------------------------------------ Europe
  ['NLD', 1, 'Amsterdam', 52.373, 4.893, [
    ['De effectenbeurs die hier in 1602 begon, geldt als de oudste ter wereld.', 'The stock exchange that started here in 1602 is considered the oldest in the world.'],
    ['Langs de grachten liggen ongeveer 2500 woonboten.', 'About 2,500 houseboats line the canals here.']],
    [['year', 1928, 'In welk jaar waren de Olympische Spelen in Amsterdam?', 'In which year did Amsterdam host the Olympic Games?', '1928 Summer Olympics'],
      ['year', 1889, 'In welk jaar ging Amsterdam Centraal Station open?', 'In which year did Amsterdam Centraal station open?', 'Amsterdam Centraal station']]],
  ['NLD', 1, 'Rotterdam', 51.922, 4.479, [
    ['Dit was tot 2004 de drukste haven ter wereld.', 'Until 2004 this was the busiest port in the world.'],
    ['Het centrum werd in mei 1940 weggebombardeerd. Daarom staan er nu wolkenkrabbers en kubuswoningen.', 'The centre was destroyed by bombs in May 1940, which is why it now has skyscrapers and cube houses.']],
    [['year', 1996, 'In welk jaar ging de Erasmusbrug in Rotterdam open?', 'In which year did the Erasmus Bridge in Rotterdam open?', 'Erasmusbrug'],
      ['m', 185, 'Hoe hoog is de Euromast in Rotterdam?', 'How tall is the Euromast in Rotterdam?', 'Euromast']]],
  ['NLD', 2, 'Utrecht', 52.091, 5.122, [
    ['De hoogste kerktoren van het land staat hier los van zijn kerk, sinds een storm in 1674 het schip omverblies.', 'The tallest church tower in the country stands apart from its church, since a storm in 1674 blew down the nave.'],
    ['Onder het treinstation ligt de grootste fietsenstalling ter wereld.', 'The largest bicycle park in the world lies beneath its railway station.']],
    [['m', 112, 'Hoe hoog is de Domtoren in Utrecht?', 'How tall is the Dom Tower in Utrecht?', 'Dom Tower of Utrecht'],
      ['count', 12500, 'Hoeveel fietsen passen er in de grootste stalling van Utrecht?', 'How many bicycles fit in the largest bicycle park in Utrecht?', 'Utrecht Centraal railway station']]],
  ['NLD', 2, ['Den Haag', 'The Hague'], 52.08, 4.31, [
    ['De regering en het parlement zitten hier, maar de hoofdstad is het niet.', 'The government and parliament sit here, yet it is not the capital.'],
    ['In het Vredespaleis zit het Internationaal Gerechtshof van de Verenigde Naties.', 'The Peace Palace is home to the International Court of Justice of the United Nations.']],
    [['year', 1913, 'In welk jaar ging het Vredespaleis in Den Haag open?', 'In which year did the Peace Palace in The Hague open?', 'Peace Palace']], { alt: ['Den Haag', '’s-Gravenhage', 'The Hague', 'Hague'], wiki: 'The Hague' }],
  ['NLD', 2, 'Maastricht', 50.849, 5.688, [
    ['Hier werd het verdrag getekend waarmee de Europese Unie ontstond.', 'The treaty that created the European Union was signed here.'],
    ['De Sint-Servaasbrug over de Maas geldt als de oudste brug van het land.', 'Its Saint Servatius Bridge across the Meuse is considered the oldest bridge in the country.']],
    [['year', 1992, 'In welk jaar werd het Verdrag van Maastricht getekend?', 'In which year was the Maastricht Treaty signed?', 'Maastricht Treaty']]],
  ['BEL', 1, ['Brussel', 'Brussels'], 50.847, 4.352, [
    ['Een plassend jongetje van brons heeft hier een garderobe van ruim duizend kostuums.', 'A little bronze boy who pees has a wardrobe of more than a thousand costumes here.'],
    ['Een reusachtig ijzerkristal met negen bollen herinnert aan de wereldtentoonstelling.', 'A giant iron crystal with nine spheres is a reminder of its world’s fair.']],
    [['year', 1958, 'In welk jaar werd het Atomium in Brussel gebouwd?', 'In which year was the Atomium in Brussels built?', 'Atomium'],
      ['m', 102, 'Hoe hoog is het Atomium in Brussel?', 'How tall is the Atomium in Brussels?', 'Atomium']], { alt: ['Bruxelles'] }],
  ['BEL', 2, ['Brugge', 'Bruges'], 51.209, 3.225, [
    ['Onder de middeleeuwse straten loopt een pijpleiding waar bier doorheen stroomt.', 'A pipeline carrying beer runs beneath its medieval streets.'],
    ['Deze stad vol kanaaltjes wordt het Venetië van het Noorden genoemd.', 'This city full of canals is called the Venice of the North.']],
    [['count', 366, 'Hoeveel treden heeft het Belfort van Brugge?', 'How many steps does the Belfry of Bruges have?', 'Belfry of Bruges'],
      ['m', 83, 'Hoe hoog is het Belfort van Brugge?', 'How tall is the Belfry of Bruges?', 'Belfry of Bruges']]],
  ['BEL', 2, ['Antwerpen', 'Antwerp'], 51.219, 4.402, [
    ['Een groot deel van de ruwe diamanten in de wereld wordt hier verhandeld.', 'A large share of the world’s rough diamonds is traded here.'],
    ['Volgens de legende hakte een held hier de hand van een reus af en gooide die in de Schelde.', 'Legend says a hero cut off a giant’s hand here and threw it into the Scheldt.']],
    [['year', 1920, 'In welk jaar waren de Olympische Spelen in Antwerpen?', 'In which year did Antwerp host the Olympic Games?', '1920 Summer Olympics'],
      ['m', 123, 'Hoe hoog is de kathedraal van Antwerpen?', 'How tall is the cathedral of Antwerp?', 'Cathedral of Our Lady (Antwerp)']], { alt: ['Anvers'] }],
  ['FRA', 1, ['Parijs', 'Paris'], 48.857, 2.352, [
    ['Onder de straten liggen de botten van miljoenen mensen in de catacomben.', 'The bones of millions of people lie in the catacombs beneath its streets.'],
    ['De beroemdste toren van de stad zou na twintig jaar weer worden afgebroken.', 'The city’s most famous tower was meant to be taken down after twenty years.']],
    [['m', 330, 'Hoe hoog is de Eiffeltoren in Parijs?', 'How tall is the Eiffel Tower in Paris?', 'Eiffel Tower'],
      ['year', 1889, 'In welk jaar ging de Eiffeltoren in Parijs open?', 'In which year did the Eiffel Tower in Paris open?', 'Eiffel Tower'],
      ['year', 1793, 'In welk jaar ging het Louvre in Parijs open als museum?', 'In which year did the Louvre in Paris open as a museum?', 'Louvre']]],
  ['FRA', 2, 'Marseille', 43.296, 5.37, [
    ['Het volkslied van het land dankt zijn naam aan vrijwilligers uit deze stad.', 'The national anthem owes its name to volunteers from this city.'],
    ['Griekse zeelieden stichtten deze havenstad, een van de oudste steden van het land.', 'Greek sailors founded this port, one of the oldest cities in the country.']],
    [['year', -600, 'Rond welk jaar stichtten Grieken de stad Marseille?', 'Around which year did Greeks found the city of Marseille?', 'Marseille']], { alt: ['Marseilles'] }],
  ['FRA', 3, 'Lyon', 45.758, 4.835, [
    ['De broers Lumière maakten hier een van de eerste films ooit: arbeiders die een fabriek verlaten.', 'The Lumière brothers shot one of the first films ever here: workers leaving a factory.'],
    ['Door de oude stad lopen honderden overdekte doorgangen, de traboules.', 'Hundreds of covered passageways called traboules run through the old town.']],
    [['year', 1895, 'In welk jaar filmden de broers Lumière hun fabriek in Lyon?', 'In which year did the Lumière brothers film their factory in Lyon?', 'Workers Leaving the Lumière Factory']], { alt: ['Lyons'] }],
  ['GBR', 1, ['Londen', 'London'], 51.507, -0.128, [
    ['Hier reed de eerste metro ter wereld, met stoomlocomotieven in de tunnels.', 'The world’s first underground railway ran here, with steam engines in the tunnels.'],
    ['Big Ben is hier niet de naam van een toren, maar van de grote klok die erin hangt.', 'Big Ben is not the name of a tower here, but of the great bell inside it.']],
    [['year', 1863, 'In welk jaar reed de eerste metro in Londen?', 'In which year did the first underground train run in London?', 'London Underground'],
      ['m', 135, 'Hoe hoog is het reuzenrad London Eye?', 'How tall is the London Eye?', 'London Eye'],
      ['year', 1894, 'In welk jaar ging de Tower Bridge in Londen open?', 'In which year did Tower Bridge in London open?', 'Tower Bridge']]],
  ['GBR', 2, 'Edinburgh', 55.953, -3.189, [
    ['Een kasteel op een uitgedoofde vulkaan kijkt hier uit over de stad.', 'A castle on an extinct volcano looks out over the city.'],
    ['Elk jaar in augustus is hier het grootste kunstfestival ter wereld, de Fringe.', 'Every August it hosts the largest arts festival in the world, the Fringe.']],
    [['year', 1947, 'In welk jaar begon het Fringe-festival in Edinburgh?', 'In which year did the Edinburgh Fringe begin?', 'Edinburgh Festival Fringe']]],
  ['GBR', 2, 'Liverpool', 53.408, -2.992, [
    ['De vier leden van The Beatles komen hiervandaan.', 'All four members of The Beatles come from here.'],
    ['De eerste spoorlijn tussen twee grote steden liep van hier naar Manchester.', 'The first railway between two major cities ran from here to Manchester.']],
    [['year', 1830, 'In welk jaar ging de spoorlijn van Liverpool naar Manchester open?', 'In which year did the Liverpool and Manchester Railway open?', 'Liverpool and Manchester Railway']]],
  ['IRL', 2, 'Dublin', 53.35, -6.26, [
    ['Een bierbrouwer tekende hier een huurcontract voor negenduizend jaar.', 'A brewer signed a lease for nine thousand years here.'],
    ['Vikingen stichtten hier een nederzetting. De naam betekent "zwarte poel".', 'Vikings founded a settlement here. The name means "black pool".']],
    [['year', 1759, 'In welk jaar begon Arthur Guinness zijn brouwerij in Dublin?', 'In which year did Arthur Guinness start his brewery in Dublin?', 'Guinness'],
      ['m', 120, 'Hoe hoog is de Spire, de naald in het centrum van Dublin?', 'How tall is the Spire, the needle in the centre of Dublin?', 'Spire of Dublin']]],
  ['ISL', 2, 'Reykjavik', 64.147, -21.942, [
    ['Dit is de noordelijkste hoofdstad van een onafhankelijk land.', 'This is the northernmost capital of a sovereign state.'],
    ['Heet water uit de grond verwarmt hier bijna alle huizen. De naam betekent "rokende baai".', 'Hot water from the ground heats almost every home here. The name means "smoky bay".']],
    [['year', 1972, 'In welk jaar speelden Fischer en Spasski hun schaakmatch in Reykjavik?', 'In which year did Fischer and Spassky play their chess match in Reykjavik?', 'World Chess Championship 1972']], { alt: ['Reykjavík'], wiki: 'Reykjavík' }],
  ['NOR', 2, 'Oslo', 59.913, 10.752, [
    ['Elk jaar op 10 december wordt hier de Nobelprijs voor de Vrede uitgereikt.', 'The Nobel Peace Prize is presented here every year on 10 December.'],
    ['Drie eeuwen lang heette deze stad Christiania, naar een Deense koning.', 'For three centuries this city was called Christiania, after a Danish king.']],
    [['year', 1952, 'In welk jaar waren de Winterspelen in Oslo?', 'In which year did Oslo host the Winter Olympics?', '1952 Winter Olympics'],
      ['year', 1925, 'In welk jaar kreeg Oslo zijn oude naam terug?', 'In which year did Oslo get its old name back?', 'Oslo']]],
  ['NOR', 3, 'Bergen', 60.393, 5.324, [
    ['Aan de oude haven Bryggen staan gekleurde houten huizen van Duitse Hanzekooplieden.', 'Colourful wooden houses of German Hanseatic merchants line the old wharf, Bryggen.'],
    ['Deze havenstad tussen zeven toppen is een van de natste van Europa.', 'This city among seven mountains is one of the rainiest in Europe.']],
    [['year', 1070, 'In welk jaar werd Bergen volgens de overlevering gesticht?', 'In which year was Bergen founded, according to tradition?', 'Bergen']]],
  ['SWE', 2, 'Stockholm', 59.329, 18.069, [
    ['Het oorlogsschip Vasa zonk hier op zijn eerste vaart en ligt nu in een museum.', 'The warship Vasa sank here on its maiden voyage and now lies in a museum.'],
    ['Deze hoofdstad is gebouwd op veertien eilanden.', 'This capital is built on fourteen islands.']],
    [['year', 1628, 'In welk jaar zonk het schip Vasa bij Stockholm?', 'In which year did the ship Vasa sink at Stockholm?', 'Vasa (ship)'],
      ['year', 1912, 'In welk jaar waren de Olympische Spelen in Stockholm?', 'In which year did Stockholm host the Olympic Games?', '1912 Summer Olympics']]],
  ['SWE', 3, 'Kiruna', 67.856, 20.225, [
    ['Deze stad wordt een paar kilometer verplaatst, omdat de ijzermijn eronder de grond laat zakken.', 'This town is being moved a few kilometres because the iron mine beneath it makes the ground sink.'],
    ['Ze ligt boven de poolcirkel. Vlakbij wordt elke winter een hotel van ijs gebouwd.', 'It lies above the Arctic Circle. A hotel made of ice is built nearby every winter.']],
    [['year', 1900, 'In welk jaar werd Kiruna gesticht?', 'In which year was Kiruna founded?', 'Kiruna']]],
  ['DNK', 1, ['Kopenhagen', 'Copenhagen'], 55.676, 12.569, [
    ['Aan het water zit een kleine zeemeermin van brons, naar een sprookje van Andersen.', 'A small bronze mermaid from an Andersen fairy tale sits by the water here.'],
    ['Midden in de stad ligt Tivoli, een van de oudste pretparken ter wereld.', 'Tivoli, one of the oldest amusement parks in the world, lies in the middle of the city.']],
    [['year', 1843, 'In welk jaar ging pretpark Tivoli in Kopenhagen open?', 'In which year did the Tivoli Gardens in Copenhagen open?', 'Tivoli Gardens'],
      ['year', 1913, 'In welk jaar kreeg Kopenhagen zijn Kleine Zeemeermin?', 'In which year did Copenhagen get its Little Mermaid?', 'The Little Mermaid (statue)']], { alt: ['København'] }],
  ['FIN', 2, 'Helsinki', 60.17, 24.938, [
    ['Een van de kerken is hier uitgehakt in massieve rots.', 'One of its churches is carved into solid rock.'],
    ['Het zeefort Suomenlinna ligt verspreid over eilanden voor de kust van deze hoofdstad.', 'The sea fortress of Suomenlinna is spread over islands off the coast of this capital.']],
    [['year', 1550, 'In welk jaar werd Helsinki gesticht?', 'In which year was Helsinki founded?', 'Helsinki'],
      ['year', 1952, 'In welk jaar waren de Olympische Spelen in Helsinki?', 'In which year did Helsinki host the Olympic Games?', '1952 Summer Olympics']]],
  ['DEU', 1, ['Berlijn', 'Berlin'], 52.52, 13.405, [
    ['Een muur deelde deze stad 28 jaar lang in tweeën.', 'A wall split this city in two for 28 years.'],
    ['Een groot deel van de rijksmusea staat hier samen op één eiland in de Spree.', 'Many of its great museums stand together on one island in the Spree.']],
    [['year', 1961, 'In welk jaar werd de Berlijnse Muur gebouwd?', 'In which year was the Berlin Wall built?', 'Berlin Wall'],
      ['m', 368, 'Hoe hoog is de televisietoren van Berlijn?', 'How tall is the Berlin TV tower?', 'Fernsehturm Berlin']]],
  ['DEU', 2, ['München', 'Munich'], 48.137, 11.575, [
    ['Het grootste bierfeest ter wereld begon hier als bruiloft van een kroonprins.', 'The largest beer festival in the world began here as a crown prince’s wedding.'],
    ['De naam verwijst naar monniken. Er staat er ook een in het stadswapen.', 'The name refers to monks. There is one in the city’s coat of arms too.']],
    [['year', 1810, 'In welk jaar was het eerste Oktoberfest in München?', 'In which year was the first Oktoberfest in Munich?', 'Oktoberfest'],
      ['year', 1972, 'In welk jaar waren de Olympische Spelen in München?', 'In which year did Munich host the Olympic Games?', '1972 Summer Olympics']]],
  ['DEU', 2, 'Hamburg', 53.551, 9.994, [
    ['The Beatles speelden hier avond na avond in clubs voordat ze beroemd werden.', 'The Beatles played club nights here before they became famous.'],
    ['Deze havenstad heeft meer bruggen dan Amsterdam en Venetië samen.', 'This port city has more bridges than Amsterdam and Venice combined.']],
    [['year', 2017, 'In welk jaar ging concertzaal Elbphilharmonie in Hamburg open?', 'In which year did the Elbphilharmonie concert hall in Hamburg open?', 'Elbphilharmonie']]],
  ['DEU', 2, ['Keulen', 'Cologne'], 50.938, 6.96, [
    ['Aan de dom van deze stad is met pauzes ruim zeshonderd jaar gebouwd.', 'Building its cathedral took more than six hundred years, with breaks.'],
    ['Een beroemd reukwater is naar deze stad aan de Rijn genoemd.', 'A famous perfume is named after this city on the Rhine.']],
    [['year', 1880, 'In welk jaar was de Dom van Keulen eindelijk af?', 'In which year was Cologne Cathedral finally completed?', 'Cologne Cathedral'],
      ['m', 157, 'Hoe hoog is de Dom van Keulen?', 'How tall is Cologne Cathedral?', 'Cologne Cathedral']], { alt: ['Köln'] }],
  ['AUT', 1, ['Wenen', 'Vienna'], 48.208, 16.373, [
    ['De oudste dierentuin ter wereld die nog open is, ligt hier bij een paleis.', 'The oldest zoo in the world that is still open lies next to a palace here.'],
    ['Mozart, Beethoven en Schubert woonden en werkten in deze stad.', 'Mozart, Beethoven and Schubert all lived and worked in this city.']],
    [['year', 1752, 'In welk jaar begon de dierentuin van Schönbrunn in Wenen?', 'In which year was Schönbrunn Zoo in Vienna founded?', 'Tiergarten Schönbrunn'],
      ['year', 1897, 'In welk jaar werd het reuzenrad van Wenen gebouwd?', 'In which year was the giant Ferris wheel of Vienna built?', 'Wiener Riesenrad']], { alt: ['Wien'] }],
  ['AUT', 2, 'Salzburg', 47.8, 13.045, [
    ['Mozart werd hier geboren. Zijn gezicht staat op de bekendste bonbons van de stad.', 'Mozart was born here. His face is on the city’s best-known chocolates.'],
    ['De film The Sound of Music speelt zich af in deze stad.', 'The film The Sound of Music is set in this city.']],
    [['year', 1756, 'In welk jaar werd Mozart in Salzburg geboren?', 'In which year was Mozart born in Salzburg?', 'Wolfgang Amadeus Mozart']]],
  ['CHE', 2, 'Zürich', 47.377, 8.541, [
    ['Dit is de grootste stad van het land, maar de regering zit in Bern.', 'This is the largest city in the country, but the government sits in Bern.'],
    ['Er zijn meer dan twaalfhonderd fonteinen waar je gewoon uit kunt drinken.', 'It has more than twelve hundred fountains you can simply drink from.']],
    [['year', 1916, 'In welk jaar begon de kunststroming dada in Zürich?', 'In which year did the Dada art movement begin in Zürich?', 'Cabaret Voltaire (Zurich)']], { alt: ['Zurich'] }],
  ['CHE', 2, ['Genève', 'Geneva'], 46.204, 6.143, [
    ['Een fontein spuit hier water ongeveer 140 meter hoog uit het meer.', 'A fountain here shoots water about 140 metres up from the lake.'],
    ['Het Rode Kruis werd hier opgericht en heeft er nog altijd zijn hoofdkantoor.', 'The Red Cross was founded here and still has its headquarters in the city.']],
    [['year', 1863, 'In welk jaar werd het Rode Kruis in Genève opgericht?', 'In which year was the Red Cross founded in Geneva?', 'International Committee of the Red Cross']], { alt: ['Genf'] }],
  ['ITA', 1, 'Rome', 41.893, 12.483, [
    ['Toeristen gooien hier elke dag muntjes in een fontein. Dat geld gaat naar een goed doel.', 'Tourists throw coins into a fountain here every day. The money goes to charity.'],
    ['Midden in deze stad ligt een compleet ander land.', 'A whole other country lies in the middle of this city.']],
    [['year', 80, 'In welk jaar ging het Colosseum in Rome open?', 'In which year did the Colosseum in Rome open?', 'Colosseum'],
      ['year', 1960, 'In welk jaar waren de Olympische Spelen in Rome?', 'In which year did Rome host the Olympic Games?', '1960 Summer Olympics']], { alt: ['Roma'] }],
  ['ITA', 1, ['Venetië', 'Venice'], 45.438, 12.327, [
    ['Hier komen zelfs de ambulance en de brandweer met de boot.', 'Even ambulances and fire engines arrive by boat here.'],
    ['Er varen honderden gondels, en die zijn allemaal zwart.', 'Hundreds of gondolas sail here, and all of them are black.']],
    [['year', 1932, 'In welk jaar was het eerste filmfestival van Venetië?', 'In which year was the first Venice Film Festival?', 'Venice Film Festival'],
      ['count', 118, 'Op hoeveel eilandjes ligt Venetië?', 'On how many small islands is Venice built?', 'Venice']], { alt: ['Venezia'] }],
  ['ITA', 2, 'Florence', 43.769, 11.256, [
    ['Het beroemde beeld van David, gemaakt door Michelangelo, staat in deze stad.', 'Michelangelo’s famous statue of David stands in this city.'],
    ['Op de oude brug over de Arno zitten al eeuwen winkeltjes van goudsmeden.', 'Goldsmiths have had shops on its old bridge across the Arno for centuries.']],
    [['year', 1504, 'In welk jaar werd Michelangelo’s David in Florence onthuld?', 'In which year was Michelangelo’s David unveiled in Florence?', 'David (Michelangelo)']], { alt: ['Firenze'] }],
  ['ITA', 1, 'Pisa', 43.716, 10.397, [
    ['De bekendste toren van deze stad zakte al scheef tijdens de bouw.', 'The city’s best-known tower started tilting while it was still being built.'],
    ['De sterrenkundige Galileo Galilei werd hier geboren.', 'The astronomer Galileo Galilei was born here.']],
    [['year', 1173, 'In welk jaar begon de bouw van de toren van Pisa?', 'In which year did work on the Leaning Tower of Pisa begin?', 'Leaning Tower of Pisa'],
      ['year', 1564, 'In welk jaar werd Galileo Galilei in Pisa geboren?', 'In which year was Galileo Galilei born in Pisa?', 'Galileo Galilei']]],
  ['ITA', 2, ['Napels', 'Naples'], 40.852, 14.268, [
    ['De pizza margherita zou hier voor een koningin zijn bedacht.', 'Pizza Margherita is said to have been invented here for a queen.'],
    ['Deze stad ligt vlak bij de Vesuvius, een vulkaan die nog actief is.', 'This city lies close to Vesuvius, a volcano that is still active.']],
    [['m', 1281, 'Hoe hoog is de Vesuvius bij Napels?', 'How high is Mount Vesuvius near Naples?', 'Mount Vesuvius']], { alt: ['Napoli'] }],
  ['ITA', 2, ['Milaan', 'Milan'], 45.464, 9.19, [
    ['Leonardo da Vinci schilderde Het Laatste Avondmaal hier op de muur van een eetzaal.', 'Leonardo da Vinci painted The Last Supper on the wall of a dining hall here.'],
    ['Op en in de dom van deze modestad staan ongeveer 3400 beelden.', 'About 3,400 statues adorn the cathedral of this fashion capital.']],
    [['year', 1778, 'In welk jaar ging operahuis La Scala in Milaan open?', 'In which year did the La Scala opera house in Milan open?', 'La Scala']], { alt: ['Milano'] }],
  ['ESP', 1, 'Barcelona', 41.383, 2.177, [
    ['Aan de bekendste kerk van deze stad wordt al sinds de negentiende eeuw gebouwd.', 'The city’s best-known church has been under construction since the nineteenth century.'],
    ['Voor de Olympische Spelen legde de stad kilometers nieuw strand aan.', 'For the Olympic Games the city created kilometres of new beach.']],
    [['year', 1882, 'In welk jaar begon de bouw van de Sagrada Família in Barcelona?', 'In which year did work on the Sagrada Família in Barcelona begin?', 'Sagrada Família'],
      ['year', 1992, 'In welk jaar waren de Olympische Spelen in Barcelona?', 'In which year did Barcelona host the Olympic Games?', '1992 Summer Olympics']]],
  ['ESP', 1, 'Madrid', 40.417, -3.704, [
    ['Het oudste restaurant ter wereld, Botín, zit volgens Guinness in deze stad.', 'According to Guinness, the oldest restaurant in the world, Botín, is in this city.'],
    ['Een beer die uit een aardbeiboom eet, is het symbool van deze hoofdstad.', 'A bear eating from a strawberry tree is the symbol of this capital.']],
    [['year', 1725, 'In welk jaar werd restaurant Botín in Madrid geopend?', 'In which year was the restaurant Botín in Madrid founded?', 'Sobrino de Botín'],
      ['year', 1819, 'In welk jaar ging museum het Prado in Madrid open?', 'In which year did the Prado museum in Madrid open?', 'Museo del Prado']]],
  ['ESP', 2, ['Sevilla', 'Seville'], 37.389, -5.984, [
    ['In de reusachtige gotische kathedraal staat het graf van Columbus.', 'The tomb of Columbus stands in its enormous Gothic cathedral.'],
    ['Een houten bouwwerk op een plein heet in de volksmond "de paddenstoelen".', 'Locals call a huge wooden structure on one of its squares "the mushrooms".']],
    [['m', 104, 'Hoe hoog is de toren La Giralda in Sevilla?', 'How tall is the Giralda tower in Seville?', 'Giralda'],
      ['year', 1992, 'In welk jaar was de wereldtentoonstelling in Sevilla?', 'In which year did Seville host the world’s fair?', 'Seville Expo \'92']]],
  ['ESP', 2, 'Granada', 37.178, -3.599, [
    ['Het Alhambra was het paleis van de laatste islamitische heersers in dit land.', 'The Alhambra was the palace of the last Muslim rulers in this country.'],
    ['De naam van deze stad is ook het Spaanse woord voor granaatappel.', 'The name of this city is also the Spanish word for pomegranate.']],
    [['year', 1492, 'In welk jaar gaf de laatste emir van Granada de stad op?', 'In which year did the last emir of Granada surrender the city?', 'Granada']]],
  ['PRT', 1, ['Lissabon', 'Lisbon'], 38.722, -9.139, [
    ['Een aardbeving, een tsunami en branden verwoestten hier op één dag het grootste deel van de stad.', 'An earthquake, a tsunami and fires destroyed most of this city in one day.'],
    ['De oudste boekhandel ter wereld die nog open is, zit in deze stad.', 'The oldest bookshop in the world still in business is in this city.']],
    [['year', 1755, 'In welk jaar was de grote aardbeving van Lissabon?', 'In which year was the great Lisbon earthquake?', '1755 Lisbon earthquake'],
      ['year', 1732, 'In welk jaar begon boekhandel Bertrand in Lissabon?', 'In which year was the Bertrand bookshop in Lisbon founded?', 'Livraria Bertrand']], { alt: ['Lisboa'] }],
  ['PRT', 2, 'Porto', 41.15, -8.61, [
    ['Een zoete, versterkte wijn uit het dal van de Douro is naar deze stad genoemd.', 'A sweet fortified wine from the Douro valley is named after this city.'],
    ['Een compagnon van Gustave Eiffel ontwierp hier de ijzeren brug met twee verdiepingen.', 'A partner of Gustave Eiffel designed the iron bridge with two decks here.']],
    [['year', 1886, 'In welk jaar ging de brug Dom Luís I in Porto open?', 'In which year did the Dom Luís I Bridge in Porto open?', 'Dom Luís I Bridge']], { alt: ['Oporto'] }],
  ['GRC', 1, ['Athene', 'Athens'], 37.984, 23.728, [
    ['De eerste moderne Olympische Spelen waren in deze stad.', 'The first modern Olympic Games were held in this city.'],
    ['Volgens de mythe won een godin deze stad door haar een olijfboom te geven.', 'In myth, a goddess won this city by giving it an olive tree.']],
    [['year', 1896, 'In welk jaar waren de eerste moderne Olympische Spelen, in Athene?', 'In which year were the first modern Olympic Games, in Athens?', '1896 Summer Olympics'],
      ['year', -447, 'In welk jaar begon de bouw van het Parthenon in Athene?', 'In which year did work on the Parthenon in Athens begin?', 'Parthenon']]],
  ['GRC', 3, 'Thessaloniki', 40.64, 22.944, [
    ['Deze stad is genoemd naar een halfzus van Alexander de Grote.', 'This city is named after a half-sister of Alexander the Great.'],
    ['De Witte Toren aan de boulevard is het symbool van deze tweede stad van het land.', 'The White Tower on the waterfront is the symbol of this second city of the country.']],
    [['year', -315, 'In welk jaar werd Thessaloniki gesticht?', 'In which year was Thessaloniki founded?', 'Thessaloniki'],
      ['m', 34, 'Hoe hoog is de Witte Toren van Thessaloniki?', 'How tall is the White Tower of Thessaloniki?', 'White Tower of Thessaloniki']], { alt: ['Saloniki', 'Thessalonica'] }],
  ['TUR', 1, 'Istanbul', 41.01, 28.96, [
    ['Deze stad ligt in twee werelddelen.', 'This city lies on two continents.'],
    ['Een van de oudste overdekte markten ter wereld telt hier duizenden winkels.', 'One of the oldest covered markets in the world has thousands of shops here.']],
    [['year', 1453, 'In welk jaar veroverden de Ottomanen Constantinopel, het huidige Istanbul?', 'In which year did the Ottomans conquer Constantinople, now Istanbul?', 'Fall of Constantinople'],
      ['year', 537, 'In welk jaar was de Hagia Sophia in Istanbul klaar?', 'In which year was the Hagia Sophia in Istanbul completed?', 'Hagia Sophia']], { alt: ['Istanboel', 'İstanbul'] }],
  ['TUR', 2, 'Ankara', 39.93, 32.85, [
    ['Veel mensen noemen een andere stad als hoofdstad, maar het is deze.', 'Many people name another city as the capital, but it is this one.'],
    ['De angorageit en de angorakat danken hun naam aan de oude naam van deze stad.', 'The Angora goat and the Angora cat owe their names to the old name of this city.']],
    [['year', 1923, 'In welk jaar werd Ankara de hoofdstad van Turkije?', 'In which year did Ankara become the capital of Turkey?', 'Ankara']]],
  ['RUS', 1, ['Moskou', 'Moscow'], 55.752, 37.618, [
    ['Sommige metrostations lijken hier op paleizen, met marmer en kroonluchters.', 'Some metro stations look like palaces here, with marble and chandeliers.'],
    ['Hier staat de zwaarste klok ter wereld. Hij is nooit geluid.', 'The heaviest bell in the world stands here. It has never been rung.']],
    [['year', 1935, 'In welk jaar ging de metro van Moskou open?', 'In which year did the Moscow Metro open?', 'Moscow Metro'],
      ['m', 540, 'Hoe hoog is de Ostankino-televisietoren in Moskou?', 'How tall is the Ostankino TV tower in Moscow?', 'Ostankino Tower']]],
  ['RUS', 2, ['Sint-Petersburg', 'Saint Petersburg'], 59.94, 30.314, [
    ['Deze stad heette ook Petrograd en Leningrad.', 'This city has also been called Petrograd and Leningrad.'],
    ['In de kelders van het grootste museum hier wonen tientallen katten die op muizen jagen.', 'Dozens of cats live in the cellars of its largest museum to hunt mice.']],
    [['year', 1703, 'In welk jaar stichtte Peter de Grote Sint-Petersburg?', 'In which year did Peter the Great found Saint Petersburg?', 'Saint Petersburg'],
      ['year', 1764, 'In welk jaar begon de verzameling van de Hermitage in Sint-Petersburg?', 'In which year was the Hermitage collection in Saint Petersburg founded?', 'Hermitage Museum']], { alt: ['Petersburg', 'St. Petersburg'] }],
  ['POL', 2, ['Warschau', 'Warsaw'], 52.23, 21.011, [
    ['De verwoeste oude stad is hier herbouwd met hulp van achttiende-eeuwse schilderijen.', 'Its destroyed old town was rebuilt with the help of eighteenth-century paintings.'],
    ['Het hart van componist Chopin rust hier in de zuil van een kerk.', 'The heart of the composer Chopin rests in a church pillar here.']],
    [['m', 237, 'Hoe hoog is het Paleis van Cultuur en Wetenschap in Warschau?', 'How tall is the Palace of Culture and Science in Warsaw?', 'Palace of Culture and Science']], { alt: ['Warszawa'] }],
  ['POL', 2, ['Krakau', 'Kraków'], 50.062, 19.937, [
    ['Elk uur speelt een trompettist hier vanaf een kerktoren een melodie die midden in een noot stopt.', 'Every hour a trumpeter plays a tune from a church tower here that stops in mid-note.'],
    ['Volgens de legende woonde er een draak in een grot onder het kasteel.', 'Legend has it that a dragon lived in a cave below the castle.']],
    [['year', 1364, 'In welk jaar werd de universiteit van Krakau gesticht?', 'In which year was the university of Kraków founded?', 'Jagiellonian University']], { alt: ['Kraków', 'Krakow', 'Cracow'], wiki: 'Kraków' }],
  ['CZE', 1, ['Praag', 'Prague'], 50.088, 14.42, [
    ['Een astronomische klok uit de vijftiende eeuw laat hier elk uur de apostelen zien.', 'A fifteenth-century astronomical clock shows the apostles here every hour.'],
    ['Boven de Moldau ligt een van de grootste kasteelcomplexen ter wereld.', 'One of the largest castle complexes in the world rises above the Vltava.']],
    [['year', 1410, 'In welk jaar werd de astronomische klok van Praag geplaatst?', 'In which year was the astronomical clock of Prague installed?', 'Prague astronomical clock'],
      ['m', 516, 'Hoe lang is de Karelsbrug in Praag?', 'How long is Charles Bridge in Prague?', 'Charles Bridge']], { alt: ['Praha'] }],
  ['HUN', 1, ['Boedapest', 'Budapest'], 47.498, 19.04, [
    ['Deze hoofdstad ontstond toen drie steden aan de Donau werden samengevoegd.', 'This capital was formed when three towns on the Danube were merged.'],
    ['Heet water uit de grond vult hier tientallen badhuizen. In sommige schaken mensen in het bad.', 'Hot springs fill dozens of bathhouses here. In some, people play chess in the water.']],
    [['year', 1873, 'In welk jaar werden Boeda, Pest en Óbuda één stad?', 'In which year did Buda, Pest and Óbuda become one city?', 'Budapest'],
      ['m', 96, 'Hoe hoog is het parlementsgebouw van Boedapest?', 'How tall is the parliament building in Budapest?', 'Hungarian Parliament Building']]],
  ['ROU', 2, ['Boekarest', 'Bucharest'], 44.427, 26.103, [
    ['Hier staat het zwaarste gebouw ter wereld, gebouwd voor een dictator.', 'The heaviest building in the world stands here, built for a dictator.'],
    ['Tussen de wereldoorlogen kreeg deze stad de bijnaam Klein Parijs.', 'Between the world wars this city was nicknamed Little Paris.']],
    [['count', 1100, 'Hoeveel kamers heeft het parlementspaleis in Boekarest?', 'How many rooms does the Palace of Parliament in Bucharest have?', 'Palace of the Parliament']], { alt: ['București'] }],
  ['BGR', 3, 'Sofia', 42.698, 23.322, [
    ['Deze hoofdstad is genoemd naar een kerk. De naam betekent "wijsheid".', 'This capital is named after a church. The name means "wisdom".'],
    ['Aan de rand van de stad begint de berg Vitosja, waar je kunt skiën.', 'Mount Vitosha, where you can ski, begins at the edge of the city.']],
    [['m', 2290, 'Hoe hoog is de top van de Vitosja, de berg bij Sofia?', 'How high is the summit of Vitosha, the mountain near Sofia?', 'Vitosha']]],
  ['HRV', 2, 'Dubrovnik', 42.641, 18.108, [
    ['Deze ommuurde stad aan zee was Koningslanding in de serie Game of Thrones.', 'This walled city by the sea was King’s Landing in the series Game of Thrones.'],
    ['In een klooster zit hier een apotheek die al sinds de veertiende eeuw open is.', 'A monastery here has a pharmacy that has been open since the fourteenth century.']],
    [['m', 1940, 'Hoe lang zijn de stadsmuren van Dubrovnik?', 'How long are the city walls of Dubrovnik?', 'Walls of Dubrovnik'],
      ['year', 1317, 'In welk jaar begon de kloosterapotheek van Dubrovnik?', 'In which year was the monastery pharmacy of Dubrovnik founded?', 'Dubrovnik']]],
  ['SRB', 3, ['Belgrado', 'Belgrade'], 44.818, 20.457, [
    ['De naam van deze hoofdstad betekent "witte stad".', 'The name of this capital means "white city".'],
    ['Bij een oude vesting stroomt hier de Sava in de Donau.', 'Beside an old fortress, the Sava flows into the Danube here.']],
    [['year', 1961, 'In welk jaar was de eerste top van de Niet-Gebonden Landen in Belgrado?', 'In which year was the first summit of the Non-Aligned Movement held in Belgrade?', '1st Summit of the Non-Aligned Movement']], { alt: ['Beograd'] }],
  ['BIH', 2, 'Sarajevo', 43.856, 18.413, [
    ['De moord op een aartshertog in deze stad leidde tot de Eerste Wereldoorlog.', 'The murder of an archduke in this city led to the First World War.'],
    ['Een verlaten bobsleebaan in het bos herinnert hier aan de Winterspelen.', 'An abandoned bobsleigh track in the forest recalls its Winter Olympics.']],
    [['year', 1984, 'In welk jaar waren de Winterspelen in Sarajevo?', 'In which year did Sarajevo host the Winter Olympics?', '1984 Winter Olympics']]],
  ['UKR', 2, ['Kyiv', 'Kyiv'], 50.45, 30.523, [
    ['Volgens de legende stichtten drie broers en hun zus deze stad aan de Dnipro.', 'Legend says three brothers and their sister founded this city on the Dnipro.'],
    ['Een van de diepste metrostations ter wereld, Arsenalna, ligt onder deze hoofdstad.', 'One of the deepest metro stations in the world, Arsenalna, lies beneath this capital.']],
    [['m', 102, 'Hoe hoog is het Moeder-Vaderlandmonument in Kyiv, met sokkel?', 'How tall is the Motherland monument in Kyiv, including its base?', 'Mother Ukraine']], { alt: ['Kiev', 'Kiëv'] }],
  ['EST', 2, 'Tallinn', 59.437, 24.754, [
    ['Aan het raadhuisplein zit hier een apotheek die al zeker sinds 1422 open is.', 'A pharmacy on the town hall square has been open since at least 1422.'],
    ['Deze goed bewaarde middeleeuwse stad ligt aan zee, tegenover Helsinki.', 'This well-preserved medieval city lies on the coast opposite Helsinki.']],
    []],
  ['LVA', 2, 'Riga', 56.949, 24.105, [
    ['De grote markt is hier ondergebracht in oude zeppelinhallen.', 'The central market here is housed in old Zeppelin hangars.'],
    ['Honderden gebouwen in deze Baltische hoofdstad zijn versierd in jugendstil.', 'Hundreds of buildings in this Baltic capital are decorated in Art Nouveau style.']],
    [['year', 1201, 'In welk jaar werd Riga gesticht?', 'In which year was Riga founded?', 'Riga']]],
  ['MLT', 3, 'Valletta', 35.899, 14.514, [
    ['Ridders bouwden deze vestingstad nadat ze een groot Ottomaans beleg hadden doorstaan.', 'Knights built this fortress city after surviving a great Ottoman siege.'],
    ['Deze hoofdstad van een eilandstaat is nog geen vierkante kilometer groot.', 'This capital of an island state covers less than one square kilometre.']],
    [['year', 1566, 'In welk jaar werd de eerste steen van Valletta gelegd?', 'In which year was the first stone of Valletta laid?', 'Valletta']]],
  // ------------------------------------------------------------------------------------------------ Africa
  ['EGY', 1, ['Caïro', 'Cairo'], 30.044, 31.236, [
    ['Vanuit deze miljoenenstad aan de Nijl zie je de piramiden aan de rand van de woestijn.', 'From this giant city on the Nile you can see the pyramids at the edge of the desert.'],
    ['De Al-Azhar, een van de oudste universiteiten ter wereld, staat hier.', 'Al-Azhar, one of the oldest universities in the world, stands here.']],
    [['year', 969, 'In welk jaar werd Caïro gesticht?', 'In which year was Cairo founded?', 'Cairo'],
      ['m', 187, 'Hoe hoog is de Toren van Caïro?', 'How tall is the Cairo Tower?', 'Cairo Tower']]],
  ['EGY', 2, ['Alexandrië', 'Alexandria'], 31.2, 29.919, [
    ['De vuurtoren van deze havenstad was een van de zeven wereldwonderen.', 'The lighthouse of this port was one of the Seven Wonders of the World.'],
    ['In de oudheid stond hier de beroemdste bibliotheek van de wereld.', 'The most famous library of the ancient world stood here.']],
    [['year', -331, 'In welk jaar stichtte Alexander de Grote Alexandrië?', 'In which year did Alexander the Great found Alexandria?', 'Alexandria'],
      ['year', 2002, 'In welk jaar ging de nieuwe bibliotheek van Alexandrië open?', 'In which year did the new library of Alexandria open?', 'Bibliotheca Alexandrina']]],
  ['EGY', 3, 'Luxor', 25.687, 32.639, [
    ['Tegenover deze stad ligt het Dal der Koningen met de graven van farao’s.', 'The Valley of the Kings, with the tombs of pharaohs, lies across the river from here.'],
    ['De obelisk op het Place de la Concorde in Parijs stond vroeger hier.', 'The obelisk on the Place de la Concorde in Paris used to stand here.']],
    [['year', 1922, 'In welk jaar werd het graf van Toetanchamon bij Luxor ontdekt?', 'In which year was the tomb of Tutankhamun near Luxor discovered?', 'Tomb of Tutankhamun']]],
  ['MAR', 2, 'Marrakesh', 31.629, -7.981, [
    ['Deze stad heet de Rode Stad, naar de kleur van de muren.', 'This city is called the Red City, after the colour of its walls.'],
    ['Op het plein Djemaa el-Fna zie je hier elke avond muzikanten en verhalenvertellers.', 'Musicians and storytellers fill the square Jemaa el-Fnaa here every evening.']],
    [['m', 77, 'Hoe hoog is de minaret van de Koutoubia-moskee in Marrakesh?', 'How tall is the minaret of the Kutubiyya Mosque in Marrakesh?', 'Kutubiyya Mosque']], { alt: ['Marrakech'] }],
  ['MAR', 2, 'Casablanca', 33.573, -7.59, [
    ['Een beroemde film met Humphrey Bogart speelt hier, maar is opgenomen in Californië.', 'A famous film with Humphrey Bogart is set here, but was shot in California.'],
    ['Een deel van de grootste moskee van deze stad is boven zee gebouwd.', 'Part of the city’s largest mosque was built above the sea.']],
    [['year', 1942, 'In welk jaar kwam de film Casablanca uit?', 'In which year was the film Casablanca first shown?', 'Casablanca (film)'],
      ['year', 1993, 'In welk jaar was de Hassan II-moskee in Casablanca klaar?', 'In which year was the Hassan II Mosque in Casablanca completed?', 'Hassan II Mosque']]],
  ['TUN', 3, 'Tunis', 36.806, 10.182, [
    ['Aan de rand van deze hoofdstad liggen de ruïnes van Carthago.', 'The ruins of Carthage lie on the edge of this capital.'],
    ['Het Bardo-museum heeft hier een van de grootste verzamelingen Romeinse mozaïeken.', 'The Bardo Museum here has one of the largest collections of Roman mosaics.']],
    [['year', -146, 'In welk jaar verwoestten de Romeinen Carthago, bij Tunis?', 'In which year did the Romans destroy Carthage, near Tunis?', 'Carthage']]],
  ['ZAF', 1, ['Kaapstad', 'Cape Town'], -33.925, 18.424, [
    ['Een berg met een platte top torent boven deze stad uit.', 'A mountain with a flat top towers over this city.'],
    ['Voor de kust ligt het eiland waar Nelson Mandela achttien jaar gevangenzat.', 'Off its coast lies the island where Nelson Mandela was held for eighteen years.']],
    [['year', 1967, 'In welk jaar was de eerste harttransplantatie bij een mens, in Kaapstad?', 'In which year was the first human heart transplant, in Cape Town?', 'Heart transplantation'],
      ['year', 1652, 'In welk jaar begon Jan van Riebeeck zijn post in Kaapstad?', 'In which year did Jan van Riebeeck set up his station in Cape Town?', 'Cape Town']]],
  ['ZAF', 2, 'Johannesburg', -26.204, 28.047, [
    ['Deze stad ontstond door een goudkoorts.', 'This city was born of a gold rush.'],
    ['In één straat in Soweto, een deel van deze stad, woonden twee winnaars van de Nobelprijs voor de Vrede.', 'Two winners of the Nobel Peace Prize lived on the same street in Soweto, part of this city.']],
    [['year', 1886, 'In welk jaar werd Johannesburg gesticht?', 'In which year was Johannesburg founded?', 'Johannesburg']]],
  ['KEN', 2, 'Nairobi', -1.286, 36.817, [
    ['Naast de wolkenkrabbers ligt hier een nationaal park met leeuwen en neushoorns.', 'A national park with lions and rhinos lies next to the skyscrapers here.'],
    ['De naam komt uit het Masai en betekent "koel water".', 'The name comes from Maasai and means "cool water".']],
    [['year', 1899, 'In welk jaar werd Nairobi gesticht, als spoorwegdepot?', 'In which year was Nairobi founded, as a railway depot?', 'Nairobi'],
      ['m', 1795, 'Hoe hoog boven zee ligt Nairobi?', 'How high above sea level is Nairobi?', 'Nairobi']]],
  ['ETH', 3, ['Addis Abeba', 'Addis Ababa'], 9.03, 38.74, [
    ['De naam van deze hoofdstad betekent "nieuwe bloem".', 'The name of this capital means "new flower".'],
    ['De Afrikaanse Unie heeft hier haar hoofdkantoor.', 'The African Union has its headquarters here.']],
    [['year', 1886, 'In welk jaar werd Addis Abeba gesticht?', 'In which year was Addis Ababa founded?', 'Addis Ababa'],
      ['m', 2355, 'Hoe hoog boven zee ligt Addis Abeba?', 'How high above sea level is Addis Ababa?', 'Addis Ababa']]],
  ['NGA', 2, 'Lagos', 6.455, 3.394, [
    ['Dit is het hart van Nollywood, dat elk jaar duizenden films maakt.', 'This is the heart of Nollywood, which makes thousands of films a year.'],
    ['Deze stad was de hoofdstad tot Abuja het overnam. De naam is Portugees voor "meren".', 'This city was the capital until Abuja took over. The name is Portuguese for "lakes".']],
    [['year', 1991, 'In welk jaar verhuisde de hoofdstad van Lagos naar Abuja?', 'In which year did the capital move from Lagos to Abuja?', 'Lagos']]],
  ['GHA', 3, 'Accra', 5.56, -0.205, [
    ['Mensen worden hier soms begraven in een kist in de vorm van een vis, auto of schoen.', 'People here are sometimes buried in coffins shaped like a fish, a car or a shoe.'],
    ['Op een groot plein staat hier een poort met een zwarte ster, voor de onafhankelijkheid.', 'A gate with a black star stands on a huge square here, marking independence.']],
    [['year', 1877, 'In welk jaar werd Accra de hoofdstad van de Britse Goudkust?', 'In which year did Accra become the capital of the British Gold Coast?', 'Accra']]],
  ['SEN', 2, 'Dakar', 14.693, -17.447, [
    ['Dit is de westelijkste stad van het Afrikaanse vasteland.', 'This is the westernmost city on the African mainland.'],
    ['Een beroemde woestijnrally had hier jarenlang zijn finish.', 'A famous desert rally finished here for years.']],
    [['m', 50, 'Hoe hoog is het standbeeld van de Afrikaanse Renaissance in Dakar?', 'How tall is the African Renaissance statue in Dakar?', 'African Renaissance Monument']]],
  ['TZA', 3, 'Dar es Salaam', -6.816, 39.28, [
    ['De Arabische naam van deze stad betekent "huis van de vrede".', 'The Arabic name of this city means "abode of peace".'],
    ['Van deze havenstad vertrekken de veerboten naar Zanzibar.', 'Ferries to Zanzibar leave from this port.']],
    [['year', 1974, 'In welk jaar werd besloten de hoofdstad van Dar es Salaam naar Dodoma te verplaatsen?', 'In which year was it decided to move the capital from Dar es Salaam to Dodoma?', 'Dodoma']]],
  ['MLI', 2, ['Timboektoe', 'Timbuktu'], 16.773, -3.009, [
    ['De naam van deze woestijnstad staat in veel talen voor "heel ver weg".', 'In many languages the name of this desert city stands for "very far away".'],
    ['Families bewaren hier al eeuwen oude handschriften over sterrenkunde en recht.', 'Families here have kept ancient manuscripts on astronomy and law for centuries.']],
    [['year', 1988, 'In welk jaar kwam Timboektoe op de Werelderfgoedlijst?', 'In which year did Timbuktu become a World Heritage Site?', 'Timbuktu']], { alt: ['Tombouctou'] }],
  ['RWA', 3, 'Kigali', -1.944, 30.062, [
    ['Elke laatste zaterdag van de maand maken de bewoners hier samen de straten schoon.', 'On the last Saturday of every month residents clean the streets together here.'],
    ['Deze heuvelachtige hoofdstad geldt als een van de schoonste steden van Afrika.', 'This hilly capital is known as one of the cleanest cities in Africa.']],
    [['year', 1907, 'In welk jaar werd Kigali gesticht?', 'In which year was Kigali founded?', 'Kigali']]],
  ['MDG', 3, 'Antananarivo', -18.91, 47.525, [
    ['De naam betekent "stad van de duizend", naar de soldaten die haar bewaakten.', 'The name means "city of the thousand", after the soldiers who guarded it.'],
    ['Deze hoofdstad van een groot eiland ligt op heuvels, tussen de rijstvelden.', 'This capital of a large island lies on hills among rice fields.']],
    [['m', 1280, 'Hoe hoog boven zee ligt het centrum van Antananarivo?', 'How high above sea level is the centre of Antananarivo?', 'Antananarivo']], { alt: ['Tananarive', 'Tana'] }],
  ['NAM', 3, 'Windhoek', -22.57, 17.084, [
    ['Deze stad maakte als eerste ter wereld op grote schaal drinkwater van rioolwater.', 'This was the first city in the world to turn sewage into drinking water on a large scale.'],
    ['Tussen de moderne gebouwen staat hier een Duitse kerk uit de koloniale tijd.', 'A German church from colonial days stands among the modern buildings here.']],
    [['year', 1968, 'In welk jaar begon Windhoek drinkwater van rioolwater te maken?', 'In which year did Windhoek start turning sewage into drinking water?', 'Water supply and sanitation in Namibia']]],
  // ------------------------------------------------------------------------------------------------ Asia
  ['JPN', 1, ['Tokio', 'Tokyo'], 35.69, 139.692, [
    ['Het drukste treinstation ter wereld, Shinjuku, ligt in deze stad.', 'The busiest railway station in the world, Shinjuku, is in this city.'],
    ['Tot 1868 heette deze stad Edo.', 'Until 1868 this city was called Edo.']],
    [['m', 634, 'Hoe hoog is de Skytree in Tokio?', 'How tall is the Tokyo Skytree?', 'Tokyo Skytree'],
      ['year', 1964, 'In welk jaar waren de eerste Olympische Spelen in Tokio?', 'In which year did Tokyo first host the Olympic Games?', '1964 Summer Olympics']]],
  ['JPN', 2, 'Kyoto', 35.012, 135.768, [
    ['Nintendo begon hier als maker van speelkaarten.', 'Nintendo started here as a maker of playing cards.'],
    ['Deze voormalige keizerstad heeft ongeveer zestienhonderd boeddhistische tempels.', 'This former imperial city has about sixteen hundred Buddhist temples.']],
    [['year', 1889, 'In welk jaar werd Nintendo in Kyoto opgericht?', 'In which year was Nintendo founded in Kyoto?', 'Nintendo'],
      ['year', 794, 'In welk jaar werd Kyoto de hoofdstad van Japan?', 'In which year did Kyoto become the capital of Japan?', 'Kyoto']]],
  ['JPN', 2, 'Osaka', 34.694, 135.502, [
    ['Het eerste capsulehotel ter wereld ging in deze stad open.', 'The world’s first capsule hotel opened in this city.'],
    ['Deze stad heet de keuken van het land en is beroemd om balletjes met octopus.', 'This city is called the nation’s kitchen and is famous for octopus balls.']],
    [['year', 1970, 'In welk jaar was de eerste wereldtentoonstelling in Osaka?', 'In which year did Osaka first host the world’s fair?', 'Expo \'70'],
      ['year', 1979, 'In welk jaar ging het eerste capsulehotel open, in Osaka?', 'In which year did the first capsule hotel open, in Osaka?', 'Capsule hotel']]],
  ['JPN', 2, 'Hiroshima', 34.385, 132.455, [
    ['Dit was de eerste stad waarop een atoombom viel.', 'This was the first city hit by an atomic bomb.'],
    ['De vlam in het herdenkingspark blijft hier branden tot er geen kernwapens meer zijn.', 'The flame in its memorial park will burn until there are no more nuclear weapons.']],
    [['year', 1964, 'In welk jaar werd de vredesvlam in Hiroshima ontstoken?', 'In which year was the Flame of Peace in Hiroshima lit?', 'Hiroshima Peace Memorial Park']]],
  ['CHN', 1, ['Peking', 'Beijing'], 39.904, 116.407, [
    ['Dit was de eerste stad met zowel de Zomerspelen als de Winterspelen.', 'This was the first city to host both the Summer and the Winter Olympics.'],
    ['Achter de muren van de Verboden Stad woonden hier 24 keizers.', 'Twenty-four emperors lived behind the walls of the Forbidden City here.']],
    [['year', 1420, 'In welk jaar was de Verboden Stad in Peking klaar?', 'In which year was the Forbidden City in Beijing completed?', 'Forbidden City'],
      ['year', 2008, 'In welk jaar waren de Zomerspelen in Peking?', 'In which year did Beijing host the Summer Olympics?', '2008 Summer Olympics']]],
  ['CHN', 1, 'Shanghai', 31.23, 121.474, [
    ['Een magneetzweeftrein verbindt hier het vliegveld met de stad.', 'A magnetic levitation train links the airport with the city here.'],
    ['De naam van deze havenstad betekent letterlijk "op zee".', 'The name of this port literally means "upon the sea".']],
    [['m', 632, 'Hoe hoog is de Shanghai Tower?', 'How tall is the Shanghai Tower?', 'Shanghai Tower'],
      ['year', 2010, 'In welk jaar was de wereldtentoonstelling in Shanghai?', 'In which year did Shanghai host the world’s fair?', 'Expo 2010']], { alt: ['Sjanghai'] }],
  ['CHN', 2, ['Xi’an', 'Xi’an'], 34.341, 108.94, [
    ['Boeren vonden hier bij het graven van een put een leger van klei.', 'Farmers digging a well near here found an army made of clay.'],
    ['Bij deze oude keizerstad begon de Zijderoute.', 'The Silk Road began at this old imperial city.']],
    [['year', 1974, 'In welk jaar werd het terracottaleger bij Xi’an ontdekt?', 'In which year was the Terracotta Army near Xi’an discovered?', 'Terracotta Army']], { alt: ['Xian'], wiki: 'Xi\'an' }],
  ['CHN', 3, 'Harbin', 45.75, 126.633, [
    ['Elke winter verrijst hier een verlichte stad van ijs en sneeuw.', 'A glowing city of ice and snow is built here every winter.'],
    ['Russen bouwden hier een spoorwegstad. Er staat nog een kerk met uivormige koepel.', 'Russians built a railway town here. A church with an onion dome still stands.']],
    [['year', 1898, 'In welk jaar ontstond het moderne Harbin, met de komst van de spoorlijn?', 'In which year was modern Harbin founded, with the arrival of the railway?', 'Harbin']]],
  ['TWN', 2, 'Taipei', 25.038, 121.565, [
    ['In een wolkenkrabber hangt hier een bal van 660 ton tegen het schommelen bij storm.', 'A 660-tonne ball hangs inside a skyscraper here to steady it in storms.'],
    ['Vuilniswagens spelen hier Für Elise, zodat mensen weten dat ze hun afval moeten brengen.', 'Garbage trucks play Für Elise here so people know to bring out their waste.']],
    [['m', 508, 'Hoe hoog is wolkenkrabber Taipei 101?', 'How tall is the skyscraper Taipei 101?', 'Taipei 101']]],
  ['KOR', 1, 'Seoul', 37.566, 126.978, [
    ['De wijk Gangnam in deze stad werd wereldberoemd door een popliedje.', 'A pop song made the district of Gangnam in this city world famous.'],
    ['Een snelweg werd hier gesloopt om een oude beek terug te brengen.', 'A motorway was torn down here to bring back an old stream.']],
    [['year', 1988, 'In welk jaar waren de Olympische Spelen in Seoul?', 'In which year did Seoul host the Olympic Games?', '1988 Summer Olympics'],
      ['count', 123, 'Hoeveel verdiepingen heeft de Lotte World Tower in Seoul?', 'How many floors does the Lotte World Tower in Seoul have?', 'Lotte World Tower']]],
  ['PRK', 3, 'Pyongyang', 39.02, 125.755, [
    ['Een piramidevormig hotel van 105 verdiepingen staat hier al tientallen jaren leeg.', 'A pyramid-shaped hotel of 105 storeys has stood empty here for decades.'],
    ['Deze gesloten hoofdstad heeft een van de diepste metro’s ter wereld.', 'This closed-off capital has one of the deepest metro systems in the world.']],
    [['year', 1987, 'In welk jaar begon de bouw van het Ryugyong-hotel in Pyongyang?', 'In which year did work on the Ryugyong Hotel in Pyongyang begin?', 'Ryugyong Hotel'],
      ['m', 330, 'Hoe hoog is het Ryugyong-hotel in Pyongyang?', 'How tall is the Ryugyong Hotel in Pyongyang?', 'Ryugyong Hotel']]],
  ['THA', 1, 'Bangkok', 13.75, 100.5, [
    ['De volledige naam van deze stad telt in de eigen taal meer dan 160 letters.', 'In the local language the full name of this city has more than 160 letters.'],
    ['In een tempel ligt hier een vergulde Boeddha van 46 meter lang.', 'A gilded Buddha 46 metres long lies in a temple here.']],
    [['year', 1782, 'In welk jaar werd Bangkok de hoofdstad van Siam?', 'In which year did Bangkok become the capital of Siam?', 'Bangkok']]],
  ['VNM', 2, 'Hanoi', 21.028, 105.834, [
    ['Straten in de oude wijk heten hier naar wat er werd verkocht: zijde, zilver, papier.', 'Streets in the old quarter are named after what was sold there: silk, silver, paper.'],
    ['In een smalle straat rijdt de trein hier vlak langs de huizen en terrasjes.', 'A train passes right by the houses and cafés in a narrow street here.']],
    [['year', 1010, 'In welk jaar werd Hanoi, toen Thăng Long, de hoofdstad?', 'In which year did Hanoi, then Thăng Long, become the capital?', 'Hanoi']]],
  ['VNM', 2, ['Ho Chi Minhstad', 'Ho Chi Minh City'], 10.777, 106.701, [
    ['Deze stad kreeg na een oorlog de naam van een revolutieleider.', 'After a war this city was given the name of a revolutionary leader.'],
    ['Vlakbij liggen de tunnels van Cu Chi, waar strijders zich onder de grond verstopten.', 'The tunnels of Cu Chi, where fighters hid underground, are nearby.']],
    [['m', 461, 'Hoe hoog is Landmark 81 in Ho Chi Minhstad?', 'How tall is Landmark 81 in Ho Chi Minh City?', 'Landmark 81']], { alt: ['Saigon', 'Ho Chi Minh'] }],
  ['KHM', 3, 'Phnom Penh', 11.556, 104.928, [
    ['Hier komt een rivier uit in de Mekong die elk jaar van richting verandert.', 'A river that changes direction every year meets the Mekong here.'],
    ['De vloer van een pagode bij het koninklijk paleis is hier bedekt met zilveren tegels.', 'The floor of a pagoda by the royal palace here is covered in silver tiles.']],
    []],
  ['SGP', 1, 'Singapore', 1.29, 103.85, [
    ['De verkoop van kauwgom is hier sinds 1992 verboden.', 'Selling chewing gum has been banned here since 1992.'],
    ['Op het vliegveld staat hier de hoogste overdekte waterval ter wereld.', 'The airport here has the tallest indoor waterfall in the world.']],
    [['year', 1965, 'In welk jaar werd Singapore onafhankelijk van Maleisië?', 'In which year did Singapore become independent from Malaysia?', 'Singapore'],
      ['m', 165, 'Hoe hoog is het reuzenrad Singapore Flyer?', 'How tall is the Singapore Flyer?', 'Singapore Flyer']], { wiki: 'Marina Bay, Singapore' }],
  ['MYS', 1, 'Kuala Lumpur', 3.139, 101.687, [
    ['Een brug verbindt hier op de 41e verdieping twee gelijke torens.', 'A bridge on the 41st floor links two identical towers here.'],
    ['De naam van deze hoofdstad betekent ongeveer "modderige samenvloeiing".', 'The name of this capital means roughly "muddy confluence".']],
    [['m', 452, 'Hoe hoog zijn de Petronas Towers in Kuala Lumpur?', 'How tall are the Petronas Towers in Kuala Lumpur?', 'Petronas Towers'],
      ['m', 421, 'Hoe hoog is de televisietoren van Kuala Lumpur?', 'How tall is the KL Tower in Kuala Lumpur?', 'Kuala Lumpur Tower']]],
  ['IDN', 2, 'Jakarta', -6.175, 106.827, [
    ['Deze stad zakt zo snel dat het land een nieuwe hoofdstad bouwt op Borneo.', 'This city is sinking so fast that the country is building a new capital on Borneo.'],
    ['Onder de Nederlanders heette deze stad Batavia.', 'Under the Dutch this city was called Batavia.']],
    [['year', 1619, 'In welk jaar maakte Jan Pieterszoon Coen van Jakarta Batavia?', 'In which year did Jan Pieterszoon Coen turn Jakarta into Batavia?', 'Batavia, Dutch East Indies'],
      ['m', 132, 'Hoe hoog is het Nationaal Monument in Jakarta?', 'How tall is the National Monument in Jakarta?', 'National Monument (Indonesia)']], { alt: ['Djakarta'] }],
  ['PHL', 2, 'Manila', 14.6, 120.984, [
    ['Hier ligt de oudste Chinatown ter wereld.', 'The oldest Chinatown in the world is here.'],
    ['Kleurige jeepneys, ooit gemaakt van legerjeeps, rijden hier als bus.', 'Colourful jeepneys, first made from army jeeps, serve as buses here.']],
    [['year', 1594, 'In welk jaar ontstond Binondo, de Chinatown van Manila?', 'In which year was Binondo, the Chinatown of Manila, founded?', 'Binondo'],
      ['year', 1571, 'In welk jaar stichtten Spanjaarden het moderne Manila?', 'In which year did the Spanish found modern Manila?', 'Manila']]],
  ['IND', 1, 'Mumbai', 19.076, 72.878, [
    ['Dit is de thuisstad van Bollywood.', 'This is the home of Bollywood.'],
    ['Duizenden dabbawala’s brengen hier elke dag warme lunches van huis naar kantoor.', 'Thousands of dabbawalas carry hot lunches from homes to offices here every day.']],
    [['year', 1995, 'In welk jaar kreeg Bombay officieel de naam Mumbai?', 'In which year was Bombay officially renamed Mumbai?', 'Mumbai'],
      ['year', 1924, 'In welk jaar ging de Gateway of India in Mumbai open?', 'In which year was the Gateway of India in Mumbai opened?', 'Gateway of India']], { alt: ['Bombay'] }],
  ['IND', 2, 'New Delhi', 28.614, 77.209, [
    ['Britse architecten ontwierpen deze hoofdstad met brede lanen, naast een veel oudere stad.', 'British architects designed this capital with broad avenues, next to a much older city.'],
    ['De Lotustempel heeft hier de vorm van een bloem met 27 marmeren bladeren.', 'The Lotus Temple here is shaped like a flower with 27 marble petals.']],
    [['year', 1931, 'In welk jaar werd New Delhi ingewijd als hoofdstad?', 'In which year was New Delhi inaugurated as the capital?', 'New Delhi'],
      ['m', 42, 'Hoe hoog is de India Gate in New Delhi?', 'How tall is India Gate in New Delhi?', 'India Gate']], { alt: ['Delhi'] }],
  ['IND', 2, 'Jaipur', 26.912, 75.787, [
    ['Deze stad werd roze geverfd en heet daarom de Roze Stad.', 'This city was painted pink and is therefore called the Pink City.'],
    ['Het Paleis der Winden heeft hier honderden raampjes, zodat hofdames ongezien naar buiten konden kijken.', 'The Palace of Winds here has hundreds of small windows so royal ladies could look out unseen.']],
    [['year', 1727, 'In welk jaar werd Jaipur gesticht?', 'In which year was Jaipur founded?', 'Jaipur'],
      ['count', 953, 'Hoeveel raampjes heeft het Paleis der Winden in Jaipur?', 'How many small windows does the Palace of Winds in Jaipur have?', 'Hawa Mahal']]],
  ['IND', 3, 'Varanasi', 25.318, 82.974, [
    ['Hindoes komen hier baden in de Ganges en cremeren er hun doden aan de oever.', 'Hindus bathe in the Ganges here and cremate their dead on its banks.'],
    ['Vlak bij deze heilige stad hield Boeddha zijn eerste preek.', 'Buddha gave his first sermon close to this holy city.']],
    [['count', 84, 'Hoeveel ghats (trappen naar de Ganges) heeft Varanasi?', 'How many ghats (steps down to the Ganges) does Varanasi have?', 'Ghats in Varanasi']], { alt: ['Benares'] }],
  ['NPL', 2, 'Kathmandu', 27.717, 85.324, [
    ['Voor de meeste beklimmers van de Mount Everest begint de reis in deze stad.', 'For most climbers of Mount Everest the journey starts in this city.'],
    ['Een jong meisje wordt hier vereerd als levende godin, de Kumari.', 'A young girl is worshipped here as a living goddess, the Kumari.']],
    [['m', 1400, 'Hoe hoog boven zee ligt Kathmandu ongeveer?', 'Roughly how high above sea level is Kathmandu?', 'Kathmandu']]],
  ['BTN', 3, 'Thimphu', 27.472, 89.639, [
    ['In deze hoofdstad staan geen verkeerslichten. Agenten regelen het verkeer met de hand.', 'This capital has no traffic lights. Police officers direct traffic by hand.'],
    ['Een reusachtige vergulde Boeddha kijkt hier uit over het dal, in een koninkrijk in de Himalaya.', 'A giant gilded Buddha looks out over the valley here, in a Himalayan kingdom.']],
    [['year', 1961, 'In welk jaar werd Thimphu officieel de hoofdstad van Bhutan?', 'In which year did Thimphu officially become the capital of Bhutan?', 'Thimphu']]],
  ['MNG', 3, ['Ulaanbaatar', 'Ulaanbaatar'], 47.92, 106.917, [
    ['Dit is de koudste hoofdstad ter wereld.', 'This is the coldest capital in the world.'],
    ['Deze stad begon als nomadenklooster dat tientallen keren verhuisde.', 'This city began as a nomadic monastery that moved dozens of times.']],
    [['year', 1924, 'In welk jaar kreeg Ulaanbaatar zijn huidige naam?', 'In which year did Ulaanbaatar get its present name?', 'Ulaanbaatar'],
      ['year', 1639, 'In welk jaar werd Ulaanbaatar gesticht, als klooster in tenten?', 'In which year was Ulaanbaatar founded, as a monastery in tents?', 'Ulaanbaatar']], { alt: ['Ulan Bator', 'Oelan Bator'] }],
  ['ARE', 1, 'Dubai', 25.205, 55.271, [
    ['Hier staat het hoogste gebouw ter wereld.', 'The tallest building in the world stands here.'],
    ['Voor de kust ligt een kunstmatig eiland in de vorm van een palmboom.', 'An artificial island shaped like a palm tree lies off the coast here.']],
    [['m', 828, 'Hoe hoog is de Burj Khalifa in Dubai?', 'How tall is the Burj Khalifa in Dubai?', 'Burj Khalifa'],
      ['year', 2010, 'In welk jaar ging de Burj Khalifa in Dubai open?', 'In which year did the Burj Khalifa in Dubai open?', 'Burj Khalifa']]],
  ['ARE', 2, 'Abu Dhabi', 24.454, 54.377, [
    ['Het Louvre uit Parijs heeft in deze stad een zustermuseum.', 'The Louvre in Paris has a sister museum in this city.'],
    ['In de grote witte moskee ligt hier een van de grootste handgeknoopte tapijten ter wereld.', 'The great white mosque here has one of the largest hand-knotted carpets in the world.']],
    [['year', 2017, 'In welk jaar ging het Louvre in Abu Dhabi open?', 'In which year did the Louvre Abu Dhabi open?', 'Louvre Abu Dhabi']]],
  ['QAT', 2, 'Doha', 25.286, 51.533, [
    ['Bij deze hoofdstad werd Argentinië in 2022 wereldkampioen voetbal.', 'Argentina became football world champions just outside this capital in 2022.'],
    ['Architect I.M. Pei ontwierp hier een museum voor islamitische kunst op een eigen eiland.', 'The architect I. M. Pei designed a museum of Islamic art on its own island here.']],
    [['year', 2008, 'In welk jaar ging het Museum voor Islamitische Kunst in Doha open?', 'In which year did the Museum of Islamic Art in Doha open?', 'Museum of Islamic Art, Doha']]],
  ['SAU', 1, ['Mekka', 'Mecca'], 21.423, 39.826, [
    ['Moslims over de hele wereld bidden in de richting van deze stad.', 'Muslims all over the world pray towards this city.'],
    ['Naast de grote moskee staat hier een toren met de grootste klok ter wereld.', 'A tower with the largest clock face in the world stands next to the great mosque here.']],
    [['m', 601, 'Hoe hoog is de klokkentoren van Mekka?', 'How tall is the clock tower of Mecca?', 'The Clock Towers']], { alt: ['Makkah'] }],
  ['ISR', 2, 'Tel Aviv', 32.08, 34.78, [
    ['De Witte Stad telt hier duizenden gebouwen in Bauhausstijl.', 'The White City here has thousands of buildings in Bauhaus style.'],
    ['Bij de stichting werden de kavels hier verloot met schelpen.', 'When this city was founded, plots were raffled off using seashells.']],
    [['year', 1909, 'In welk jaar werd Tel Aviv gesticht?', 'In which year was Tel Aviv founded?', 'Tel Aviv']], { alt: ['Tel Aviv-Jaffa'] }],
  ['JOR', 3, 'Amman', 31.955, 35.945, [
    ['In de oudheid heette deze stad Philadelphia.', 'In antiquity this city was called Philadelphia.'],
    ['Midden in deze hoofdstad ligt een Romeins theater.', 'A Roman theatre lies in the middle of this capital.']],
    [['count', 6000, 'Hoeveel mensen passen er in het Romeinse theater van Amman?', 'How many people does the Roman theatre of Amman seat?', 'Roman Theater (Amman)']]],
  ['IRQ', 2, ['Bagdad', 'Baghdad'], 33.315, 44.366, [
    ['Een kalief bouwde deze stad in de achtste eeuw als een volmaakte cirkel.', 'A caliph built this city as a perfect circle in the eighth century.'],
    ['Veel verhalen uit Duizend-en-een-nacht spelen zich af in deze stad aan de Tigris.', 'Many tales from the Thousand and One Nights are set in this city on the Tigris.']],
    [['year', 762, 'In welk jaar werd Bagdad gesticht?', 'In which year was Baghdad founded?', 'Baghdad']]],
  ['IRN', 2, ['Teheran', 'Tehran'], 35.689, 51.389, [
    ['Vanuit deze miljoenenstad gaat een kabelbaan naar de skipistes van het Elboersgebergte.', 'A cable car runs from this huge city to the ski slopes of the Alborz mountains.'],
    ['De Azadi-toren, een poort van wit marmer, is het symbool van deze hoofdstad.', 'The Azadi Tower, a gate of white marble, is the symbol of this capital.']],
    [['m', 435, 'Hoe hoog is de Milad-toren in Teheran?', 'How tall is the Milad Tower in Tehran?', 'Milad Tower'],
      ['m', 45, 'Hoe hoog is de Azadi-toren in Teheran?', 'How tall is the Azadi Tower in Tehran?', 'Azadi Tower']]],
  ['IRN', 3, 'Isfahan', 32.654, 51.668, [
    ['Een oud gezegde noemt deze stad "de helft van de wereld".', 'An old saying calls this city "half the world".'],
    ['Een brug uit 1602 met een lange rij bogen verbindt hier de oevers van de Zayandeh.', 'A bridge from 1602 with a long row of arches crosses the Zayandeh here.']],
    [['count', 33, 'Hoeveel bogen heeft de brug Si-o-se-pol in Isfahan?', 'How many arches does the Si-o-se-pol bridge in Isfahan have?', 'Si-o-se-pol']], { alt: ['Esfahan'] }],
  ['UZB', 2, 'Samarkand', 39.654, 66.976, [
    ['Drie betegelde koranscholen staan hier rond het plein Registan, aan de oude Zijderoute.', 'Three tiled madrasas surround the Registan square here, on the old Silk Road.'],
    ['Veroveraar Timoer Lenk maakte deze stad tot zijn hoofdstad en ligt er begraven.', 'The conqueror Timur made this city his capital and is buried here.']],
    [['year', -329, 'In welk jaar veroverde Alexander de Grote Samarkand?', 'In which year did Alexander the Great conquer Samarkand?', 'Samarkand']]],
  ['KAZ', 3, 'Astana', 51.169, 71.449, [
    ['Deze hoofdstad droeg van 2019 tot 2022 de voornaam van een oud-president.', 'From 2019 to 2022 this capital carried the first name of a former president.'],
    ['De naam van deze stad op de steppe betekent gewoon "hoofdstad".', 'The name of this city on the steppe simply means "capital".']],
    [['year', 1997, 'In welk jaar werd Astana de hoofdstad van Kazachstan?', 'In which year did Astana become the capital of Kazakhstan?', 'Astana']], { alt: ['Nur-Sultan'] }],
  ['GEO', 3, 'Tbilisi', 41.715, 44.827, [
    ['De naam van deze stad komt van het woord voor "warm", naar de zwavelbaden.', 'The name of this city comes from the word for "warm", after its sulphur baths.'],
    ['Een aluminium vrouw kijkt hier uit over de stad, met wijn voor vrienden en een zwaard voor vijanden.', 'An aluminium woman watches over the city, with wine for friends and a sword for enemies.']],
    [['m', 20, 'Hoe hoog is het standbeeld Kartlis Deda in Tbilisi?', 'How tall is the Kartlis Deda statue in Tbilisi?', 'Kartlis Deda']], { alt: ['Tiflis'] }],
  ['AZE', 3, ['Bakoe', 'Baku'], 40.409, 49.867, [
    ['Dit is de laagstgelegen hoofdstad ter wereld: ze ligt onder zeeniveau.', 'This is the lowest-lying capital in the world: it is below sea level.'],
    ['Drie wolkenkrabbers in de vorm van vlammen staan hier aan de Kaspische Zee.', 'Three flame-shaped skyscrapers stand here by the Caspian Sea.']],
    [['m', 28, 'Hoeveel meter onder zeeniveau ligt Bakoe?', 'How many metres below sea level is Baku?', 'Baku']]],
  ['PAK', 3, 'Lahore', 31.55, 74.344, [
    ['Bij deze stad sluiten soldaten van twee landen elke avond met veel vertoon de grens.', 'Near this city, soldiers of two countries close the border with great show every evening.'],
    ['Een Mogolkeizer bouwde hier de Badshahi-moskee van rode zandsteen.', 'A Mughal emperor built the red sandstone Badshahi Mosque here.']],
    [['year', 1673, 'In welk jaar was de Badshahi-moskee in Lahore klaar?', 'In which year was the Badshahi Mosque in Lahore completed?', 'Badshahi Mosque']]],
  ['MMR', 3, 'Yangon', 16.8, 96.15, [
    ['De Shwedagonpagode, bedekt met goud, torent boven deze stad uit.', 'The Shwedagon Pagoda, covered in gold, towers over this city.'],
    ['Dit is de grootste stad van het land, maar al jaren niet meer de hoofdstad.', 'This is the largest city in the country, but it stopped being the capital years ago.']],
    [['year', 2006, 'In welk jaar werd Naypyidaw de hoofdstad in plaats van Yangon?', 'In which year did Naypyidaw replace Yangon as the capital?', 'Yangon']], { alt: ['Rangoon'] }],
  // ------------------------------------------------------------------------------------------------ North America
  ['USA', 1, ['New York', 'New York'], 40.713, -74.006, [
    ['Nederlanders stichtten hier in de zeventiende eeuw Nieuw-Amsterdam.', 'The Dutch founded New Amsterdam here in the seventeenth century.'],
    ['Een groen koperen beeld heet schepen hier welkom. Het was een geschenk van Frankrijk.', 'A green copper statue welcomes ships here. It was a gift from France.']],
    [['year', 1886, 'In welk jaar werd het Vrijheidsbeeld in New York onthuld?', 'In which year was the Statue of Liberty in New York unveiled?', 'Statue of Liberty'],
      ['year', 1904, 'In welk jaar reed de eerste metro in New York?', 'In which year did the New York City Subway open?', 'New York City Subway'],
      ['count', 102, 'Hoeveel verdiepingen heeft het Empire State Building in New York?', 'How many storeys does the Empire State Building in New York have?', 'Empire State Building']], { alt: ['New York City', 'NYC'], wiki: 'New York City' }],
  ['USA', 1, 'Los Angeles', 34.052, -118.244, [
    ['Op een heuvel in deze stad stond ooit reclame voor huizen: Hollywoodland.', 'A hill in this city once carried an advert for houses: Hollywoodland.'],
    ['De naam van deze stad is Spaans voor "de engelen".', 'The name of this city is Spanish for "the angels".']],
    [['year', 1923, 'In welk jaar werden de Hollywood-letters in Los Angeles geplaatst?', 'In which year was the Hollywood Sign in Los Angeles put up?', 'Hollywood Sign'],
      ['year', 1984, 'In welk jaar waren de Olympische Spelen voor de tweede keer in Los Angeles?', 'In which year did Los Angeles host its second Olympic Games?', '1984 Summer Olympics']], { alt: ['LA', 'L.A.'] }],
  ['USA', 1, 'Chicago', 41.878, -87.63, [
    ['Hier werd het gebouw neergezet dat vaak de eerste wolkenkrabber wordt genoemd.', 'The building often called the first skyscraper was built here.'],
    ['Ingenieurs lieten de rivier hier de andere kant op stromen. Op St. Patrick’s Day wordt hij groen.', 'Engineers made the river flow the other way here. On St Patrick’s Day it is dyed green.']],
    [['m', 442, 'Hoe hoog is de Willis Tower in Chicago?', 'How tall is the Willis Tower in Chicago?', 'Willis Tower'],
      ['year', 1871, 'In welk jaar was de grote brand van Chicago?', 'In which year was the Great Chicago Fire?', 'Great Chicago Fire']]],
  ['USA', 1, 'San Francisco', 37.775, -122.419, [
    ['Op een eiland in de baai ligt hier de oude gevangenis Alcatraz.', 'The old prison of Alcatraz lies on an island in the bay here.'],
    ['Kabeltrams klimmen hier nog steeds steile straten op.', 'Cable cars still climb the steep streets here.']],
    [['year', 1937, 'In welk jaar ging de Golden Gate Bridge in San Francisco open?', 'In which year did the Golden Gate Bridge in San Francisco open?', 'Golden Gate Bridge'],
      ['m', 227, 'Hoe hoog zijn de torens van de Golden Gate Bridge in San Francisco?', 'How tall are the towers of the Golden Gate Bridge in San Francisco?', 'Golden Gate Bridge']]],
  ['USA', 1, 'Las Vegas', 36.17, -115.14, [
    ['Midden in de woestijn trouwen hier elk jaar tienduizenden stellen.', 'Tens of thousands of couples marry here every year, in the middle of the desert.'],
    ['De naam van deze casinostad betekent "de weiden".', 'The name of this casino city means "the meadows".']],
    [['year', 1905, 'In welk jaar werd Las Vegas gesticht?', 'In which year was Las Vegas founded?', 'Las Vegas'],
      ['m', 167, 'Hoe hoog is het reuzenrad High Roller in Las Vegas?', 'How tall is the High Roller wheel in Las Vegas?', 'High Roller (Ferris wheel)']]],
  ['USA', 1, ['Washington D.C.', 'Washington, D.C.'], 38.907, -77.037, [
    ['Deze hoofdstad hoort bij geen enkele staat.', 'This capital does not belong to any state.'],
    ['Hier staat de grootste bibliotheek ter wereld, die van het parlement.', 'The largest library in the world, that of parliament, is here.']],
    [['m', 169, 'Hoe hoog is de obelisk Washington Monument in Washington D.C.?', 'How tall is the Washington Monument in Washington, D.C.?', 'Washington Monument'],
      ['count', 132, 'Hoeveel kamers heeft het Witte Huis in Washington D.C.?', 'How many rooms does the White House in Washington, D.C. have?', 'White House']], { alt: ['Washington', 'Washington DC'] }],
  ['USA', 2, 'Miami', 25.774, -80.194, [
    ['Een zakenvrouw, Julia Tuttle, geldt als de stichter van deze stad.', 'A businesswoman, Julia Tuttle, is regarded as the founder of this city.'],
    ['Aan de rand van deze stad beginnen de moerassen van de Everglades.', 'The wetlands of the Everglades begin at the edge of this city.']],
    [['year', 1896, 'In welk jaar werd Miami officieel een stad?', 'In which year did Miami officially become a city?', 'Miami']]],
  ['USA', 2, 'New Orleans', 29.951, -90.072, [
    ['Dit is de geboortestad van de jazz.', 'This is the birthplace of jazz.'],
    ['Tijdens Mardi Gras gooien mensen hier kralenkettingen vanaf praalwagens.', 'During Mardi Gras people throw bead necklaces from floats here.']],
    [['year', 2005, 'In welk jaar zette orkaan Katrina New Orleans onder water?', 'In which year did Hurricane Katrina flood New Orleans?', 'Hurricane Katrina'],
      ['year', 1718, 'In welk jaar stichtten Fransen New Orleans?', 'In which year did the French found New Orleans?', 'New Orleans']]],
  ['USA', 2, 'Seattle', 47.606, -122.332, [
    ['De eerste vestiging van Starbucks ging in deze stad open.', 'The first Starbucks opened in this city.'],
    ['Op de markt gooien visverkopers hier de vis over de toonbank naar elkaar.', 'Fishmongers throw fish to each other over the counter at the market here.']],
    [['m', 184, 'Hoe hoog is de Space Needle in Seattle?', 'How tall is the Space Needle in Seattle?', 'Space Needle'],
      ['year', 1971, 'In welk jaar ging de eerste Starbucks open, in Seattle?', 'In which year did the first Starbucks open, in Seattle?', 'Starbucks']]],
  ['USA', 2, 'Honolulu', 21.307, -157.858, [
    ['Hier staat het enige koninklijke paleis van het land.', 'The only royal palace in the country stands here.'],
    ['Bij deze stad op een vulkanisch eiland ligt Pearl Harbor.', 'Pearl Harbor lies next to this city on a volcanic island.']],
    [['year', 1941, 'In welk jaar viel Japan Pearl Harbor bij Honolulu aan?', 'In which year did Japan attack Pearl Harbor near Honolulu?', 'Attack on Pearl Harbor']]],
  ['USA', 2, 'Boston', 42.36, -71.058, [
    ['Uit protest tegen de belasting werd hier een lading thee in de haven gegooid.', 'A cargo of tea was thrown into the harbour here in protest against a tax.'],
    ['De oudste jaarlijkse marathon ter wereld wordt in deze stad gelopen.', 'The world’s oldest annual marathon is run in this city.']],
    [['year', 1773, 'In welk jaar was de Boston Tea Party?', 'In which year was the Boston Tea Party?', 'Boston Tea Party'],
      ['year', 1897, 'In welk jaar was de eerste marathon van Boston?', 'In which year was the first Boston Marathon?', 'Boston Marathon']]],
  ['CAN', 1, 'Toronto', 43.653, -79.383, [
    ['Een toren in deze stad was ruim dertig jaar het hoogste vrijstaande bouwwerk ter wereld.', 'A tower in this city was the world’s tallest free-standing structure for over thirty years.'],
    ['Onder het centrum ligt hier een netwerk van winkelgangen van ongeveer dertig kilometer.', 'A network of about thirty kilometres of shopping passages lies beneath the centre here.']],
    [['m', 553, 'Hoe hoog is de CN Tower in Toronto?', 'How tall is the CN Tower in Toronto?', 'CN Tower'],
      ['year', 1976, 'In welk jaar ging de CN Tower in Toronto open?', 'In which year did the CN Tower in Toronto open?', 'CN Tower']]],
  ['CAN', 2, 'Vancouver', 49.283, -123.121, [
    ['Greenpeace begon in deze stad.', 'Greenpeace started in this city.'],
    ['Deze stad aan de Stille Oceaan heeft een bos op een schiereiland pal naast het centrum: Stanley Park.', 'This Pacific city has a forest on a peninsula right next to downtown: Stanley Park.']],
    [['year', 2010, 'In welk jaar waren de Winterspelen in Vancouver?', 'In which year did Vancouver host the Winter Olympics?', '2010 Winter Olympics'],
      ['year', 1971, 'In welk jaar vertrok de eerste Greenpeace-actie uit Vancouver?', 'In which year did the first Greenpeace campaign leave Vancouver?', 'Greenpeace']]],
  ['CAN', 2, 'Montreal', 45.502, -73.567, [
    ['Deze grote Franstalige stad ligt op een eiland in een rivier.', 'This large French-speaking city lies on an island in a river.'],
    ['Pas dertig jaar na de Olympische Spelen was het stadion hier afbetaald.', 'It took thirty years after the Olympics to pay off the stadium here.']],
    [['year', 1976, 'In welk jaar waren de Olympische Spelen in Montreal?', 'In which year did Montreal host the Olympic Games?', '1976 Summer Olympics'],
      ['year', 1642, 'In welk jaar werd Montreal gesticht?', 'In which year was Montreal founded?', 'Montreal']], { alt: ['Montréal'] }],
  ['CAN', 2, 'Ottawa', 45.421, -75.69, [
    ['Elk jaar krijgt deze stad tulpen uit Nederland, omdat prinses Margriet hier werd geboren.', 'This city gets tulips from the Netherlands every year because Princess Margriet was born here.'],
    ['In de winter wordt een kanaal door deze hoofdstad een kilometerslange schaatsbaan.', 'In winter a canal through this capital becomes a skating rink kilometres long.']],
    [['year', 1943, 'In welk jaar werd prinses Margriet in Ottawa geboren?', 'In which year was Princess Margriet born in Ottawa?', 'Princess Margriet of the Netherlands'],
      ['year', 1832, 'In welk jaar ging het Rideaukanaal in Ottawa open?', 'In which year did the Rideau Canal in Ottawa open?', 'Rideau Canal']]],
  ['MEX', 1, ['Mexico-Stad', 'Mexico City'], 19.433, -99.133, [
    ['Deze stad ligt op de bodem van een oud meer en zakt elk jaar verder weg.', 'This city lies on an old lake bed and sinks further every year.'],
    ['De Azteken bouwden hier hun hoofdstad Tenochtitlan.', 'The Aztecs built their capital Tenochtitlan here.']],
    [['m', 2240, 'Hoe hoog boven zee ligt Mexico-Stad?', 'How high above sea level is Mexico City?', 'Mexico City'],
      ['year', 1968, 'In welk jaar waren de Olympische Spelen in Mexico-Stad?', 'In which year did Mexico City host the Olympic Games?', '1968 Summer Olympics']], { alt: ['Mexico City', 'Ciudad de México', 'Mexico Stad'] }],
  ['MEX', 2, 'Cancún', 21.161, -86.851, [
    ['Deze badplaats werd rond 1970 vanaf nul gebouwd, speciaal voor toeristen.', 'This resort was built from scratch around 1970, especially for tourists.'],
    ['Voor de kust staan honderden beelden op de zeebodem, in een museum onder water.', 'Hundreds of statues stand on the seabed off the coast, in an underwater museum.']],
    []],
  ['CUB', 1, 'Havana', 23.114, -82.367, [
    ['Amerikaanse auto’s uit de jaren vijftig rijden hier nog altijd als taxi.', 'American cars from the 1950s still work as taxis here.'],
    ['Schrijver Ernest Hemingway woonde ruim twintig jaar bij deze Caribische hoofdstad.', 'The writer Ernest Hemingway lived near this Caribbean capital for over twenty years.']],
    [['year', 1519, 'In welk jaar kreeg Havana zijn huidige plek?', 'In which year was Havana founded at its present site?', 'Havana']], { alt: ['La Habana', 'Havanna'] }],
  ['JAM', 2, 'Kingston', 17.971, -76.793, [
    ['Bob Marley woonde en werkte hier. Zijn huis is nu een museum.', 'Bob Marley lived and worked here. His house is now a museum.'],
    ['Aan de overkant van de haven lag Port Royal, een piratenstad die deels in zee verdween.', 'Across the harbour lay Port Royal, a pirate town that partly vanished into the sea.']],
    [['year', 1692, 'In welk jaar verwoestte een aardbeving Port Royal, bij Kingston?', 'In which year did an earthquake destroy Port Royal, near Kingston?', '1692 Jamaica earthquake']], { wiki: 'Kingston, Jamaica' }],
  ['PAN', 2, ['Panama-Stad', 'Panama City'], 8.983, -79.517, [
    ['Schepen wachten hier op hun beurt om van de ene oceaan naar de andere te varen.', 'Ships wait here for their turn to sail from one ocean to the other.'],
    ['Piraat Henry Morgan plunderde deze stad. Daarna werd ze een paar kilometer verderop herbouwd.', 'The pirate Henry Morgan sacked this city. It was then rebuilt a few kilometres away.']],
    [['year', 1914, 'In welk jaar ging het Panamakanaal bij Panama-Stad open?', 'In which year did the Panama Canal near Panama City open?', 'Panama Canal'],
      ['year', 1671, 'In welk jaar plunderde Henry Morgan Panama-Stad?', 'In which year did Henry Morgan sack Panama City?', 'Panama City']], { alt: ['Panama City', 'Panama'] }],
  ['CRI', 3, 'San José', 9.933, -84.083, [
    ['In deze hoofdstad werd een kazerne een museum toen het land zijn leger afschafte.', 'A barracks in this capital became a museum when the country abolished its army.'],
    ['Dit was een van de eerste steden ter wereld met elektrische straatverlichting.', 'This was one of the first cities in the world with electric street lights.']],
    [['year', 1948, 'In welk jaar werd in San José het leger van Costa Rica afgeschaft?', 'In which year was the army of Costa Rica abolished in San José?', 'Costa Rica']], { alt: ['San Jose'], wiki: 'San José, Costa Rica' }],
  ['DOM', 3, 'Santo Domingo', 18.486, -69.931, [
    ['Dit is de oudste nog bewoonde Europese stad van Amerika.', 'This is the oldest European city in the Americas that is still inhabited.'],
    ['De eerste kathedraal van Amerika staat in deze Caribische hoofdstad.', 'The first cathedral in the Americas stands in this Caribbean capital.']],
    [['year', 1496, 'In welk jaar begon Bartolomeus Columbus de nederzetting Santo Domingo?', 'In which year did Bartholomew Columbus start the settlement of Santo Domingo?', 'Santo Domingo']]],
  // ------------------------------------------------------------------------------------------------ South America
  ['BRA', 1, 'Rio de Janeiro', -22.907, -43.173, [
    ['Een Christusbeeld kijkt vanaf een berg uit over deze stad.', 'A statue of Christ looks out over this city from a mountain.'],
    ['De naam van deze stad betekent "januaririvier".', 'The name of this city means "January river".']],
    [['year', 1931, 'In welk jaar was het Christusbeeld in Rio de Janeiro klaar?', 'In which year was the statue of Christ in Rio de Janeiro completed?', 'Christ the Redeemer (statue)'],
      ['m', 396, 'Hoe hoog is de Suikerbroodberg in Rio de Janeiro?', 'How high is Sugarloaf Mountain in Rio de Janeiro?', 'Sugarloaf Mountain']], { alt: ['Rio'] }],
  ['BRA', 2, 'São Paulo', -23.55, -46.633, [
    ['Nergens buiten Japan wonen zoveel mensen van Japanse afkomst als in deze stad.', 'No city outside Japan has so many people of Japanese descent.'],
    ['In deze miljoenenstad nemen rijke mensen de helikopter om files te vermijden.', 'In this giant city the rich take helicopters to avoid traffic jams.']],
    [['year', 1554, 'In welk jaar stichtten jezuïeten São Paulo?', 'In which year did Jesuits found São Paulo?', 'São Paulo']], { alt: ['Sao Paulo'] }],
  ['BRA', 2, 'Brasília', -15.794, -47.882, [
    ['Van boven lijkt de plattegrond van deze hoofdstad op een vliegtuig.', 'Seen from above, the plan of this capital looks like an aeroplane.'],
    ['Deze stad werd in een paar jaar gebouwd, midden in het niets.', 'This city was built in a few years in the middle of nowhere.']],
    [['year', 1960, 'In welk jaar werd Brasília de hoofdstad van Brazilië?', 'In which year did Brasília become the capital of Brazil?', 'Brasília']], { alt: ['Brasilia'] }],
  ['BRA', 3, 'Manaus', -3.119, -60.022, [
    ['Rubberbaronnen bouwden hier een operahuis midden in de jungle.', 'Rubber barons built an opera house here in the middle of the jungle.'],
    ['Bij deze stad stromen een zwarte en een bruine rivier kilometers naast elkaar zonder te mengen.', 'Near this city a black and a brown river flow side by side for kilometres without mixing.']],
    [['year', 1896, 'In welk jaar ging het operahuis van Manaus open?', 'In which year did the opera house of Manaus open?', 'Amazon Theatre']]],
  ['ARG', 1, 'Buenos Aires', -34.604, -58.382, [
    ['De tango ontstond in de volksbuurten van deze stad.', 'Tango was born in the working-class districts of this city.'],
    ['Een van de breedste straten ter wereld, de Avenida 9 de Julio, loopt door deze stad.', 'One of the widest avenues in the world, the Avenida 9 de Julio, runs through this city.']],
    [['m', 67, 'Hoe hoog is de obelisk van Buenos Aires?', 'How tall is the obelisk of Buenos Aires?', 'Obelisco de Buenos Aires'],
      ['year', 1913, 'In welk jaar ging de metro van Buenos Aires open?', 'In which year did the Buenos Aires metro open?', 'Buenos Aires Underground']]],
  ['ARG', 2, 'Ushuaia', -54.802, -68.303, [
    ['Deze stad noemt zich de zuidelijkste ter wereld, "het einde van de wereld".', 'This city calls itself the southernmost in the world, "the end of the world".'],
    ['De meeste cruises naar Antarctica vertrekken uit deze haven.', 'Most cruises to Antarctica leave from this port.']],
    [['year', 1884, 'In welk jaar werd Ushuaia gesticht?', 'In which year was Ushuaia founded?', 'Ushuaia']]],
  ['CHL', 2, 'Santiago', -33.449, -70.669, [
    ['Het hoogste gebouw van Zuid-Amerika staat in deze hoofdstad aan de voet van de Andes.', 'The tallest building in South America stands in this capital at the foot of the Andes.'],
    ['Een veroveraar, Pedro de Valdivia, stichtte deze stad bij een heuvel tussen twee rivierarmen.', 'A conquistador, Pedro de Valdivia, founded this city by a hill between two river branches.']],
    [['year', 1541, 'In welk jaar werd Santiago gesticht?', 'In which year was Santiago founded?', 'Santiago'],
      ['m', 300, 'Hoe hoog is de Gran Torre in Santiago?', 'How tall is the Gran Torre in Santiago?', 'Gran Torre Santiago']], { alt: ['Santiago de Chile'] }],
  ['CHL', 3, 'Valparaíso', -33.047, -71.613, [
    ['Oude liftjes op rails brengen je in deze havenstad de heuvels op.', 'Old funiculars carry you up the hills in this port city.'],
    ['Dichter Pablo Neruda had hier een huis met uitzicht over de baai.', 'The poet Pablo Neruda had a house here overlooking the bay.']],
    [['year', 2003, 'In welk jaar kwam Valparaíso op de Werelderfgoedlijst?', 'In which year did Valparaíso become a World Heritage Site?', 'Valparaíso']], { alt: ['Valparaiso'] }],
  ['PER', 2, 'Lima', -12.046, -77.043, [
    ['In deze hoofdstad aan zee regent het bijna nooit, want ze ligt in een woestijn.', 'It hardly ever rains in this seaside capital, because it lies in a desert.'],
    ['Francisco Pizarro stichtte deze stad als "Stad van de Koningen".', 'Francisco Pizarro founded this city as the "City of Kings".']],
    [['year', 1535, 'In welk jaar stichtte Pizarro de stad Lima?', 'In which year did Pizarro found the city of Lima?', 'Lima']]],
  ['PER', 2, 'Cusco', -13.532, -71.967, [
    ['Dit was de hoofdstad van het Incarijk.', 'This was the capital of the Inca Empire.'],
    ['De meeste reizigers naar Machu Picchu beginnen in deze stad.', 'Most travellers to Machu Picchu start in this city.']],
    [['m', 3400, 'Hoe hoog boven zee ligt Cusco ongeveer?', 'Roughly how high above sea level is Cusco?', 'Cusco'],
      ['year', 1911, 'In welk jaar maakte Hiram Bingham Machu Picchu, bij Cusco, wereldberoemd?', 'In which year did Hiram Bingham reach Machu Picchu, near Cusco?', 'Machu Picchu']], { alt: ['Cuzco'] }],
  ['BOL', 2, 'La Paz', -16.5, -68.15, [
    ['Kabelbanen zijn hier het openbaar vervoer.', 'Cable cars are the public transport here.'],
    ['Op de heksenmarkt van deze stad kun je gedroogde lamafoetussen kopen.', 'You can buy dried llama foetuses at the witches’ market of this city.']],
    [['m', 3650, 'Hoe hoog boven zee ligt La Paz ongeveer?', 'Roughly how high above sea level is La Paz?', 'La Paz'],
      ['year', 2014, 'In welk jaar ging de eerste kabelbaan van La Paz open?', 'In which year did the first cable car line of La Paz open?', 'Mi Teleférico']]],
  ['COL', 2, 'Bogotá', 4.711, -74.072, [
    ['Elke zondag zijn hier ruim honderd kilometer straat alleen voor fietsers en wandelaars.', 'Every Sunday more than a hundred kilometres of streets here are for cyclists and walkers only.'],
    ['Het Goudmuseum heeft hier de grootste verzameling goud van voor Columbus.', 'The Gold Museum here has the largest collection of pre-Columbian gold.']],
    [['m', 2640, 'Hoe hoog boven zee ligt Bogotá?', 'How high above sea level is Bogotá?', 'Bogotá'],
      ['year', 1538, 'In welk jaar werd Bogotá gesticht?', 'In which year was Bogotá founded?', 'Bogotá']], { alt: ['Bogota'] }],
  ['COL', 2, 'Medellín', 6.244, -75.581, [
    ['Vanwege het zachte weer heet dit de stad van de eeuwige lente.', 'Its mild weather makes this the city of eternal spring.'],
    ['Lange roltrappen in de buitenlucht verbinden hier een wijk op een steile helling.', 'Long outdoor escalators serve a district on a steep hillside here.']],
    [['year', 1995, 'In welk jaar ging de metro van Medellín open?', 'In which year did the Medellín metro open?', 'Medellín Metro']], { alt: ['Medellin'] }],
  ['COL', 3, 'Cartagena', 10.4, -75.5, [
    ['Dikke muren beschermden deze Caribische havenstad tegen piraten.', 'Thick walls protected this Caribbean port against pirates.'],
    ['Een deel van de as van schrijver Gabriel García Márquez wordt hier bewaard.', 'Some of the ashes of the writer Gabriel García Márquez are kept here.']],
    [['year', 1533, 'In welk jaar werd het Colombiaanse Cartagena gesticht?', 'In which year was Cartagena in Colombia founded?', 'Cartagena, Colombia']], { alt: ['Cartagena de Indias'], wiki: 'Cartagena, Colombia' }],
  ['ECU', 2, 'Quito', -0.18, -78.468, [
    ['Dit was samen met Krakau de eerste stad op de Werelderfgoedlijst.', 'Together with Kraków, this was the first city on the World Heritage List.'],
    ['Vlak bij deze hoofdstad in de Andes loopt de evenaar.', 'The equator runs close to this capital in the Andes.']],
    [['m', 2850, 'Hoe hoog boven zee ligt Quito?', 'How high above sea level is Quito?', 'Quito'],
      ['year', 1978, 'In welk jaar kwam Quito op de Werelderfgoedlijst?', 'In which year did Quito become a World Heritage Site?', 'Quito']]],
  ['VEN', 3, 'Caracas', 10.481, -66.904, [
    ['Vrijheidsstrijder Simón Bolívar werd in deze stad geboren.', 'The liberator Simón Bolívar was born in this city.'],
    ['Een berg scheidt deze hoofdstad van de Caribische Zee. Een kabelbaan brengt je naar boven.', 'A mountain separates this capital from the Caribbean Sea. A cable car takes you up.']],
    [['year', 1783, 'In welk jaar werd Simón Bolívar in Caracas geboren?', 'In which year was Simón Bolívar born in Caracas?', 'Simón Bolívar'],
      ['year', 1567, 'In welk jaar werd Caracas gesticht?', 'In which year was Caracas founded?', 'Caracas']]],
  ['URY', 3, 'Montevideo', -34.903, -56.188, [
    ['De finale van het allereerste WK voetbal werd in deze stad gespeeld.', 'The final of the very first football World Cup was played in this city.'],
    ['Een boulevard van ruim twintig kilometer loopt hier langs de Río de la Plata.', 'A promenade of more than twenty kilometres runs along the Río de la Plata here.']],
    [['year', 1930, 'In welk jaar was het eerste WK voetbal, in Montevideo?', 'In which year was the first football World Cup, in Montevideo?', '1930 FIFA World Cup']]],
  ['SUR', 2, 'Paramaribo', 5.852, -55.204, [
    ['Hier staan een synagoge en een moskee vreedzaam naast elkaar.', 'A synagogue and a mosque stand peacefully side by side here.'],
    ['In deze hoofdstad met witte houten huizen is Nederlands de officiële taal.', 'Dutch is the official language in this capital of white wooden houses.']],
    [['year', 2002, 'In welk jaar kwam de binnenstad van Paramaribo op de Werelderfgoedlijst?', 'In which year did the centre of Paramaribo become a World Heritage Site?', 'Paramaribo']]],
  // ------------------------------------------------------------------------------------------------ Oceania
  ['AUS', 1, 'Sydney', -33.869, 151.209, [
    ['Een Deense architect ontwierp hier een operahuis dat op zeilen lijkt.', 'A Danish architect designed an opera house here that looks like sails.'],
    ['De stalen boogbrug over de haven heeft hier de bijnaam "de kleerhanger".', 'The steel arch bridge across the harbour here is nicknamed "the coathanger".']],
    [['year', 1973, 'In welk jaar ging het operahuis van Sydney open?', 'In which year did the Sydney Opera House open?', 'Sydney Opera House'],
      ['m', 134, 'Hoe hoog is de Harbour Bridge in Sydney?', 'How tall is the Sydney Harbour Bridge?', 'Sydney Harbour Bridge'],
      ['year', 2000, 'In welk jaar waren de Olympische Spelen in Sydney?', 'In which year did Sydney host the Olympic Games?', '2000 Summer Olympics']]],
  ['AUS', 1, 'Melbourne', -37.814, 144.963, [
    ['Elk jaar in januari is hier een van de vier grote tennistoernooien.', 'One of the four great tennis tournaments is held here every January.'],
    ['Deze stad heeft het grootste tramnet ter wereld.', 'This city has the largest tram network in the world.']],
    [['year', 1956, 'In welk jaar waren de Olympische Spelen in Melbourne?', 'In which year did Melbourne host the Olympic Games?', '1956 Summer Olympics'],
      ['m', 297, 'Hoe hoog is de Eureka Tower in Melbourne?', 'How tall is the Eureka Tower in Melbourne?', 'Eureka Tower']]],
  ['AUS', 2, 'Canberra', -35.282, 149.129, [
    ['Deze hoofdstad werd gebouwd omdat twee grotere steden allebei hoofdstad wilden zijn.', 'This capital was built because two larger cities both wanted to be the capital.'],
    ['Een architectenechtpaar uit Chicago ontwierp deze stad rond een kunstmatig meer.', 'An architect couple from Chicago designed this city around an artificial lake.']],
    [['year', 1913, 'In welk jaar begon de bouw van Canberra?', 'In which year did the construction of Canberra begin?', 'Canberra'],
      ['year', 1927, 'In welk jaar verhuisde het parlement naar Canberra?', 'In which year did parliament move to Canberra?', 'Canberra']]],
  ['AUS', 2, 'Perth', -31.953, 115.857, [
    ['Alle lampen gingen hier aan toen astronaut John Glenn overvloog.', 'The whole city turned on its lights here when astronaut John Glenn flew over.'],
    ['Voor de kust van deze afgelegen stad wonen quokka’s, bekend van de selfies.', 'Quokkas, famous for selfies, live just off the coast of this remote city.']],
    [['year', 1962, 'In welk jaar zette Perth de lichten aan voor astronaut John Glenn?', 'In which year did Perth turn on its lights for astronaut John Glenn?', 'Perth'],
      ['year', 1829, 'In welk jaar werd Perth gesticht?', 'In which year was Perth founded?', 'Perth']]],
  ['AUS', 3, 'Brisbane', -27.468, 153.028, [
    ['Hier ligt het oudste koala-opvangpark ter wereld.', 'The oldest koala sanctuary in the world is here.'],
    ['Deze stad mag de Olympische Spelen van 2032 organiseren.', 'This city will host the 2032 Olympic Games.']],
    [['year', 1927, 'In welk jaar begon het koalapark Lone Pine in Brisbane?', 'In which year was the Lone Pine Koala Sanctuary in Brisbane founded?', 'Lone Pine Koala Sanctuary']]],
  ['AUS', 3, 'Darwin', -12.463, 130.844, [
    ['Deze tropische stad is genoemd naar een beroemde bioloog, die er zelf nooit kwam.', 'This tropical city is named after a famous naturalist who never came here himself.'],
    ['Op eerste kerstdag verwoestte een cycloon hier het grootste deel van de huizen.', 'On Christmas Day a cyclone destroyed most of the houses here.']],
    [['year', 1974, 'In welk jaar verwoestte cycloon Tracy de stad Darwin?', 'In which year did Cyclone Tracy destroy the city of Darwin?', 'Cyclone Tracy']], { wiki: 'Darwin, Northern Territory' }],
  ['AUS', 3, 'Hobart', -42.881, 147.325, [
    ['Een beroemde zeilwedstrijd die op tweede kerstdag in Sydney start, eindigt hier.', 'A famous yacht race that starts in Sydney on Boxing Day finishes here.'],
    ['Deze stad op een groot eiland is de zuidelijkste hoofdstad van een deelstaat.', 'This city on a large island is the southernmost state capital in the country.']],
    [['year', 1804, 'In welk jaar werd Hobart gesticht?', 'In which year was Hobart founded?', 'Hobart']]],
  ['NZL', 2, 'Auckland', -36.848, 174.763, [
    ['Deze stad is gebouwd op tientallen kleine vulkanen.', 'This city is built on dozens of small volcanoes.'],
    ['Vanwege alle boten in de havens heet deze stad de City of Sails.', 'All the boats in its harbours earned this city the name City of Sails.']],
    [['m', 328, 'Hoe hoog is de Sky Tower in Auckland?', 'How tall is the Sky Tower in Auckland?', 'Sky Tower (Auckland)'],
      ['year', 1997, 'In welk jaar ging de Sky Tower in Auckland open?', 'In which year did the Sky Tower in Auckland open?', 'Sky Tower (Auckland)']]],
  ['NZL', 2, 'Wellington', -41.289, 174.777, [
    ['Dit is de zuidelijkste hoofdstad van een onafhankelijk land.', 'This is the southernmost capital of a sovereign state.'],
    ['In deze winderige stad werden de effecten voor The Lord of the Rings gemaakt.', 'The effects for The Lord of the Rings were made in this windy city.']],
    [['year', 1865, 'In welk jaar werd Wellington de hoofdstad van Nieuw-Zeeland?', 'In which year did Wellington become the capital of New Zealand?', 'Wellington'],
      ['year', 1902, 'In welk jaar ging de kabelbaan van Wellington open?', 'In which year did the Wellington Cable Car open?', 'Wellington Cable Car']]],
  ['NZL', 3, 'Queenstown', -45.031, 168.663, [
    ['Bij deze stad begon het eerste vaste bedrijf waar je kunt bungeejumpen.', 'The first permanent commercial bungee jumping site opened near this town.'],
    ['Het waterpeil van het meer bij deze stad gaat elke paar minuten iets op en neer.', 'The water level of the lake by this town rises and falls slightly every few minutes.']],
    [['m', 43, 'Hoe hoog is de bungeebrug over de Kawarau bij Queenstown?', 'How high is the Kawarau bungee bridge near Queenstown?', 'Kawarau Gorge Suspension Bridge']], { wiki: 'Queenstown, New Zealand' }],
  ['FJI', 3, 'Suva', -18.142, 178.442, [
    ['Twaalf eilandstaten in de Stille Oceaan delen een universiteit met de hoofdcampus in deze stad.', 'Twelve Pacific island countries share a university with its main campus in this city.'],
    ['Deze regenachtige hoofdstad ligt op het eiland Viti Levu.', 'This rainy capital lies on the island of Viti Levu.']],
    [['year', 1953, 'In welk jaar werd Suva officieel een stad?', 'In which year was Suva officially proclaimed a city?', 'Suva']]],
  ['PNG', 3, 'Port Moresby', -9.479, 147.15, [
    ['Er loopt geen weg van deze hoofdstad naar de andere grote steden van het land.', 'No road links this capital with the other major cities of the country.'],
    ['Het parlementsgebouw heeft hier de vorm van een traditioneel geestenhuis.', 'The parliament building here is shaped like a traditional spirit house.']],
    [['year', 1873, 'In welk jaar kreeg Port Moresby zijn naam van kapitein John Moresby?', 'In which year did Captain John Moresby name Port Moresby?', 'Port Moresby']]],
];

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const CITY_FACTS: CityFacts[] = ROWS.map(([c, fame, name, lat, lng, facts, numbers, opt]) => {
  const [nl, en] = typeof name === 'string' ? [name, name] : name;
  return {
    id: `${c.toLowerCase()}-${slug(en)}`, c, fame, nl, en, alt: opt?.alt ?? [], lat, lng, wiki: opt?.wiki ?? en,
    facts: facts.map(([n, e]) => ({ nl: n, en: e })),
    numbers: numbers.map(([kind, value, n, e, source]) => ({ kind, value, nl: n, en: e, source })),
  };
});
