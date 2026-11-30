// More recent population figures (city/municipality proper) for cities where the GeoNames snapshot is clearly outdated.
// Values rounded to the nearest thousand. [population, year, source]
export const CITY_POPULATION = {
  'NL:Amsterdam': [931000, 2024, 'CBS'], 'NL:Rotterdam': [671000, 2024, 'CBS'], 'NL:The Hague': [566000, 2024, 'CBS'],
  'NL:Utrecht': [374000, 2024, 'CBS'], 'NL:Eindhoven': [246000, 2024, 'CBS'], 'NL:Groningen': [238000, 2024, 'CBS'],
  'NL:Tilburg': [230000, 2024, 'CBS'], 'NL:Almere': [227000, 2024, 'CBS'], 'NL:Breda': [187000, 2024, 'CBS'], 'NL:Nijmegen': [185000, 2024, 'CBS'],
  'KZ:Astana': [1350000, 2024, 'Bureau voor statistiek Kazachstan'],
};
// GeoNames names that are outdated or awkward.
export const CITY_RENAMES = { 'Nur-Sultan': 'Astana', 'Almere Stad': 'Almere' };
// Dutch exonyms for well-known cities (capitals are handled via CAPITAL_NL).
export const CITY_NL = {
  'The Hague': 'Den Haag', Brussels: 'Brussel', Antwerpen: 'Antwerpen', Antwerp: 'Antwerpen', Ghent: 'Gent', Bruges: 'Brugge', Liège: 'Luik',
  Cologne: 'Keulen', Munich: 'München', Aachen: 'Aken', Vienna: 'Wenen', Prague: 'Praag', Warsaw: 'Warschau', Moscow: 'Moskou',
  'Saint Petersburg': 'Sint-Petersburg', Lisbon: 'Lissabon', Copenhagen: 'Kopenhagen', Athens: 'Athene', Bucharest: 'Boekarest',
  Belgrade: 'Belgrado', Beijing: 'Peking', Paris: 'Parijs', London: 'Londen', Rome: 'Rome', Milan: 'Milaan', Naples: 'Napels',
  Venice: 'Venetië', Florence: 'Florence', Turin: 'Turijn', Seville: 'Sevilla', Geneva: 'Genève', Zurich: 'Zürich',
  Gothenburg: 'Göteborg', Cairo: 'Caïro', Tokyo: 'Tokio', 'Mexico City': 'Mexico-Stad', Tehran: 'Teheran', Baghdad: 'Bagdad',
  Riyadh: 'Riyad', Algiers: 'Algiers', Istanbul: 'Istanboel', Kyiv: 'Kyiv', Berlin: 'Berlijn', Luxembourg: 'Luxemburg',
};
