# GeoAtlas: overzicht

Alles wat belangrijk is om GeoAtlas te begrijpen, te testen en uit te rollen, op één plek.
Bijgewerkt op 16 december 2026 (tot en met PR #40).

Meer detail: [README](../README.md) (starten, gegevens, Android-build), [vrienden](friends.md), [live multiplayer](multiplayer.md).

---

## 1. Wat is GeoAtlas?

Een interactieve geografie-app: wereldatlas, veel quizvormen, een leermodus met spaced repetition en sociale functies
(vrienden, uitdagingen, live multiplayer). Standaard Nederlands, met Engelse vertaling.

- **Web/PWA**: installeerbaar en offline bruikbaar na de eerste keer laden. Gehost op Firebase Hosting (project `geoatlas-game`).
- **Android-app** (en iOS-project) via Capacitor, app-id `com.geoatlas.game`. Bevat alle kaarten en gegevens zelf.
- **Zonder account** werkt alles lokaal (gastmodus). Met een account (e-mail/wachtwoord, Google op het web) synchroniseert de voortgang via Firestore.

Landenset: 193 VN-lidstaten + Vaticaanstad, Palestina, Kosovo en Taiwan = **197 quizlanden**. Afhankelijke gebieden staan op de kaart maar tellen niet mee als land.

---

## 2. Onderdelen en spelmodi

### Basis

| Onderdeel | Route | Inhoud |
|---|---|---|
| Dashboard | `/` | Kennisniveau, XP/level, streak (met bevriezers), kenniskaart, dagelijkse uitdaging, weekgrafiek, land/weetje van de dag, weekcompetitie |
| Wereldatlas | `/atlas` | 2D-kaart en 3D-wereldbol, 7 projecties, kaartlagen (politiek, fysiek, klimaat, tijdzones, kenniskaart, **ontdekkingskaart**…), zoeken, afstandsmeter, landenpaneel |
| Quizzen | `/quizzes` | Vind/raad het land, hoofdsteden, vlaggen, silhouetten, buurlanden, pinpoint, groter/kleiner, landschap, fysieke geografie, Border Challenge, Mystery Country, rangschikken, Wereldmeester, Alle landen; levels; **eindbazen** bovenaan |
| Leermodus | `/learn` | SM-2 spaced repetition, sessies van 5/10/15 min, flashcards, leerdoelen, leerreis per continent |
| Ontdekken / Vergelijken | `/discover`, `/compare` | Collecties; tot 4 landen vergelijken (tabel, grafiek, ware grootte) |
| Dagelijkse uitdaging | `/daily` | Daguitdaging (zelfde seed voor iedereen), **Warmer of kouder**, **Detectivezaak** |
| Voortgang / Prestaties | `/progress`, `/achievements` | Heatmap, fouten, geschiedenis, badges, wereldpaspoort |
| Vrienden | `/friends` | Vriendencode, ranglijst (XP, week-XP, daguitdaging), levelscores, uitdagingen, reiskaart van vrienden |
| Multiplayer | `/multiplayer` | Live kamers voor 2-8 spelers, ook **Samen** (co-op) |
| Account / Instellingen | `/account`, `/settings` | Inloggen, synchronisatie, taal, **App-versie** (live updates) |

### Levels
Elk level heeft **elke poging dezelfde vragen** (seed `level:<id>`), alleen de volgorde kan verschillen. Zo is de vriendenranglijst per level eerlijk. Voor een level start verschijnt een introscherm (`LevelIntro`).

### Toegevoegd in PR #37
1. **Streak-bevriezer**: elke 7 streakdagen één bevriezer (max. 2). Een gemiste dag wordt opgevangen (❄ in de kalender).
2. **Vriend uitdagen** (niet live): na een quiz speelt een vriend later exact dezelfde vragen (zelfde seed). Opslag in Firestore-collectie `challenges`.
3. **Resultaat delen**: deelknop met 🟩🟨🟥-vakjes, via deelmenu of klembord.
4. **Warmer of kouder**: dagpuzzel, raad het land in 6 pogingen met afstand, richting en "temperatuur".
5. **Weekcompetitie**: divisies Brons t/m Diamant met XP-doel per week. Volgt uit XP per dag, geen extra opslag.
6. **Ontdekkingskaart**: kaartlaag waarop landen onder de mist liggen tot je ze kent.
7. **Thema-evenementen**: seizoensquizzen (Winterreis, Oud & nieuw, Carnaval, Koningsdag…) met stempels, banner en titel.
8. **Android-widget "Land van de dag"**: vlag, land, streak en status van de uitdaging op het startscherm.

### Toegevoegd in PR #39
1. **Wereldpuzzel** (`/puzzle`): landen van een werelddeel als puzzelstukjes op een lege kaart slepen; sterren, XP, snelste tijd.
2. **Eindbazen**: per werelddeel een baas met levensbalk; snel antwoord = dubbele schade, drie fouten = verloren. Laatste baas: De Kaartvreter.
3. **Partymodus** (`/party`): 2-6 spelers op één telefoon, om de beurt 5 vragen, podium. Geen account of internet nodig.
4. **Detectivezaak van de week** (`/detective`): volg de dief langs vijf landen met aanwijzingen. Iedereen dezelfde zaak per week.
5. **Mijn reizen** (`/travels`): bezochte landen en verlanglijst op een kaart, quiz over je reizen, delen; vrienden zien je reiskaart.
6. **Samen spelen**: co-op in live multiplayer; iedereen krijgt een geheime tip (één fout antwoord wegstrepen), team speelt voor een medaille.

### Verbeterd in PR #40 (Mijn reizen)
- **Elk gebied apart**: overzeese delen (Frans-Guyana, Réunion, Caribisch Nederland, Spitsbergen…) en gebieden met eigen vorm (Aruba, Curaçao, Groenland…) zijn los aan te tikken en tellen als "gebieden", niet als landen.
- **VK los**: Engeland, Schotland, Wales en Noord-Ierland apart (`src/data/uk-parts.json`). Eén ervan telt als bezoek aan het VK.
- **Volledig scherm** voor de reiskaart, met namen op de kaart bij inzoomen.

---

## 3. Architectuur

**Stack**: React 18 · TypeScript · Vite · Tailwind · Framer Motion · D3-geo/zoom (SVG-kaart) · Canvas-wereldbol · Recharts · Zustand · Firebase (lazy geladen) · vite-plugin-pwa · Capacitor 8 · Vitest + Testing Library.

```
src/
  pages/        één bestand per route (Dashboard, Atlas, Quizzes, Daily, Friends, Multiplayer, Puzzle, Party, Detective, Travels…)
  components/   UI per onderdeel: quiz/, map/, multiplayer/, challenge/, profile/, passport/, layout/
  lib/          spellogica zonder UI: quiz/, srs, xp, streak, levels, league, bosses, puzzle, party, detective,
                hotcold, travel, overseas, challenge, multiplayer, social, liveUpdate, widget, share…
  state/        Zustand-stores: progress, settings, auth, social(+Firebase), multiplayer
  data/         atlas-data, weetjes, cultuur, foto's, VK-delen
  i18n/         nl.ts, en.ts
public/data/    centrale landendatabase (gegenereerd door scripts/build-data.mjs)
android/, ios/  Capacitor-projecten (widget = native code in android/)
scripts/        data bouwen, rules-tests, e2e-app-check, live-update-test, foto's ophalen
```

**Voortgang**: lokaal in `localStorage`, bij inloggen samengevoegd met de cloud (gastvoortgang gaat mee naar het account).
Bij uitloggen wordt lokale voortgang gewist zodra die in de cloud staat, zodat een volgend account op het apparaat er niets van erft
(sleutel `geoatlas-progress-owner`). Synchronisatie overschrijft geen voortgang van andere apparaten.

**Willekeur met seeds**: daguitdaging (datum), levels (`level:<id>`), uitdagingen (seed opgeslagen in `challenges`), detectivezaak (week).
Zo krijgt iedereen dezelfde vragen waar dat eerlijk moet zijn.

---

## 4. Firebase en Firestore

Project **`geoatlas-game`**, database **(default)**. Geen samengestelde indexen of Cloud Functions nodig.

| Pad | Inhoud | Wie mag |
|---|---|---|
| `users/{uid}` | Volledige voortgang als JSON-string (`progress`, < 900 KB) | Alleen de eigenaar |
| `socialProfiles/{uid}` | Naam, `active` (delen aan/uit), `updatedAt` | Ophalen met exacte code; geen lijst |
| `socialProfiles/{uid}/stats/{current,detail,levels,daily,look,travel}` | Samengevatte stats, levelscores, uiterlijk, reiskaart | Eigenaar + geaccepteerde actieve vrienden lezen |
| `friendships/{van}~{naar}` | Vriendschapsverzoek en status | Betrokkenen; alleen ontvanger accepteert |
| `challenges/{id}` | Uitdaging: quiz + seed + score verzender; ontvanger vult één keer zijn score in | Verzender en ontvanger |
| `invites/{code}~{naar}` | Uitnodiging voor een live kamer | Verzender en ontvanger |
| `multiplayer/{code}` (+ `players`, `questions`, `rounds/{i}/points`, `rounds/{i}/answers`) | Live kamers, ook `coop` en `eliminate`-tips | Leden; antwoorden en punten onveranderlijk, punten opnieuw gecontroleerd in de rules |

Alle regels staan in [`firestore.rules`](../firestore.rules) en worden getest met de emulator (`scripts/test-social-rules.mjs` en de multiplayer-tests).

> **Rules publiceren gaat met de hand.** De workflow *Validate and deploy Firestore rules* test de regels, maar de deploystap faalt
> ("Firebase denied deployment authorization"): het serviceaccount mist de rol **Firebase Rules Admin**. Na elke wijziging aan
> `firestore.rules`: Firebase Console → Firestore Database → Rules → plak het volledige bestand → **Publish**.
> Zonder nieuwe regels krijg je `permission-denied` bij de nieuwe functie; de gewone voortgangssync blijft werken.

---

## 5. Controles (voor elke PR)

```bash
npx tsc --noEmit      # typecheck
npx vitest run        # unit- en componenttests (~400 tests)
npx vite build        # productiebuild
npm run test:rules    # Firestore-rules en multiplayer in de emulator (Java 21 nodig; gebruikt demo-geoatlas, poort 8185)
```

Extra: `npm run build:app` (Android-webbundel), `scripts/e2e-app-check.sh` en `scripts/e2e-live-update.sh` (emulator, via de Android-workflow).

---

## 6. CI en uitrol

| Workflow | Wanneer | Wat |
|---|---|---|
| Deploy to Firebase Hosting on PR | Elke PR | Build + previewkanaal |
| Deploy to Firebase Hosting on merge | Push naar `main` | Tests, rules-tests, build, deploy naar kanaal `live` |
| Validate and deploy Firestore rules | Push naar `main` en `claude/**` | Rules-tests (groen) + deploy (**faalt op rechten**, zie hierboven) |
| Android app | Push naar `main`, of handmatig (workflow_dispatch) op een branch | Tests, webbundel (`bundle.zip`) voor live updates, APK (en met sleutel: ondertekende APK + AAB), GitHub-release |
| Photos | Handmatig | Landschapsfoto's ophalen |

**Android-updates**
- Nieuwste APK: `https://github.com/Miguelvdsluys/GeoAtlas/releases/latest/download/GeoAtlas.apk`.
- **Live updates** (webcode, schermen, quizzen, data) komen via `@capawesome/capacitor-live-update` met bundels als GitHub-release-assets.
  De app downloadt een nieuwe bundel op de achtergrond; die geldt **pas na een herstart**. Controleren: **Instellingen → App-versie**.
  Een bundel die niet binnen 10 seconden start, wordt automatisch teruggedraaid.
- **Native wijzigingen** (zoals de widget, nieuwe Capacitor-plugins) komen niet mee met een live update: daarvoor is een **nieuwe APK** nodig.
- Wijzigingen bereiken de app pas na een merge naar `main`.

---

## 7. Bekende aandachtspunten

- **Rules-deploy faalt** in CI (rechten serviceaccount). Rules altijd handmatig publiceren tot het serviceaccount *Firebase Rules Admin* krijgt.
- **Multiplayer leunt op apparaatklokken** (open bug): loopt de klok van de host voor, dan worden rondes meteen onthuld.
- **De host moet de app open houden** in live multiplayer; er is geen automatische hostoverdracht of achtergrondserver.
- **Scores zijn door spelers gerapporteerd** (behalve multiplayerpunten, die de rules controleren): ranglijsten zijn voor de lol, niet voor prijzen.
- **Levelscores van vrienden** zijn best effort en verschijnen alleen als de gepubliceerde rules dat doc toestaan.
- **Google-login** werkt in de app alleen met `android/app/google-services.json`; anders alleen e-mail/wachtwoord.
- **Geen TTL-opruiming** voor multiplayerkamers en uitdagingen in Firestore.
- Android SDK is niet in de cloudcontainer beschikbaar; Android-builds draaien alleen in de workflow.

---

## 8. Werkafspraken

- Communicatie, commitberichten en PR-teksten in het **Nederlands**.
- Elke PR: de vier controles hierboven groen; vermeld in de PR of `firestore.rules` opnieuw gepubliceerd moet worden en of er een nieuwe APK nodig is.
- Miguel test in de Android-app, dus na de merge: app herstarten (Instellingen → App-versie) om de live update te krijgen.
