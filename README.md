# GeoAtlas

Een interactieve geografie-app: wereldatlas, twintig quizvormen en een slimme leermodus met spaced repetition.
Standaard in het Nederlands, met een Engelse vertaling. Werkt als installeerbare PWA en offline na de eerste keer laden.

Een volledig overzicht (alle spelmodi, architectuur, Firestore, controles, uitrol en bekende aandachtspunten) staat in [docs/GEOATLAS.md](docs/GEOATLAS.md).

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
| **Leermodus** | SM-2 spaced repetition, sessies van 5/10/15 min (hervatbaar), flashcards, leerdoelen met deadline, leerreis per continent; warmer of kouder met onbeperkte pogingen en een optionele hint |
| **Ontdekken / Vergelijken** | 11 collecties, draaiende wereldbol; tot 4 landen vergelijken met tabel, grafiek, kaart, ware-grootte-overlay en Mercator-effect |
| **Voortgang / Prestaties** | Heatmap, onderwerpen, activiteit, ontwikkeling, fouten, quizgeschiedenis; 57 badges inclusief mythische prestaties, wereldpaspoort, levels; extra geanimeerde profielranden, avatars, banners en titels |

### Warmer of kouder

Via **Leermodus → Warmer of kouder** oefen je zonder pogingenlimiet. Via **Quizzen → Warmer of kouder** speel je tien oplopende levels of een vrije quiz, met 8/6/5/4 pogingen per land voor beginner/gemiddeld/gevorderd/expert. Afstanden en richting gebruiken de middelpunten van landen. Herhaalde gokken tellen niet mee.

De moeilijkste nieuwe beloningen vragen onder andere 100 opeenvolgende speeldagen, een compleet wereldpaspoort of drie sterren op tien verschillende masterlevels. De ijskristallenrand vereist tien nieuwe wereldquizzen op expert van minstens vijf vragen, met elk land binnen drie pogingen zonder hints. Oefenen, herhaalde seeds, vaste levels en beperkte landenpools tellen niet mee voor deze precisiebeloning.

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

## Mobiele app (Android en iOS)

GeoAtlas is met [Capacitor](https://capacitorjs.com) ook een echte app (`android/`, `ios/`, app-id `com.geoatlas.game`).
De app bevat alle kaarten en gegevens zelf en werkt dus offline; alleen landschapsfoto's en synchronisatie gebruiken internet.

**APK downloaden zonder Android Studio:** elke push start de workflow *Android app* (tabblad *Actions* op GitHub).
Open de laatste groene run en download onder *Artifacts* `GeoAtlas-debug-apk`. Zet het `.apk`-bestand op je telefoon en
installeer het (sta "installeren uit onbekende bronnen" toe).

**Voor Google Play** heb je een ondertekende `.aab` nodig. Maak eenmalig een sleutel:

```bash
keytool -genkey -v -keystore geoatlas-release.jks -alias geoatlas -keyalg RSA -keysize 2048 -validity 10000
```

Voeg in GitHub onder *Settings › Secrets and variables › Actions* toe: `ANDROID_KEYSTORE_BASE64` (uitvoer van
`base64 -w0 geoatlas-release.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`geoatlas`) en `ANDROID_KEY_PASSWORD`.
Daarna levert de workflow ook `GeoAtlas-release` met een ondertekende APK en AAB. Bewaar de `.jks` goed: zonder die sleutel
kun je geen updates meer publiceren.

**Lokaal bouwen:** `npm run app:android` (opent Android Studio) of `npm run app:ios` (opent Xcode, alleen op een Mac).
Na wijzigingen in de webcode: `npm run app:sync`. Iconen en splashscreen staan in `assets/` (`npm run app:assets`).

In de app log je in met e-mail en wachtwoord; Google-login via een pop-up werkt alleen in de webversie.
