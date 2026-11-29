# GeoAtlas

Een interactieve geografie-app: wereldatlas, vijftien quizvormen en een slimme leermodus met spaced repetition.
Standaard in het Nederlands, met een Engelse vertaling. Werkt als installeerbare PWA en offline na de eerste keer laden.

## Starten

```bash
npm install
npm run dev        # ontwikkelserver op http://localhost:5173
npm run build      # typecheck + productiebuild in dist/
npm test           # Vitest: quizlogica, scores, SRS, data-integriteit, componenten
```

## Wat zit erin

| Onderdeel | Inhoud |
|---|---|
| **Dashboard** | Kennisniveau, XP/level, streak, persoonlijke kenniskaart (grijs → donkergroen), dagelijkse uitdaging, aanbevolen quiz, weekgrafiek, voortgang per continent, records, land en weetje van de dag |
| **Wereldatlas** | Zoom/pan, 2D-kaart en 3D-wereldbol, 7 projecties, 9 kaartlagen (politiek, fysiek, bevolkingsdichtheid, terrein, Köppen-klimaat, tijdzones, water, gebergten, kenniskaart), zoeken (landen, hoofdsteden, steden, rivieren, bergen…), dag/nacht, afstandsmeter, wereldklok, volledig scherm, uitgebreid landenpaneel |
| **Quizzen** | Vind het land, Raad het land, Hoofdsteden (4 varianten), Vlaggen (2), Silhouetten (gedraaid), Buurlanden, Pinpoint, Groter of kleiner, Raad het landschap, Fysieke geografie, Border Challenge, Mystery Country, Rangschikken (drag-and-drop), Wereldmeester, Alle landen ter wereld — met regio's, 5 moeilijkheden en 8 spelmodi |
| **Leermodus** | SM-2 spaced repetition, sessies van 5/10/15 min (hervatbaar), flashcards, leerdoelen met deadline, leerreis per continent |
| **Ontdekken / Vergelijken** | 11 collecties, draaiende wereldbol; tot 4 landen vergelijken met tabel, grafiek, kaart, ware-grootte-overlay en Mercator-effect |
| **Voortgang / Prestaties** | Heatmap, onderwerpen, activiteit, ontwikkeling, fouten, quizgeschiedenis; 25 badges, wereldpaspoort, levels |

## Gegevens

Alle onderdelen gebruiken één centrale database in `public/data/`, gegenereerd door `scripts/build-data.mjs`:

- **Natural Earth** (grenzen 1:10m, rivieren, meren, gebergten, zeeën, toppen, steden) — publiek domein
- **mledoze/countries** — namen (NL/EN), hoofdsteden, buurlanden, oppervlakte, talen — ODbL
- **World Bank WDI** — inwoners (meest recente jaar, met bron en jaar in de app)
- **Köppen–Geiger 0,5°-raster** — klimaat per land en klimaatlaag
- **IANA-tijdzones**, **flag-icons** (vlaggen), hoogste punten (Wikipedia/CIA Factbook, `scripts/curated/`)
- Landschapsfoto's worden live geladen van Wikipedia/Wikimedia Commons (vrije licenties, met bronvermelding)

Opnieuw genereren:

```bash
./scripts/fetch-raw.sh scripts/raw
node scripts/build-data.mjs scripts/raw
```

Landenset: 193 VN-lidstaten + Vaticaanstad en Palestina (waarnemers) + Kosovo en Taiwan = 197 quizlanden.
Afhankelijke gebieden staan op de kaart maar tellen niet mee. Zie *Instellingen › Over de gegevens* voor de keuzes
rond betwiste gebieden, meerdere hoofdsteden en grenzen.

## Accounts (optioneel)

Zonder configuratie draait de app in gastmodus met lokale opslag (export/import mogelijk).
Voor registratie met e-mail, inloggen met Google en synchronisatie tussen apparaten:

1. Maak een Firebase-project met **Authentication** (E-mail/wachtwoord en Google) en **Firestore**.
2. Kopieer `.env.example` naar `.env.local` en vul de `VITE_FIREBASE_*`-waarden in.
3. Publiceer `firestore.rules`.

Bij het inloggen wordt lokale gastvoortgang samengevoegd met de online voortgang; daarna wordt automatisch opgeslagen.

## Techniek

React 18 · TypeScript · Vite · Tailwind CSS · Framer Motion · Lucide · D3-geo/zoom (SVG-kaart) · Canvas-wereldbol ·
Recharts · Zustand · Firebase (lazy geladen) · vite-plugin-pwa · Vitest + Testing Library.
