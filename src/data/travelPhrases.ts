/**
 * Four phrases for "Klaar voor vertrek", per language: hello, thank you, please and goodbye. Languages in another
 * script also have the sound in Latin letters. Left out on purpose: languages we could not be sure about.
 */
export type PhraseKey = 'hello' | 'thanks' | 'please' | 'bye';
export const PHRASE_KEYS: PhraseKey[] = ['hello', 'thanks', 'please', 'bye'];
/** How it is written, and how it sounds when the script is not Latin. */
export type Phrase = [written: string, sound?: string];
export interface PhraseBook { nl: string; en: string; say: Record<PhraseKey, Phrase> }

const book = (nl: string, en: string, hello: Phrase, thanks: Phrase, please: Phrase, bye: Phrase): PhraseBook => ({ nl, en, say: { hello, thanks, please, bye } });

export const PHRASES: Record<string, PhraseBook> = {
  eng: book('Engels', 'English', ['Hello'], ['Thank you'], ['Please'], ['Goodbye']),
  nld: book('Nederlands', 'Dutch', ['Hallo'], ['Dank je wel'], ['Alsjeblieft'], ['Tot ziens']),
  fra: book('Frans', 'French', ['Bonjour'], ['Merci'], ['S’il vous plaît'], ['Au revoir']),
  deu: book('Duits', 'German', ['Guten Tag'], ['Danke schön'], ['Bitte'], ['Auf Wiedersehen']),
  spa: book('Spaans', 'Spanish', ['Hola'], ['Gracias'], ['Por favor'], ['Adiós']),
  ita: book('Italiaans', 'Italian', ['Buongiorno'], ['Grazie'], ['Per favore'], ['Arrivederci']),
  por: book('Portugees', 'Portuguese', ['Olá'], ['Obrigado / obrigada'], ['Por favor'], ['Adeus']),
  cat: book('Catalaans', 'Catalan', ['Hola'], ['Gràcies'], ['Si us plau'], ['Adéu']),
  dan: book('Deens', 'Danish', ['Hej'], ['Tak'], ['Vær så venlig'], ['Farvel']),
  swe: book('Zweeds', 'Swedish', ['Hej'], ['Tack'], ['Snälla'], ['Hej då']),
  nob: book('Noors', 'Norwegian', ['Hei'], ['Takk'], ['Vær så snill'], ['Ha det bra']),
  isl: book('IJslands', 'Icelandic', ['Halló'], ['Takk fyrir'], ['Vinsamlegast'], ['Bless']),
  fao: book('Faeröers', 'Faroese', ['Hey'], ['Takk fyri'], ['Ger so væl'], ['Farvæl']),
  fin: book('Fins', 'Finnish', ['Hei'], ['Kiitos'], ['Ole hyvä'], ['Näkemiin']),
  est: book('Ests', 'Estonian', ['Tere'], ['Aitäh'], ['Palun'], ['Head aega']),
  lav: book('Lets', 'Latvian', ['Sveiki'], ['Paldies'], ['Lūdzu'], ['Uz redzēšanos']),
  lit: book('Litouws', 'Lithuanian', ['Labas'], ['Ačiū'], ['Prašom'], ['Viso gero']),
  pol: book('Pools', 'Polish', ['Dzień dobry'], ['Dziękuję'], ['Proszę'], ['Do widzenia']),
  ces: book('Tsjechisch', 'Czech', ['Dobrý den'], ['Děkuji'], ['Prosím'], ['Na shledanou']),
  slk: book('Slowaaks', 'Slovak', ['Dobrý deň'], ['Ďakujem'], ['Prosím'], ['Dovidenia']),
  hun: book('Hongaars', 'Hungarian', ['Jó napot'], ['Köszönöm'], ['Kérem'], ['Viszontlátásra']),
  slv: book('Sloveens', 'Slovene', ['Dober dan'], ['Hvala'], ['Prosim'], ['Nasvidenje']),
  hrv: book('Kroatisch', 'Croatian', ['Dobar dan'], ['Hvala'], ['Molim'], ['Doviđenja']),
  bos: book('Bosnisch', 'Bosnian', ['Dobar dan'], ['Hvala'], ['Molim'], ['Doviđenja']),
  cnr: book('Montenegrijns', 'Montenegrin', ['Dobar dan'], ['Hvala'], ['Molim'], ['Doviđenja']),
  srp: book('Servisch', 'Serbian', ['Добар дан', 'Dobar dan'], ['Хвала', 'Hvala'], ['Молим', 'Molim'], ['Довиђења', 'Doviđenja']),
  mkd: book('Macedonisch', 'Macedonian', ['Здраво', 'Zdravo'], ['Благодарам', 'Blagodaram'], ['Ве молам', 'Ve molam'], ['Довидување', 'Doviduvanje']),
  bul: book('Bulgaars', 'Bulgarian', ['Здравейте', 'Zdraveyte'], ['Благодаря', 'Blagodarya'], ['Моля', 'Molya'], ['Довиждане', 'Dovizhdane']),
  sqi: book('Albanees', 'Albanian', ['Përshëndetje'], ['Faleminderit'], ['Ju lutem'], ['Mirupafshim']),
  ell: book('Grieks', 'Greek', ['Γεια σας', 'Yia sas'], ['Ευχαριστώ', 'Efcharistó'], ['Παρακαλώ', 'Parakaló'], ['Αντίο', 'Adío']),
  ron: book('Roemeens', 'Romanian', ['Bună ziua'], ['Mulțumesc'], ['Vă rog'], ['La revedere']),
  rus: book('Russisch', 'Russian', ['Здравствуйте', 'Zdravstvuyte'], ['Спасибо', 'Spasibo'], ['Пожалуйста', 'Pozhaluysta'], ['До свидания', 'Do svidaniya']),
  ukr: book('Oekraïens', 'Ukrainian', ['Добрий день', 'Dobryy den'], ['Дякую', 'Dyakuyu'], ['Будь ласка', 'Bud laska'], ['До побачення', 'Do pobachennya']),
  bel: book('Belarussisch', 'Belarusian', ['Добры дзень', 'Dobry dzien'], ['Дзякуй', 'Dziakuj'], ['Калі ласка', 'Kali laska'], ['Да пабачэння', 'Da pabačennia']),
  gle: book('Iers', 'Irish', ['Dia duit'], ['Go raibh maith agat'], ['Le do thoil'], ['Slán']),
  mlt: book('Maltees', 'Maltese', ['Bonġu'], ['Grazzi'], ['Jekk jogħġbok'], ['Saħħa']),
  ltz: book('Luxemburgs', 'Luxembourgish', ['Moien'], ['Merci'], ['Wann ech gelift'], ['Äddi']),
  tur: book('Turks', 'Turkish', ['Merhaba'], ['Teşekkür ederim'], ['Lütfen'], ['Hoşça kal']),
  aze: book('Azerbeidzjaans', 'Azerbaijani', ['Salam'], ['Təşəkkür edirəm'], ['Zəhmət olmasa'], ['Sağ olun']),
  hye: book('Armeens', 'Armenian', ['Բարև ձեզ', 'Barev dzez'], ['Շնորհակալություն', 'Shnorhakalutyun'], ['Խնդրում եմ', 'Khndrum em'], ['Ցտեսություն', 'Tstesutyun']),
  kat: book('Georgisch', 'Georgian', ['გამარჯობა', 'Gamarjoba'], ['მადლობა', 'Madloba'], ['გთხოვთ', 'Gtkhovt'], ['ნახვამდის', 'Nakhvamdis']),
  heb: book('Hebreeuws', 'Hebrew', ['שלום', 'Shalom'], ['תודה', 'Toda'], ['בבקשה', 'Bevakasha'], ['להתראות', 'Lehitra’ot']),
  ara: book('Arabisch', 'Arabic', ['السلام عليكم', 'As-salamu alaykum'], ['شكرا', 'Shukran'], ['من فضلك', 'Min fadlak'], ['مع السلامة', 'Ma’a as-salama']),
  fas: book('Perzisch', 'Persian', ['سلام', 'Salam'], ['متشکرم', 'Moteshakeram'], ['لطفاً', 'Lotfan'], ['خداحافظ', 'Khodahafez']),
  hin: book('Hindi', 'Hindi', ['नमस्ते', 'Namaste'], ['धन्यवाद', 'Dhanyavaad'], ['कृपया', 'Kripya'], ['अलविदा', 'Alvida']),
  urd: book('Urdu', 'Urdu', ['السلام علیکم', 'Assalam-o-alaikum'], ['شکریہ', 'Shukriya'], ['براہ مہربانی', 'Barah-e-meharbani'], ['خدا حافظ', 'Khuda hafiz']),
  ben: book('Bengaals', 'Bengali', ['নমস্কার', 'Nomoshkar'], ['ধন্যবাদ', 'Dhonnobad'], ['দয়া করে', 'Doya kore'], ['বিদায়', 'Biday']),
  nep: book('Nepalees', 'Nepali', ['नमस्ते', 'Namaste'], ['धन्यवाद', 'Dhanyabaad'], ['कृपया', 'Kripaya'], ['नमस्ते', 'Namaste']),
  sin: book('Singalees', 'Sinhala', ['ආයුබෝවන්', 'Ayubowan'], ['ස්තූතියි', 'Sthuthiyi'], ['කරුණාකර', 'Karunakara'], ['ගිහින් එන්නම්', 'Gihin ennam']),
  tha: book('Thais', 'Thai', ['สวัสดี', 'Sawasdee'], ['ขอบคุณ', 'Khop khun'], ['กรุณา', 'Karuna'], ['ลาก่อน', 'La kon']),
  lao: book('Laotiaans', 'Lao', ['ສະບາຍດີ', 'Sabaidee'], ['ຂອບໃຈ', 'Khop chai'], ['ກະລຸນາ', 'Kaluna'], ['ລາກ່ອນ', 'La kon']),
  khm: book('Khmer', 'Khmer', ['សួស្តី', 'Suosdey'], ['អរគុណ', 'Orkun'], ['សូម', 'Som'], ['លាហើយ', 'Lea haey']),
  mya: book('Birmaans', 'Burmese', ['မင်္ဂလာပါ', 'Mingalaba'], ['ကျေးဇူးတင်ပါတယ်', 'Kyay zu tin ba de'], ['ကျေးဇူးပြု၍', 'Kyay zu pyu ywe'], ['သွားတော့မယ်', 'Thwa taw me']),
  vie: book('Vietnamees', 'Vietnamese', ['Xin chào'], ['Cảm ơn'], ['Làm ơn'], ['Tạm biệt']),
  ind: book('Indonesisch', 'Indonesian', ['Halo'], ['Terima kasih'], ['Tolong'], ['Sampai jumpa']),
  msa: book('Maleis', 'Malay', ['Helo'], ['Terima kasih'], ['Tolong'], ['Selamat tinggal']),
  fil: book('Filipijns', 'Filipino', ['Kumusta'], ['Salamat'], ['Pakiusap'], ['Paalam']),
  zho: book('Chinees', 'Chinese', ['你好', 'Nǐ hǎo'], ['谢谢', 'Xièxie'], ['请', 'Qǐng'], ['再见', 'Zàijiàn']),
  yue: book('Kantonees', 'Cantonese', ['你好', 'Nei hou'], ['多謝', 'Do ze'], ['唔該', 'M goi'], ['拜拜', 'Baai baai']),
  jpn: book('Japans', 'Japanese', ['こんにちは', 'Konnichiwa'], ['ありがとう', 'Arigatō'], ['お願いします', 'Onegai shimasu'], ['さようなら', 'Sayōnara']),
  kor: book('Koreaans', 'Korean', ['안녕하세요', 'Annyeonghaseyo'], ['감사합니다', 'Gamsahamnida'], ['주세요', 'Juseyo'], ['안녕히 계세요', 'Annyeonghi gyeseyo']),
  mon: book('Mongools', 'Mongolian', ['Сайн байна уу', 'Sain baina uu'], ['Баярлалаа', 'Bayarlalaa'], ['Гуйя', 'Guiya'], ['Баяртай', 'Bayartai']),
  kaz: book('Kazachs', 'Kazakh', ['Сәлеметсіз бе', 'Salemetsiz be'], ['Рақмет', 'Raqmet'], ['Өтінемін', 'Otinemin'], ['Сау болыңыз', 'Sau bolyngyz']),
  uzb: book('Oezbeeks', 'Uzbek', ['Assalomu alaykum'], ['Rahmat'], ['Iltimos'], ['Xayr']),
  swa: book('Swahili', 'Swahili', ['Jambo'], ['Asante'], ['Tafadhali'], ['Kwaheri']),
  amh: book('Amhaars', 'Amharic', ['ሰላም', 'Selam'], ['አመሰግናለሁ', 'Ameseginalehu'], ['እባክህ', 'Ebakih'], ['ደህና ሁን', 'Dehna hun']),
  afr: book('Afrikaans', 'Afrikaans', ['Goeiedag'], ['Dankie'], ['Asseblief'], ['Totsiens']),
  zul: book('Zoeloe', 'Zulu', ['Sawubona'], ['Ngiyabonga'], ['Ngiyacela'], ['Sala kahle']),
  mlg: book('Malagassisch', 'Malagasy', ['Salama'], ['Misaotra'], ['Azafady'], ['Veloma']),
  kin: book('Kinyarwanda', 'Kinyarwanda', ['Muraho'], ['Murakoze'], ['Mwihangane'], ['Murabeho']),
  sna: book('Shona', 'Shona', ['Mhoro'], ['Ndatenda'], ['Ndapota'], ['Chisarai zvakanaka']),
  tsn: book('Tswana', 'Tswana', ['Dumela'], ['Ke a leboga'], ['Tsweetswee'], ['Sala sentle']),
  mri: book('Maori', 'Māori', ['Kia ora'], ['Ngā mihi'], ['Koa'], ['Haere rā']),
  smo: book('Samoaans', 'Samoan', ['Tālofa'], ['Fa‘afetai'], ['Fa‘amolemole'], ['Tōfā']),
  ton: book('Tongaans', 'Tongan', ['Mālō e lelei'], ['Mālō'], ['Kātaki'], ['‘Alu ā']),
  fij: book('Fijisch', 'Fijian', ['Bula'], ['Vinaka'], ['Yalo vinaka'], ['Moce']),
  pap: book('Papiaments', 'Papiamento', ['Bon dia'], ['Danki'], ['Por fabor'], ['Ayo']),
};

