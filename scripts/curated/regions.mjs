// The countries of "Provincies en staten": which regions they have, what they are called and what their capitals are.
// One line per region: key in the source | Dutch | English | capital (Dutch) | capital (English, if different) | other spellings (;)
// A capital of "-" means: no capital, or one that is not worth asking.
const rows = (s) => s.trim().split('\n').map((l) => {
  const [key, nl, en, capNl, capEn, alt] = l.split('|').map((x) => x.trim());
  return { key, nl, en: en || nl, cap: capNl && capNl !== '-' ? { nl: capNl, en: capEn || capNl } : null, alt: alt ? alt.split(';') : [] };
});

export const REGION_COUNTRIES = [
  { id: 'NLD', cc: 'NL', src: 'cth-nl', kind: 'province', rows: rows(`
Groningen|Groningen||Groningen
Friesland|Friesland||Leeuwarden||Fryslân
Drenthe|Drenthe||Assen
Overijssel|Overijssel||Zwolle
Flevoland|Flevoland||Lelystad
Gelderland|Gelderland||Arnhem
Utrecht|Utrecht||Utrecht
Noord-Holland|Noord-Holland|North Holland|Haarlem
Zuid-Holland|Zuid-Holland|South Holland|Den Haag|The Hague
Zeeland|Zeeland||Middelburg
Noord-Brabant|Noord-Brabant|North Brabant|Den Bosch|'s-Hertogenbosch|Brabant
Limburg|Limburg||Maastricht`) },
  { id: 'BEL', cc: 'BE', src: 'gb:BEL:ADM2', kind: 'province', rows: rows(`
West-Vlaanderen|West-Vlaanderen|West Flanders|Brugge|Bruges
Oost-Vlaanderen|Oost-Vlaanderen|East Flanders|Gent|Ghent
Antwerpen|Antwerpen|Antwerp|Antwerpen|Antwerp
Limburg|Limburg||Hasselt
Vlaams-Brabant|Vlaams-Brabant|Flemish Brabant|Leuven
Brussels|Brussel|Brussels|-||Brussels Hoofdstedelijk Gewest
Waals-Brabant|Waals-Brabant|Walloon Brabant|Waver|Wavre|Brabant wallon
Henegouwen|Henegouwen|Hainaut|Bergen|Mons
Namen|Namen|Namur|Namen|Namur
Luik|Luik|Liège|Luik|Liège
Luxemburg|Luxemburg|Luxembourg|Aarlen|Arlon`) },
  { id: 'DEU', cc: 'DE', src: 'gb:DEU:ADM1', kind: 'land', rows: rows(`
Schleswig-Holstein|Sleeswijk-Holstein|Schleswig-Holstein|Kiel
Hamburg|Hamburg||-
Bremen|Bremen||-
Niedersachsen|Nedersaksen|Lower Saxony|Hannover|Hanover|Niedersachsen
Mecklenburg-Vorpommern|Mecklenburg-Voor-Pommeren|Mecklenburg-Western Pomerania|Schwerin||Mecklenburg-Vorpommern
Brandenburg|Brandenburg||Potsdam
Berlin|Berlijn|Berlin|-
Sachsen-Anhalt|Saksen-Anhalt|Saxony-Anhalt|Maagdenburg|Magdeburg|Sachsen-Anhalt
Sachsen|Saksen|Saxony|Dresden||Sachsen
Thüringen|Thüringen|Thuringia|Erfurt
Hessen|Hessen|Hesse|Wiesbaden
Nordrhein-Westfalen|Noordrijn-Westfalen|North Rhine-Westphalia|Düsseldorf||Nordrhein-Westfalen;NRW
Rheinland-Pfalz|Rijnland-Palts|Rhineland-Palatinate|Mainz||Rheinland-Pfalz
Saarland|Saarland||Saarbrücken
Baden-Württemberg|Baden-Württemberg||Stuttgart
Bayern|Beieren|Bavaria|München|Munich|Bayern`) },
  { id: 'FRA', cc: 'FR', src: 'ne:region', kind: 'region', keep: [-6, 41, 10, 52], rows: rows(`
Hauts-de-France|Hauts-de-France||Rijsel|Lille
Normandie|Normandië|Normandy|Rouen||Normandie
Île-de-France|Île-de-France||Parijs|Paris
Grand Est|Grand Est||Straatsburg|Strasbourg
Bretagne|Bretagne|Brittany|Rennes
Pays de la Loire|Pays de la Loire||Nantes
Centre-Val de Loire|Centre-Val de Loire||Orléans
Bourgogne-Franche-Comté|Bourgogne-Franche-Comté||Dijon
Nouvelle-Aquitaine|Nouvelle-Aquitaine||Bordeaux
Auvergne-Rhône-Alpes|Auvergne-Rhône-Alpes||Lyon
Occitanie|Occitanië|Occitania|Toulouse||Occitanie
Provence-Alpes-Côte-d'Azur|Provence-Alpes-Côte d’Azur||Marseille||PACA;Provence
Corse|Corsica||Ajaccio||Corse`) },
  { id: 'ESP', cc: 'ES', src: 'ne:region', kind: 'autonomous', inset: { key: 'Canary Is.', corner: 'bl' }, rows: rows(`
Galicia|Galicië|Galicia|Santiago de Compostella|Santiago de Compostela
Asturias|Asturië|Asturias|Oviedo
Cantabria|Cantabrië|Cantabria|Santander
País Vasco|Baskenland|Basque Country|Vitoria-Gasteiz||País Vasco;Euskadi
Foral de Navarra|Navarra|Navarre|Pamplona
La Rioja|La Rioja||Logroño
Aragón|Aragón|Aragon|Zaragoza
Cataluña|Catalonië|Catalonia|Barcelona||Cataluña;Catalunya
Castilla y León|Castilië en León|Castile and León|Valladolid||Castilla y León
Madrid|Madrid||-
Castilla-La Mancha|Castilië-La Mancha|Castilla–La Mancha|Toledo
Valenciana|Valencia||-
Extremadura|Extremadura||Mérida
Andalucía|Andalusië|Andalusia|Sevilla|Seville|Andalucía
Murcia|Murcia||-
Islas Baleares|Balearen|Balearic Islands|Palma||Baleares;Mallorca
Canary Is.|Canarische Eilanden|Canary Islands|Santa Cruz de Tenerife en Las Palmas|Santa Cruz de Tenerife and Las Palmas|Canarias`) },
  { id: 'ITA', cc: 'IT', src: 'ne:region', kind: 'region', rows: rows(`
Valle d'Aosta|Valle d’Aosta|Aosta Valley|Aosta
Piemonte|Piëmont|Piedmont|Turijn|Turin|Piemonte
Liguria|Ligurië|Liguria|Genua|Genoa
Lombardia|Lombardije|Lombardy|Milaan|Milan|Lombardia
Trentino-Alto Adige|Trentino-Zuid-Tirol|Trentino-Alto Adige|Trente|Trento|Zuid-Tirol;South Tyrol
Veneto|Veneto||Venetië|Venice
Friuli-Venezia Giulia|Friuli-Venezia Giulia||Triëst|Trieste
Emilia-Romagna|Emilia-Romagna||Bologna
Toscana|Toscane|Tuscany|Florence||Toscana
Umbria|Umbrië|Umbria|Perugia
Marche|Marche||Ancona
Lazio|Lazio||Rome
Abruzzo|Abruzzen|Abruzzo|L’Aquila
Molise|Molise||Campobasso
Campania|Campanië|Campania|Napels|Naples
Apulia|Apulië|Apulia|Bari||Puglia
Basilicata|Basilicata||Potenza
Calabria|Calabrië|Calabria|Catanzaro
Sicily|Sicilië|Sicily|Palermo||Sicilia
Sardegna|Sardinië|Sardinia|Cagliari||Sardegna`) },
  { id: 'GBR', cc: 'GB', src: 'ne:uk', kind: 'part', rows: rows(`
Scotland|Schotland|Scotland|Edinburgh
Northern Ireland|Noord-Ierland|Northern Ireland|Belfast
Wales|Wales||Cardiff
North East|Noordoost-Engeland|North East England|-
North West|Noordwest-Engeland|North West England|-
Yorkshire and the Humber|Yorkshire en de Humber|Yorkshire and the Humber|-||Yorkshire
East Midlands|East Midlands||-
West Midlands|West Midlands||-
East|Oost-Engeland|East of England|-||East Anglia
Greater London|Londen|London|-||Greater London
South East|Zuidoost-Engeland|South East England|-
South West|Zuidwest-Engeland|South West England|-`) },
  { id: 'AUT', cc: 'AT', src: 'gb:AUT:ADM1', kind: 'land', rows: rows(`
Vorarlberg|Vorarlberg||Bregenz
Tirol|Tirol|Tyrol|Innsbruck
Salzburg|Salzburg||Salzburg
Kärnten|Karinthië|Carinthia|Klagenfurt||Kärnten
Steiermark|Stiermarken|Styria|Graz||Steiermark
Oberösterreich|Opper-Oostenrijk|Upper Austria|Linz||Oberösterreich
Niederösterreich|Neder-Oostenrijk|Lower Austria|Sankt Pölten||Niederösterreich
Wien|Wenen|Vienna|-||Wien
Burgenland|Burgenland||Eisenstadt`) },
  { id: 'CHE', cc: 'CH', src: 'gb:CHE:ADM1', kind: 'canton', rows: rows(`
Genève|Genève|Geneva|Genève|Geneva
Vaud|Vaud||Lausanne
Valais|Wallis|Valais|Sion
Fribourg|Fribourg||Fribourg
Neuchâtel|Neuchâtel||Neuchâtel
Jura|Jura||Delémont
Bern|Bern||Bern
Solothurn|Solothurn||Solothurn
Basel-Stadt|Bazel-Stad|Basel-Stadt|Bazel|Basel|Basel-Stadt
Basel-Landschaft|Basel-Landschaft||Liestal||Bazel-Land;Baselland
Aargau|Aargau||Aarau
Luzern|Luzern|Lucerne|Luzern|Lucerne
Obwalden|Obwalden||Sarnen
Nidwalden|Nidwalden||Stans
Uri|Uri||Altdorf
Schwyz|Schwyz||Schwyz
Zug|Zug||Zug
Zürich|Zürich|Zurich|Zürich|Zurich
Schaffhausen|Schaffhausen||Schaffhausen
Thurgau|Thurgau||Frauenfeld
St. Gallen|Sankt Gallen|St. Gallen|Sankt Gallen|St. Gallen
Appenzell Ausserrhoden|Appenzell Ausserrhoden||Herisau
Appenzell Innerrhoden|Appenzell Innerrhoden||Appenzell
Glarus|Glarus||Glarus
Graubünden|Graubünden|Grisons|Chur
Ticino|Ticino||Bellinzona`) },
  { id: 'POL', cc: 'PL', src: 'ne:iso', kind: 'voivodeship', rows: rows(`
PL-ZP|West-Pommeren|West Pomerania|Szczecin||Zachodniopomorskie
PL-PM|Pommeren|Pomerania|Gdańsk||Pomorskie
PL-WN|Ermland-Mazurië|Warmia-Masuria|Olsztyn||Warmińsko-Mazurskie
PL-PD|Podlachië|Podlachia|Białystok||Podlaskie
PL-LB|Lubusz||Gorzów Wielkopolski en Zielona Góra|Gorzów Wielkopolski and Zielona Góra|Lubuskie
PL-WP|Groot-Polen|Greater Poland|Poznań||Wielkopolskie
PL-KP|Koejavië-Pommeren|Kuyavia-Pomerania|Bydgoszcz en Toruń|Bydgoszcz and Toruń|Kujawsko-Pomorskie
PL-MZ|Mazovië|Masovia|Warschau|Warsaw|Mazowieckie
PL-LD|Łódź||Łódź||Lodz
PL-DS|Neder-Silezië|Lower Silesia|Wrocław||Dolnośląskie
PL-OP|Opole||Opole||Opolskie
PL-SL|Silezië|Silesia|Katowice||Śląskie
PL-SK|Święty Krzyż|Holy Cross|Kielce||Świętokrzyskie
PL-LU|Lublin||Lublin||Lubelskie
PL-MA|Klein-Polen|Lesser Poland|Kraków||Małopolskie
PL-PK|Subkarpaten|Subcarpathia|Rzeszów||Podkarpackie`) },
  { id: 'SWE', cc: 'SE', src: 'ne:iso', kind: 'county', rows: rows(`
SE-BD|Norrbotten||Luleå
SE-AC|Västerbotten||Umeå
SE-Z|Jämtland||Östersund
SE-Y|Västernorrland||Härnösand
SE-X|Gävleborg||Gävle
SE-W|Dalarna||Falun
SE-S|Värmland||Karlstad
SE-T|Örebro||Örebro
SE-U|Västmanland||Västerås
SE-C|Uppsala||Uppsala
SE-AB|Stockholm||Stockholm
SE-D|Södermanland||Nyköping
SE-E|Östergötland||Linköping
SE-O|Västra Götaland||Göteborg|Gothenburg
SE-F|Jönköping||Jönköping
SE-G|Kronoberg||Växjö
SE-H|Kalmar||Kalmar
SE-I|Gotland||Visby
SE-N|Halland||Halmstad
SE-K|Blekinge||Karlskrona
SE-M|Skåne||Malmö`) },
  { id: 'USA', cc: 'US', src: 'ne:iso', kind: 'state', projection: 'albersUsa', drop: ['US-DC'], rows: rows(`
US-AL|Alabama||Montgomery
US-AK|Alaska||Juneau
US-AZ|Arizona||Phoenix
US-AR|Arkansas||Little Rock
US-CA|Californië|California|Sacramento
US-CO|Colorado||Denver
US-CT|Connecticut||Hartford
US-DE|Delaware||Dover
US-FL|Florida||Tallahassee
US-GA|Georgia||Atlanta
US-HI|Hawaï|Hawaii|Honolulu
US-ID|Idaho||Boise
US-IL|Illinois||Springfield
US-IN|Indiana||Indianapolis
US-IA|Iowa||Des Moines
US-KS|Kansas||Topeka
US-KY|Kentucky||Frankfort
US-LA|Louisiana||Baton Rouge
US-ME|Maine||Augusta
US-MD|Maryland||Annapolis
US-MA|Massachusetts||Boston
US-MI|Michigan||Lansing
US-MN|Minnesota||Saint Paul
US-MS|Mississippi||Jackson
US-MO|Missouri||Jefferson City
US-MT|Montana||Helena
US-NE|Nebraska||Lincoln
US-NV|Nevada||Carson City
US-NH|New Hampshire||Concord
US-NJ|New Jersey||Trenton
US-NM|New Mexico||Santa Fe
US-NY|New York||Albany
US-NC|North Carolina||Raleigh||Noord-Carolina
US-ND|North Dakota||Bismarck||Noord-Dakota
US-OH|Ohio||Columbus
US-OK|Oklahoma||Oklahoma City
US-OR|Oregon||Salem
US-PA|Pennsylvania||Harrisburg
US-RI|Rhode Island||Providence
US-SC|South Carolina||Columbia||Zuid-Carolina
US-SD|South Dakota||Pierre||Zuid-Dakota
US-TN|Tennessee||Nashville
US-TX|Texas||Austin
US-UT|Utah||Salt Lake City
US-VT|Vermont||Montpelier
US-VA|Virginia||Richmond
US-WA|Washington||Olympia
US-WV|West Virginia||Charleston
US-WI|Wisconsin||Madison
US-WY|Wyoming||Cheyenne`) },
  { id: 'CAN', cc: 'CA', src: 'ne:iso', kind: 'provinceTerritory', rows: rows(`
CA-BC|Brits-Columbia|British Columbia|Victoria
CA-AB|Alberta||Edmonton
CA-SK|Saskatchewan||Regina
CA-MB|Manitoba||Winnipeg
CA-ON|Ontario||Toronto
CA-QC|Quebec||-
CA-NB|New Brunswick||Fredericton
CA-NS|Nova Scotia||Halifax
CA-PE|Prins Edwardeiland|Prince Edward Island|Charlottetown
CA-NL|Newfoundland en Labrador|Newfoundland and Labrador|St. John’s
CA-YT|Yukon||Whitehorse
CA-NT|Northwest Territories||Yellowknife||Noordwestelijke Territoria
CA-NU|Nunavut||Iqaluit`) },
  { id: 'MEX', cc: 'MX', src: 'ne:iso', kind: 'state', rows: rows(`
MX-BCN|Baja California||Mexicali
MX-BCS|Baja California Sur||La Paz
MX-SON|Sonora||Hermosillo
MX-CHH|Chihuahua||Chihuahua
MX-COA|Coahuila||Saltillo
MX-NLE|Nuevo León||Monterrey
MX-TAM|Tamaulipas||Ciudad Victoria
MX-SIN|Sinaloa||Culiacán
MX-DUR|Durango||Durango
MX-ZAC|Zacatecas||Zacatecas
MX-SLP|San Luis Potosí||San Luis Potosí
MX-NAY|Nayarit||Tepic
MX-JAL|Jalisco||Guadalajara
MX-AGU|Aguascalientes||Aguascalientes
MX-GUA|Guanajuato||Guanajuato
MX-QUE|Querétaro||Querétaro
MX-HID|Hidalgo||Pachuca
MX-VER|Veracruz||Xalapa
MX-COL|Colima||Colima
MX-MIC|Michoacán||Morelia
MX-MEX|Mexico (deelstaat)|State of Mexico|Toluca||Estado de México
MX-DIF|Mexico-Stad|Mexico City|-||Ciudad de México
MX-TLA|Tlaxcala||Tlaxcala
MX-MOR|Morelos||Cuernavaca
MX-PUE|Puebla||Puebla
MX-GRO|Guerrero||Chilpancingo
MX-OAX|Oaxaca||Oaxaca
MX-CHP|Chiapas||Tuxtla Gutiérrez
MX-TAB|Tabasco||Villahermosa
MX-CAM|Campeche||Campeche
MX-YUC|Yucatán||Mérida
MX-ROO|Quintana Roo||Chetumal`) },
  { id: 'BRA', cc: 'BR', src: 'ne:iso', kind: 'state', keep: [-75, -35, -34, 7], rows: rows(`
BR-AC|Acre||Rio Branco
BR-AM|Amazonas||Manaus
BR-RR|Roraima||Boa Vista
BR-PA|Pará||Belém
BR-AP|Amapá||Macapá
BR-RO|Rondônia||Porto Velho
BR-MT|Mato Grosso||Cuiabá
BR-MS|Mato Grosso do Sul||Campo Grande
BR-TO|Tocantins||Palmas
BR-GO|Goiás||Goiânia
BR-DF|Federaal District|Federal District|Brasilia|Brasília|Distrito Federal
BR-MA|Maranhão||São Luís
BR-PI|Piauí||Teresina
BR-CE|Ceará||Fortaleza
BR-RN|Rio Grande do Norte||Natal
BR-PB|Paraíba||João Pessoa
BR-PE|Pernambuco||Recife
BR-AL|Alagoas||Maceió
BR-SE|Sergipe||Aracaju
BR-BA|Bahia||Salvador
BR-MG|Minas Gerais||Belo Horizonte
BR-ES|Espírito Santo||Vitória
BR-RJ|Rio de Janeiro||Rio de Janeiro
BR-SP|São Paulo||São Paulo
BR-PR|Paraná||Curitiba
BR-SC|Santa Catarina||Florianópolis
BR-RS|Rio Grande do Sul||Porto Alegre`) },
  { id: 'ARG', cc: 'AR', src: 'ne:iso', kind: 'province', keep: [-75, -56, -53, -21], rows: rows(`
AR-Y|Jujuy||San Salvador de Jujuy
AR-A|Salta||Salta
AR-P|Formosa||Formosa
AR-H|Chaco||Resistencia
AR-N|Misiones||Posadas
AR-W|Corrientes||Corrientes
AR-K|Catamarca||Catamarca
AR-T|Tucumán||Tucumán
AR-G|Santiago del Estero||Santiago del Estero
AR-F|La Rioja||La Rioja
AR-J|San Juan||San Juan
AR-X|Córdoba||Córdoba
AR-S|Santa Fe||Santa Fe
AR-E|Entre Ríos||Paraná
AR-M|Mendoza||Mendoza
AR-D|San Luis||San Luis
AR-L|La Pampa||Santa Rosa
AR-B|Buenos Aires (provincie)|Buenos Aires Province|La Plata
AR-C|Buenos Aires (stad)|Buenos Aires (city)|-
AR-Q|Neuquén||Neuquén
AR-R|Río Negro||Viedma
AR-U|Chubut||Rawson
AR-Z|Santa Cruz||Río Gallegos
AR-V|Vuurland|Tierra del Fuego|Ushuaia`) },
  { id: 'AUS', cc: 'AU', src: 'ne:iso', kind: 'stateTerritory', keep: [112, -44.5, 154.5, -9], join: { 'AU-X02~': 'AU-NSW' }, rows: rows(`
AU-WA|West-Australië|Western Australia|Perth
AU-NT|Noordelijk Territorium|Northern Territory|Darwin
AU-SA|Zuid-Australië|South Australia|Adelaide
AU-QLD|Queensland||Brisbane
AU-NSW|Nieuw-Zuid-Wales|New South Wales|Sydney
AU-ACT|Canberra en omgeving (ACT)|Australian Capital Territory|-||ACT;Canberra
AU-VIC|Victoria||Melbourne
AU-TAS|Tasmanië|Tasmania|Hobart`) },
  { id: 'ZAF', cc: 'ZA', src: 'ne:iso', kind: 'province', keep: [16, -35, 33.5, -22], rows: rows(`
ZA-WC|West-Kaap|Western Cape|Kaapstad|Cape Town
ZA-NC|Noord-Kaap|Northern Cape|Kimberley
ZA-EC|Oost-Kaap|Eastern Cape|Bhisho
ZA-FS|Vrijstaat|Free State|Bloemfontein
ZA-NL|KwaZoeloe-Natal|KwaZulu-Natal|Pietermaritzburg
ZA-NW|Noordwest|North West|Mahikeng
ZA-GT|Gauteng||Johannesburg
ZA-MP|Mpumalanga||Mbombela
ZA-LP|Limpopo||Polokwane`) },
  { id: 'JPN', cc: 'JP', src: 'ne:iso', kind: 'prefecture', keep: [128.5, 30, 146, 46], inset: { key: 'JP-47', corner: 'tl' }, rows: rows(`
JP-01|Hokkaido||Sapporo
JP-02|Aomori||Aomori
JP-03|Iwate||Morioka
JP-04|Miyagi||Sendai
JP-05|Akita||Akita
JP-06|Yamagata||Yamagata
JP-07|Fukushima||Fukushima
JP-08|Ibaraki||Mito
JP-09|Tochigi||Utsunomiya
JP-10|Gunma||Maebashi
JP-11|Saitama||Saitama
JP-12|Chiba||Chiba
JP-13|Tokio|Tokyo|-
JP-14|Kanagawa||Yokohama
JP-15|Niigata||Niigata
JP-16|Toyama||Toyama
JP-17|Ishikawa||Kanazawa
JP-18|Fukui||Fukui
JP-19|Yamanashi||Kofu
JP-20|Nagano||Nagano
JP-21|Gifu||Gifu
JP-22|Shizuoka||Shizuoka
JP-23|Aichi||Nagoya
JP-24|Mie||Tsu
JP-25|Shiga||Otsu
JP-26|Kyoto||Kyoto||Kioto
JP-27|Osaka||Osaka
JP-28|Hyogo||Kobe
JP-29|Nara||Nara
JP-30|Wakayama||Wakayama
JP-31|Tottori||Tottori
JP-32|Shimane||Matsue
JP-33|Okayama||Okayama
JP-34|Hiroshima||Hiroshima
JP-35|Yamaguchi||Yamaguchi
JP-36|Tokushima||Tokushima
JP-37|Kagawa||Takamatsu
JP-38|Ehime||Matsuyama
JP-39|Kochi||Kochi
JP-40|Fukuoka||Fukuoka
JP-41|Saga||Saga
JP-42|Nagasaki||Nagasaki
JP-43|Kumamoto||Kumamoto
JP-44|Oita||Oita
JP-45|Miyazaki||Miyazaki
JP-46|Kagoshima||Kagoshima
JP-47|Okinawa||Naha`) },
];
