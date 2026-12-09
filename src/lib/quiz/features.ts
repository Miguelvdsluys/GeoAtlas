import type { PhysFeature } from '@/data/types';

/**
 * Rivers, mountains, seas, islands … that most people have heard of. Natural Earth's `rank` says how big a feature
 * is on a map, not how well known it is, so the easy levels ask only about these.
 */
export const FAMOUS_FEATURES = new Set([
  // rivers
  'river:nile', 'river:amazon', 'river:yangtze', 'river:mississippi', 'river:danube', 'river:rhine', 'river:ganges', 'river:volga',
  'river:mekong', 'river:congo', 'river:niger', 'river:indus', 'river:zambezi', 'river:euphrates', 'river:tigris', 'river:yellow',
  'river:mackenzie', 'river:yukon', 'river:colorado', 'river:rio-grande', 'river:orinoco', 'river:parana', 'river:ob', 'river:yenisey',
  'river:lena', 'river:amur', 'river:murray', 'river:missouri', 'river:st-lawrence', 'river:thames', 'river:seine', 'river:elbe',
  'river:loire', 'river:dnieper', 'river:jordan', 'river:brahmaputra', 'river:limpopo', 'river:orange', 'river:rhone', 'river:po',
  'river:vistula', 'river:oder', 'river:ural', 'river:hudson', 'river:tagus', 'river:ebro', 'river:don', 'river:blue-nile',
  'river:white-nile', 'river:sao-francisco', 'river:ohio', 'river:columbia', 'river:darling', 'river:syr-darya', 'river:amu-darya',
  // lakes
  'lake:victoria', 'lake:nyanza', 'lake:tanganyika', 'lake:malawi', 'lake:baikal', 'lake:superior', 'lake:michigan', 'lake:huron',
  'lake:erie', 'lake:ontario', 'lake:titicaca', 'lake:ladoga', 'lake:onega', 'lake:great-bear', 'lake:great-slave', 'lake:winnipeg',
  'lake:chad', 'lake:balkhash', 'lake:geneva', 'lake:constance', 'lake:nicaragua', 'lake:vanern', 'lake:turkana', 'lake:tonle-sap',
  'lake:issyk-kul', 'lake:dead-sea', 'lake:great-salt', 'lake:ijsselmeer', 'lake:balaton', 'lake:kariba', 'lake:volta', 'lake:nasser',
  'lake:kivu', 'lake:tana', 'lake:urmia', 'lake:van', 'lake:saimaa',
  // mountain ranges and peaks
  'range:alps', 'range:andes', 'range:himalayas', 'range:rocky-mountains', 'range:pyrenees', 'range:caucasus-mountains',
  'range:ural-mountains', 'range:atlas-mountains', 'range:appalachian-mountains', 'range:karakoram', 'range:hindu-kush',
  'range:scandinavian-mountains', 'range:great-dividing-range', 'range:tian-shan', 'range:altai-mountains', 'range:zagros-mountains',
  'range:drakensberg', 'range:pamir-mountains', 'range:ethiopian-highlands', 'range:sierra-nevada', 'range:balkan-mountains',
  'range:dinaric-alps', 'range:kunlun-mountains', 'range:sierra-madre-occidental',
  'peak:mount-everest', 'peak:k2', 'peak:mount-kilimanjaro', 'peak:mont-blanc', 'peak:aconcagua', 'peak:denali', 'peak:mount-elbrus',
  'peak:matterhorn', 'peak:mount-fuji', 'peak:mount-kenya', 'peak:mount-kosciuszko', 'peak:mount-etna', 'peak:mount-vesuvius',
  'peak:mount-olympus', 'peak:mount-ararat', 'peak:popocatepetl', 'peak:chimborazo-volcano', 'peak:mauna-kea', 'peak:zugspitze',
  'peak:jbel-toubkal', 'peak:teide', 'peak:ben-nevis', 'peak:mount-whitney', 'peak:vinson-massif', 'peak:aoraki-mount-cook',
  'peak:huascaran', 'peak:ojos-del-salado', 'peak:nanga-parbat', 'peak:mount-logan', 'peak:damavand', 'peak:puncak-jaya',
  'peak:mount-kinabalu', 'peak:grossglockner', 'peak:mount-rainier',
  // deserts
  'desert:sahara', 'desert:gobi-desert', 'desert:kalahari-desert', 'desert:namib', 'desert:atacama-desert', 'desert:thar-desert',
  'desert:taklamakan', 'desert:great-victoria-desert', 'desert:great-sandy-desert', 'desert:syrian-desert', 'desert:karakum-desert',
  'desert:nubian-desert', 'desert:libyan-desert', 'desert:sonoran-desert', 'desert:chihuahuan-desert', 'desert:rub-al-khali',
  'desert:kyzyl-kum', 'desert:dasht-e-lut',
  // seas, gulfs, bays, oceans, straits
  'sea:mediterranean-sea', 'sea:caribbean-sea', 'sea:north-sea', 'sea:baltic-sea', 'sea:black-sea', 'sea:red-sea', 'sea:south-china-sea',
  'sea:east-china-sea', 'sea:sea-of-japan', 'sea:arabian-sea', 'sea:caspian-sea', 'sea:adriatic-sea', 'sea:aegean-sea', 'sea:coral-sea',
  'sea:bering-sea', 'sea:tasman-sea', 'sea:barents-sea', 'sea:yellow-sea', 'sea:ionian-sea', 'sea:tyrrhenian-sea', 'sea:irish-sea',
  'sea:norwegian-sea', 'sea:philippine-sea', 'sea:sea-of-okhotsk', 'sea:java-sea', 'sea:andaman-sea', 'sea:labrador-sea',
  'gulf:gulf-of-mexico', 'gulf:persian-gulf', 'gulf:gulf-of-guinea', 'gulf:gulf-of-aden', 'gulf:gulf-of-bothnia', 'gulf:gulf-of-finland',
  'gulf:gulf-of-california', 'gulf:gulf-of-thailand', 'gulf:gulf-of-alaska', 'gulf:gulf-of-oman', 'gulf:gulf-of-carpentaria',
  'bay:bay-of-bengal', 'bay:hudson-bay', 'bay:bay-of-biscay', 'bay:baffin-bay',
  'ocean:pacific-ocean', 'ocean:atlantic-ocean', 'ocean:indian-ocean', 'ocean:arctic-ocean', 'ocean:southern-ocean',
  'strait:strait-of-gibraltar', 'strait:english-channel', 'strait:strait-of-malacca', 'strait:drake-passage', 'strait:mozambique-channel',
  'strait:taiwan-strait', 'strait:korea-strait', 'strait:florida-strait', 'strait:davis-strait', 'strait:bosporus', 'strait:strait-of-hormuz',
  'strait:bering-strait', 'strait:strait-of-magellan', 'strait:bab-el-mandeb',
  // islands
  'island:greenland', 'island:new-guinea', 'island:borneo', 'island:madagascar', 'island:baffin-island', 'island:sumatra', 'island:honshu',
  'island:great-britain', 'island:sulawesi', 'island:java', 'island:south-island', 'island:north-island', 'island:cuba', 'island:newfoundland',
  'island:luzon', 'island:iceland', 'island:mindanao', 'island:ireland', 'island:hispaniola', 'island:sakhalin', 'island:sri-lanka',
  'island:mainland-tasmania', 'island:sicily', 'island:sardinia', 'island:corsica', 'island:cyprus', 'island:jamaica', 'island:taiwan',
  'island:puerto-rico', 'island:kyushu', 'island:timor', 'island:vancouver-island', 'island:tierra-del-fuego', 'island:crete',
  'islands:hawaiian-islands', 'islands:philippines', 'islands:canary-islands', 'islands:azores', 'islands:balearic-islands',
  'islands:falkland-islands', 'islands:svalbard', 'islands:seychelles', 'islands:aleutian-islands', 'islands:fiji', 'islands:cape-verde',
  'islands:solomon-islands', 'islands:greater-antilles', 'islands:lesser-antilles', 'islands:bahama-islands', 'islands:kuril-islands',
  'islands:novaya-zemlya',
]);

