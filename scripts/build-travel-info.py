#!/usr/bin/env python3
"""
Practical facts per country for "Klaar voor vertrek" -> src/data/travelInfo.json

Reads saved English Wikipedia pages (save them by hand or with curl, slowly: Wikimedia throttles) from the folder
given as the first argument:
  Mains_electricity_by_country.html, List_of_emergency_telephone_numbers.html, Left-_and_right-hand_traffic.html,
  List_of_cities_by_average_temperature.html, and cities/<ISO3>.html for capitals that the list leaves out.
Run: python3 -I scripts/build-travel-info.py <folder>   (needs beautifulsoup4 and lxml)
"""
import collections, glob, json, os, re, sys, unicodedata
import bs4

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = sys.argv[1]
COUNTRIES = [c for c in json.load(open(f'{ROOT}/public/data/countries.json'))['countries'] if c.get('capitals')]

def norm(s):
    return re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode())

NAMES = {}
for c in COUNTRIES:
    for n in [c['name']['en'], c['official']['en'], *c['alt']]:
        NAMES.setdefault(norm(n), c['id'])
EXTRA = {'Hong Kong': 'HKG', 'Macau': 'MAC', 'Macao': 'MAC', 'China': 'CHN', 'Mainland China': 'CHN', 'Ivory Coast': 'CIV', 'Republic of the Congo': 'COG', 'Republic of Congo': 'COG', 'Congo, Republic of the': 'COG', 'Congo': 'COG',
         'DR Congo': 'COD', 'Democratic Republic of the Congo': 'COD', 'The Gambia': 'GMB', 'The Bahamas': 'BHS', 'Palestine': 'PSE', 'Burma': 'MMR', 'Federated States of Micronesia': 'FSM', 'Micronesia, Federated States of': 'FSM',
         'East Timor': 'TLS', 'Timor-Leste': 'TLS', 'North Korea': 'PRK', 'South Korea': 'KOR', 'Korea, North': 'PRK', 'Korea, South': 'KOR', 'Cape Verde': 'CPV', 'Turkey': 'TUR', 'Czech Republic': 'CZE', 'Eswatini': 'SWZ',
         'North Macedonia': 'MKD', 'Sao Tome and Principe': 'STP', 'Vatican City': 'VAT', 'United States': 'USA', 'Ireland': 'IRL', 'Republic of Ireland': 'IRL', 'Saint Helena': 'SHN', 'US Virgin Islands': 'VIR',
         'United States Virgin Islands': 'VIR', 'British Virgin Islands': 'VGB', 'Sint Maarten': 'SXM', 'Saint Martin': 'MAF', 'Collectivity of Saint Martin': 'MAF', 'Saint Barthélemy': 'BLM', 'Georgia': 'GEO', 'Kosovo': 'XKX',
         'Taiwan': 'TWN', 'Åland Islands': 'ALA', 'Western Sahara': 'ESH', 'Réunion': 'REU', 'Guadeloupe': 'GLP', 'Martinique': 'MTQ', 'Mayotte': 'MYT', 'French Guiana': 'GUF', 'Bonaire': 'BES', 'Caribbean Netherlands': 'BES', 'Turks and Caicos': 'TCA', 'Curaçao': 'CUW'}
for k, v in EXTRA.items():
    NAMES[norm(k)] = v

def find(s):
    return NAMES.get(norm(re.sub(r'\[.*?\]', '', s))) or NAMES.get(norm(re.sub(r'\(.*?\)', '', s)))

def soup(path):
    s = bs4.BeautifulSoup(open(path, encoding='utf8'), 'lxml')
    for x in s.select('sup,style,.sortkey'):
        x.decompose()
    return s

def tables(name):
    """Every wikitable as rows of text, with rowspans and colspans filled in."""
    for t in soup(f'{RAW}/{name}').select('table.wikitable'):
        rows, carry = [], {}
        for r in t.select('tr'):
            out, cells, i = [], r.find_all(['th', 'td'], recursive=False), 0
            while cells or i in carry:
                if i in carry:
                    v, n = carry.pop(i)
                    out.append(v)
                    if n > 1:
                        carry[i] = (v, n - 1)
                    i += 1
                    continue
                c = cells.pop(0)
                v = re.sub(r'\s+', ' ', c.get_text(' ', strip=True))
                rs = int(re.sub(r'\D', '', c.get('rowspan', '1')) or 1)
                for _ in range(int(c.get('colspan', 1) or 1)):
                    out.append(v)
                    if rs > 1:
                        carry[i] = (v, rs - 1)
                    i += 1
            rows.append(out)
        yield rows

