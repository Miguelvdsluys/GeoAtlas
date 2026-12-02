// Dutch exonyms for capitals that differ from the English name (Taalunie / Wikipedia NL).
export const CAPITAL_NL = {
  Brussels: 'Brussel', Paris: 'Parijs', London: 'Londen', Moscow: 'Moskou', Warsaw: 'Warschau', Prague: 'Praag',
  Vienna: 'Wenen', Lisbon: 'Lissabon', Copenhagen: 'Kopenhagen', Athens: 'Athene', Bucharest: 'Boekarest',
  Belgrade: 'Belgrado', Beijing: 'Peking', 'Mexico City': 'Mexico-Stad', 'Brasília': 'Brasilia', Luxembourg: 'Luxemburg',
  Yerevan: 'Jerevan', Baku: 'Bakoe', Ashgabat: 'Asjchabad', Tashkent: 'Tasjkent', Dushanbe: 'Doesjanbe',
  Bishkek: 'Bisjkek', Tehran: 'Teheran', Baghdad: 'Bagdad', Beirut: 'Beiroet', Jerusalem: 'Jeruzalem', Riyadh: 'Riyad',
  "Sana'a": 'Sanaa', Muscat: 'Masqat', 'Kuwait City': 'Koeweit-Stad', Cairo: 'Caïro', Khartoum: 'Khartoem',
  'Addis Ababa': 'Addis Abeba', Tokyo: 'Tokio', 'Ulan Bator': 'Ulaanbaatar', 'Guatemala City': 'Guatemala-Stad',
  'Panama City': 'Panama-Stad', 'Vatican City': 'Vaticaanstad', Berlin: 'Berlijn', Bern: 'Bern', Algiers: 'Algiers',
  'City of Victoria': 'Victoria', Havana: 'Havana', 'Kyiv': 'Kyiv', Chișinău: 'Chisinau', Tbilisi: 'Tbilisi',
  Bogotá: 'Bogota', Asunción: 'Asunción', 'Washington, D.C.': 'Washington D.C.', 'Port of Spain': 'Port of Spain',
  Nouakchott: 'Nouakchott', "N'Djamena": 'N’Djamena', Tripoli: 'Tripoli', Damascus: 'Damascus', Pyongyang: 'Pyongyang',
  'Saint John\'s': "Saint John's", 'Nuku\'alofa': "Nuku'alofa",
};
// Extra accepted spellings for capitals (lower-case comparison happens at runtime).
export const CAPITAL_ALT = {
  Copenhagen: ['København', 'Kopenhagen'], "St. George's": ["Saint George's"], Reykjavik: ['Reykjavík'],
  Kyiv: ['Kiev', 'Kiew'], Beijing: ['Beijing', 'Peking'], 'Ulan Bator': ['Ulaanbaatar', 'Oelan Bator'],
  'Washington, D.C.': ['Washington', 'Washington DC'], 'Mexico City': ['Mexico', 'Ciudad de México'],
  Amsterdam: ['Den Haag'], Sucre: ['La Paz'], 'Sri Jayawardenepura Kotte': ['Kotte', 'Colombo'],
  'Kuwait City': ['Koeweit', 'Kuwait'], 'Panama City': ['Panama'], 'Guatemala City': ['Guatemala'],
  'Vatican City': ['Vaticaan'], Naypyidaw: ['Nay Pyi Taw', 'Naypyitaw'], Yamoussoukro: ['Abidjan'],
  'Porto-Novo': ['Porto Novo'], Ngerulmud: ['Melekeok'], 'Bandar Seri Begawan': ['Bandar Seri Begawan'],
  "N'Djamena": ['Ndjamena', 'NDjamena'], 'Tarawa': ['South Tarawa', 'Zuid-Tarawa'], Tehran: ['Teheran', 'Tehran'],
  Chișinău: ['Chisinau', 'Kisjinev'], Pristina: ['Prishtina', 'Priština'], 'Nur-Sultan': ['Astana'], Astana: ['Nur-Sultan'],
};
// Dutch names for major rivers (keys = canonical English name).
export const RIVER_NL = {
  Rhine: 'Rijn', Danube: 'Donau', Meuse: 'Maas', Nile: 'Nijl', 'White Nile': 'Witte Nijl', 'Blue Nile': 'Blauwe Nijl',
  Amazon: 'Amazone', Yangtze: 'Jangtsekiang', Yellow: 'Gele Rivier', Euphrates: 'Eufraat', Volga: 'Wolga',
  Dnieper: 'Dnjepr', Vistula: 'Wisła', Tagus: 'Taag', Congo: 'Kongo', Yenisey: 'Jenisej', 'St. Lawrence': 'Sint-Laurensrivier',
  Ural: 'Oeral', Irrawaddy: 'Irrawaddy', Ganges: 'Ganges', Indus: 'Indus', Mekong: 'Mekong', Zambezi: 'Zambezi',
  Oder: 'Oder', Elbe: 'Elbe', Loire: 'Loire', Seine: 'Seine', Ebro: 'Ebro', Tigris: 'Tigris', Ob: 'Ob', Lena: 'Lena',
  Amur: 'Amoer', Irtysh: 'Irtysj', Niger: 'Niger', Orange: 'Oranjerivier', Mississippi: 'Mississippi', Missouri: 'Missouri',
  'Syr Darya': 'Syr Darja', 'Amu Darya': 'Amu Darja', 'Zapadnaya Dvina': 'Westelijke Dvina', 'Severnaya Dvina': 'Noordelijke Dvina',
  'Rio Grande': 'Rio Grande', Colorado: 'Colorado', Columbia: 'Columbia', Yukon: 'Yukon', Mackenzie: 'Mackenzie',
  Paraná: 'Paraná', Orinoco: 'Orinoco', Murray: 'Murray', Darling: 'Darling', Brahmaputra: 'Brahmaputra', Salween: 'Saluen',
  Neva: 'Neva', Pechora: 'Petsjora', Kolyma: 'Kolyma', Aldan: 'Aldan', Angara: 'Angara', Selenge: 'Selenga', Volta: 'Volta',
  'Black Volta': 'Zwarte Volta', Senegal: 'Senegal', Benue: 'Benue', Ubangi: 'Ubangi', Kasai: 'Kasaï', Limpopo: 'Limpopo',
  'São Francisco': 'São Francisco', Tocantins: 'Tocantins', Madeira: 'Madeira', Xingu: 'Xingu', Magdalena: 'Magdalena',
  Ohio: 'Ohio', Arkansas: 'Arkansas', Tennessee: 'Tennessee', Snake: 'Snake', Fraser: 'Fraser', Niagara: 'Niagara',
  'Shatt al Arab': 'Shatt al-Arab', Xi: 'Xi Jiang', Huang: 'Gele Rivier', Godavari: 'Godavari',
};
// Merge NE segment names into one canonical river.
export const RIVER_CANON = {
  Rhein: 'Rhine', Nederrijn: 'Rhine', Tajo: 'Tagus', Dnepre: 'Dnieper', Firat: 'Euphrates', 'Al Furat': 'Euphrates',
  Dicle: 'Tigris', Huang: 'Yellow', 'Bénoué': 'Benue', Amazonas: 'Amazon', Ertis: 'Irtysh', 'Sénégal': 'Senegal',
  'Selenge (Selenga)': 'Selenge', 'São  Francisco': 'São Francisco', 'Amu  Darya': 'Amu Darya', 'Godävari': 'Godavari',
  'Verkhniy Yenisey': 'Yenisey', 'Malyy Yenisey': 'Yenisey', 'Kyzyl-Khem': 'Yenisey',
};
// Approximate lengths (km) of the world's longest rivers (Wikipedia, "List of river systems by length").
export const RIVER_LENGTHS = {
  Nile: 6650, Amazon: 6400, Yangtze: 6300, Mississippi: 3730, Missouri: 3767, Yenisey: 3487, Yellow: 5464, Ob: 3650,
  Paraná: 4880, Congo: 4700, Amur: 2824, Lena: 4400, Mekong: 4350, Mackenzie: 1738, Niger: 4200, Irtysh: 4248,
  Volga: 3531, Danube: 2850, 'St. Lawrence': 3058, Zambezi: 2574, Indus: 3180, Brahmaputra: 2900, Ganges: 2525,
  Euphrates: 2800, Tigris: 1850, Rhine: 1233, Orinoco: 2140, Murray: 2508, Darling: 1472, Yukon: 3190, 'Rio Grande': 3051,
  Colorado: 2330, Columbia: 2000, Dnieper: 2201, Ural: 2428, 'Syr Darya': 2212, 'Amu Darya': 2540, Salween: 2815,
  Irrawaddy: 2170, Orange: 2200, Elbe: 1094, Vistula: 1047, Loire: 1006, Tagus: 1007, Oder: 840, Seine: 777,
  Ebro: 930, Madeira: 3250, Tocantins: 2450, 'São Francisco': 2914, Kolyma: 2129, Angara: 1779, Aldan: 2273,
};