/** Corrections to the countries Natural Earth links to a feature. */
export const FEATURE_COUNTRY_FIX: Record<string, string[]> = {
  'strait:bristol-channel': ['GBR'],
  'river:st-clair': ['USA', 'CAN'],
  'desert:libyan-desert': ['LBY', 'EGY', 'SDN'],
  'river:danube': ['DEU', 'AUT', 'SVK', 'HUN', 'HRV', 'SRB', 'ROU', 'BGR', 'MDA', 'UKR'],
  'river:colorado': ['USA', 'MEX'],
  'range:mackenzie-mountains': ['CAN'],
  'strait:english-channel': ['FRA', 'GBR'],
  'sea:aegean-sea': ['GRC', 'TUR'],
};

/** Names that are abbreviations, river branches or technical labels instead of the name people know. */
const ODD_NAME = /(^|\s)(R\.|N\.|S\.|E\.|W\.|Mt\.)\s|\b(Fork|Branch|Reservoir|Canal|Distributary)\b|vodokhranilishche|vodochranilisjtsje|vodosjtsje/i;
export function goodFeatureName(f: PhysFeature): boolean {
  if (FAMOUS_FEATURES.has(f.id)) return true;
  const names = [f.name.nl, f.name.en];
  if (names.some((n) => n.length < 4 || ODD_NAME.test(n))) return false;
  // a delta or bay that is filed as a river
  if (f.kind === 'river' && /\b(delta|bay|lake)\b/i.test(f.name.en)) return false;
  return true;
}