info = collections.defaultdict(dict)

# sockets and voltage
for r in next(tables('Mains_electricity_by_country.html'))[1:]:
    i = find(r[0])
    if i and 'plug' not in info[i]:
        info[i]['plug'] = ''.join(re.findall(r'\b([A-O])\b', r[1].split('NEMA')[0]))
        info[i]['volt'] = int(re.search(r'\d+', r[3]).group())
info['BRA']['volt'] = 127
info['VAT'].update(plug='CFL', volt=230)
info['ALA'].update(plug='CF', volt=230)

# side of the road
for r in next(tables('Left-_and_right-hand_traffic.html'))[1:]:
    side = next((x for x in r if re.match(r'^(LHT|RHT)', x)), None)
    i = next((find(x) for x in reversed(r[:3]) if find(x)), None)
    if side and i and 'left' not in info[i]:
        info[i]['left'] = side.startswith('LHT')
for i in ['GBR', 'AIA', 'MSR', 'COK', 'NIU', 'NFK', 'SHN']:
    info[i]['left'] = True
for i in ['ABW', 'CUW', 'FRO', 'PYF', 'GRL', 'XKX', 'NCL', 'BLM', 'MAF', 'SPM', 'SXM', 'TWN', 'WLF', 'ALA', 'GLP', 'MTQ', 'REU', 'MYT', 'GUF', 'BES']:
    info[i]['left'] = False

# emergency numbers: police, ambulance, fire. Kept only when each is a short number you can dial.
def number(s):
    if re.search(r'[a-zA-Z]{3,}', re.sub(r'\b(and|or)\b', '', s)):
        return None
    opts = [re.sub(r'\s', '', x) for x in re.split(r'\bor\b|\band\b|/', s)]
    opts = [x for x in opts if re.fullmatch(r'\d{2,5}', x)]
    return '112' if '112' in opts else opts[0] if opts else None
for t in tables('List_of_emergency_telephone_numbers.html'):
    for r in t[1:]:
        i = find(r[0])
        if not i or 'sos' in info[i] or len(r) < 4:
            continue
        n = [number(x) for x in r[1:4]]
        if all(n):
            info[i]['sos'] = n[:1] if len(set(n)) == 1 else n
info['GBR']['sos'] = ['999']
info['EGY']['sos'] = ['122', '123', '180']  # 112 only works from a mobile phone
info['COL']['sos'] = ['123']  # the general number
info['CUW']['sos'] = ['911', '912', '911']
info['BES']['sos'] = ['911', '912', '911']

# average temperature per month (day and night together): the capital and up to two places with another climate
WISH = {'USA': ['New York City', 'Los Angeles', 'Miami'], 'CAN': ['Ottawa', 'Vancouver', 'Toronto'], 'AUS': ['Canberra', 'Sydney', 'Darwin'], 'ESP': ['Madrid', 'Barcelona', 'Las Palmas'], 'IDN': ['Jakarta', 'Denpasar'], 'RUS': ['Moscow', 'Saint Petersburg', 'Vladivostok'],
        'CHN': ['Beijing', 'Shanghai', 'Guangzhou'], 'FRA': ['Paris', 'Nice', 'Marseille'], 'ITA': ['Rome', 'Milan', 'Palermo'], 'DEU': ['Berlin', 'Munich', 'Hamburg'], 'GBR': ['London', 'Edinburgh', 'Belfast'], 'IND': ['New Delhi', 'Delhi', 'Mumbai'], 'ZAF': ['Pretoria', 'Cape Town', 'Durban'], 'BRA': ['Brasília', 'Rio de Janeiro', 'São Paulo'],
        'NZL': ['Wellington', 'Auckland', 'Christchurch'], 'TUR': ['Ankara', 'Istanbul', 'İzmir'], 'MAR': ['Rabat', 'Marrakesh', 'Ouarzazate'], 'MEX': ['Mexico City', 'Cabo San Lucas', 'Veracruz'], 'KEN': ['Nairobi', 'Mombasa'], 'TZA': ['Dodoma', 'Dar es Salaam', 'Zanzibar City'],
        'NOR': ['Oslo', 'Bergen', 'Tromsø'], 'PER': ['Lima', 'Cusco'], 'PRT': ['Lisbon', 'Porto'], 'DZA': ['Algiers', 'Tamanrasset'], 'SAU': ['Riyadh', 'Mecca', 'Abha']}