/** The languages a traveller hears most, where the atlas lists others or too many (at most two are taught). */
const SPOKEN: Record<string, string[]> = {
  BEL: ['nld', 'fra'], CHE: ['deu', 'fra'], LUX: ['ltz', 'fra'], IND: ['hin'], ZAF: ['afr', 'zul'], SGP: ['eng', 'zho'], MYS: ['msa'], PHL: ['fil'], HKG: ['yue'], MAC: ['yue'],
  KEN: ['swa'], TZA: ['swa'], UGA: ['eng', 'swa'], RWA: ['kin'], ZWE: ['sna'], BWA: ['tsn'], NZL: ['mri'], IRL: ['gle'], MLT: ['mlt'], FJI: ['fij'], ISR: ['heb'], CYP: ['ell', 'tur'],
  CAN: ['eng', 'fra'], PRY: ['spa'], PER: ['spa'], BOL: ['spa'], ARG: ['spa'], NOR: ['nob'], FIN: ['fin'], LKA: ['sin'], PAK: ['urd'], MAR: ['ara', 'fra'], TUN: ['ara', 'fra'], DZA: ['ara', 'fra'],
  MDG: ['mlg', 'fra'], CUW: ['pap', 'nld'], ABW: ['pap', 'nld'], BES: ['pap', 'nld'], BIH: ['bos'], XKX: ['sqi', 'srp'], KAZ: ['kaz', 'rus'], UZB: ['uzb', 'rus'], BLR: ['bel', 'rus'], KGZ: ['rus'], TJK: ['rus'], TKM: ['rus'],
  TLS: ['por'], MUS: ['fra'], SYC: ['fra', 'eng'], LBN: ['ara', 'fra'], IRQ: ['ara'], ETH: ['amh'], SUR: ['nld'], SXM: ['eng', 'nld'], MDA: ['ron'], VAT: ['ita'], CZE: ['ces'], FRO: ['fao', 'dan'], GRL: ['dan'], GNQ: ['spa'], AZE: ['aze'], WSM: ['smo'], ASM: ['smo'], TON: ['ton'], BLZ: ['eng'], PRI: ['spa'], AFG: [], HTI: ['fra'],
};
/** Phrase books for a country, the most useful first. */
export const phraseCodes = (id: string, languages: { code: string }[]): string[] =>
  (SPOKEN[id] ?? languages.map((l) => l.code)).filter((c) => PHRASES[c]).slice(0, 2);