/** Natural Earth tells islands and island groups apart loosely; only call it a group when the name says so. */
const ISLAND_GROUPS = new Set(['islands:philippines', 'islands:fiji', 'islands:seychelles', 'islands:cape-verde', 'islands:svalbard',
  'islands:novaya-zemlya', 'islands:comoros', 'islands:azores', 'islands:balearic-islands', 'islands:canary-islands']);
export function featureKindLabel(f: PhysFeature): PhysFeature['kind'] {
  if (f.kind === 'islands' && !ISLAND_GROUPS.has(f.id) && !/islands|eilanden|archipel|antillen|antilles|isles|balearen|azoren/i.test(`${f.name.nl} ${f.name.en}`)) return 'island';
  return f.kind;
}

const NL_NEUTER = new Set(['lake', 'island', 'range', 'plateau', 'peninsula', 'basin', 'lowland', 'wetland', 'foothills']);
const KIND_WORDS: Partial<Record<PhysFeature['kind'], RegExp>> = {
  river: /rivier|river|stroom/i, lake: /meer|lake|loch|zee\b|sea\b|reservoir/i, range: /gebergte|bergen|mountains|range|alpen|alps|hooglanden|highlands|kaukasus/i,
  desert: /woestijn|desert|erg\b|sahara|steppe/i, island: /eiland|island|isle/i, islands: /eilanden|archipel|islands|antillen|isles/i,
  sea: /zee|sea/i, gulf: /golf|gulf|bocht|bight/i, bay: /baai|bay|golf|gulf|bocht/i, strait: /straat|strait|kanaal|channel|passage|doorvaart|bosporus|sont/i,
  ocean: /oceaan|ocean|ijszee/i, peak: /berg|mount|monte|mont\b|piek|pic\b|pico|nevado|volcán|vulkaan/i,
};
/** Dutch article of a feature's own name ("het Kanaal van Bristol", "de Noordzee", "het Victoriameer"). */
function nlArticle(name: string, kind: PhysFeature['kind']): 'de' | 'het' {
  const first = name.split(/\s/)[0].toLowerCase();
  if (kind === 'range' && !/(gebergte|hoogland)$/i.test(name) && first !== 'hoogland') return 'de';
  if (['kanaal', 'meer', 'eiland', 'gebergte', 'hoogland', 'bekken', 'schiereiland', 'plateau'].includes(first)) return 'het';
  if (/(meer|eiland|gebergte|hoogland|bekken|plateau)$/i.test(name)) return 'het';
  if (/(zee|golf|baai|straat|oceaan|rivier|woestijn|bergen|alpen|vlakte|eilanden|antillen)$/i.test(name) || /^(golf|baai|straat|zee)$/.test(first)) return 'de';
  return NL_NEUTER.has(kind) ? 'het' : 'de';
}

/**
 * How a question names a feature: with its kind when the name does not say what it is ("het meer Titicaca",
 * "the lake Titicaca"), without it when it does ("de Noordzee", "the North Sea").
 */
export function featurePhrase(lang: 'nl' | 'en', f: PhysFeature, name: string, kindWord: string): string {
  const kind = featureKindLabel(f);
  const named = KIND_WORDS[kind]?.test(name) ?? false;
  if (lang === 'en') {
    if (named) return /^(lake|mount|mont|loch|isle)\b/i.test(name) ? name : `the ${name}`;
    return kind === 'peak' ? name : `the ${kindWord} ${name}`;
  }
  if (/^(het|de) /i.test(name)) return name.charAt(0).toLowerCase() + name.slice(1);
  if (named) return kind === 'peak' ? name : `${nlArticle(name, kind)} ${name}`;
  if (kind === 'peak') return `de berg ${name}`;
  return `${NL_NEUTER.has(kind) ? 'het' : 'de'} ${kindWord} ${name}`;
}