NL = {'Seville': 'Sevilla', 'Milan': 'Milaan', 'Vienna': 'Wenen', 'Munich': 'München', 'New York City': 'New York', 'Saint Petersburg': 'Sint-Petersburg', 'Denpasar': 'Denpasar (Bali)', 'Nice': 'Nice', 'Thessaloniki': 'Thessaloniki', 'Gothenburg': 'Göteborg',
      'Marrakesh': 'Marrakech', 'Zürich': 'Zürich', 'Heraklion': 'Heraklion (Kreta)', 'Porto': 'Porto', 'Krakow': 'Krakau', 'Gdańsk': 'Gdansk', 'Cape Town': 'Kaapstad', 'Bombay': 'Mumbai', 'Alexandria': 'Alexandrië', 'Naples': 'Napels', 'Mecca': 'Mekka', 'Zanzibar City': 'Zanzibar-Stad', 'Ho Chi Minh City': 'Ho Chi Minhstad'}
EN = {'Denpasar': 'Denpasar (Bali)', 'Heraklion': 'Heraklion (Crete)', 'New York City': 'New York'}
temp = collections.defaultdict(dict)
for t in tables('List_of_cities_by_average_temperature.html'):
    if 'Jan' not in t[0]:
        continue
    for r in t[1:]:
        i = find(r[0])
        v = [re.sub('−', '-', re.sub(r'\(.*', '', x)).strip() for x in r[2:14]]
        if i and len(v) == 12 and all(re.fullmatch(r'-?\d+(\.\d+)?', x) for x in v):
            temp[i].setdefault(r[1], [float(x) for x in v])
byid = {c['id']: c for c in COUNTRIES}
for f in sorted(glob.glob(f'{RAW}/cities/*.html')):
    i = os.path.basename(f)[:3]
    for r in soup(f).select('table tr'):
        h = r.find('th')
        if h and re.search(r'Daily mean.*°', h.get_text(' ')):
            v = [re.sub('−', '-', re.sub(r'\(.*', '', c.get_text(' ', strip=True))).strip() for c in r.find_all('td')][:12]
            v = [float(x) for x in v]
            if max(v) > 50:  # written in Fahrenheit
                v = [(x - 32) / 1.8 for x in v]
            temp[i].setdefault(byid[i]['capitals'][0]['en'] if i in byid else 'Saint-Denis', v)
            break
for i, cities in temp.items():
    c = byid.get(i)
    cap = norm(c['capitals'][0]['en']) if c else ''
    alias = {'ATG': "St. John's", 'MNG': 'Ulaanbaatar', 'SMR': 'San Marino', 'HKG': 'Hong Kong'}.get(i)
    first = next((n for n in cities if norm(n) == cap or n == alias), None)
    if i in WISH:
        pick = [n for n in WISH[i] if n in cities][:3]
    else:
        pick = [first or max(cities, key=lambda n: next((x['pop'] for x in (c or {}).get('cities', []) if norm(x['name']) == norm(n)), 0))]
        while len(pick) < min(3, len(cities)):  # the place that differs most from the ones we have
            gap = lambda n: min(max(abs(a - b) for a, b in zip(cities[n], cities[p])) for p in pick)
            best = max((n for n in cities if n not in pick), key=gap)
            if gap(best) < 3:
                break
            pick.append(best)
    known = {norm(x['name']): x.get('nl') for x in (c or {}).get('cities', [])}
    if c:
        for x in c['capitals']:
            known[norm(x['en'])] = x['nl']
    info[i]['temp'] = [{'nl': NL.get(n) or known.get(norm(n)) or n, 'en': EN.get(n, n), 'm': [round(x) for x in cities[n]]} for n in pick]

# the parts of the United Kingdom, which are places of their own in Mijn reizen
for i, city in {'ENG': 'London', 'SCT': 'Edinburgh'}.items():
    info[i]['temp'] = [x for x in info['GBR']['temp'] if x['en'] == city]
for i in ['ENG', 'SCT', 'WLS', 'NIR']:
    info[i].update({k: info['GBR'][k] for k in ['plug', 'volt', 'left', 'sos']})
info['SJM'].update({k: info['NOR'][k] for k in ['plug', 'volt', 'left']}, temp=[{'nl': n, 'en': n, 'm': [round(x) for x in temp['NOR'][n]]} for n in ['Longyearbyen']])

out = {k: info[k] for k in sorted(info) if info[k]}
json.dump(out, open(f'{ROOT}/src/data/travelInfo.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
for key in ['plug', 'left', 'sos', 'temp']:
    print(key, len([1 for v in out.values() if key in v]), 'missing:', ' '.join(c['id'] for c in COUNTRIES if key not in out.get(c['id'], {})))
