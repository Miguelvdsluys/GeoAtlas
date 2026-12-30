# GeoAtlas in Google Play

Alles wat nodig is om GeoAtlas in de Play Store te zetten. De afbeeldingen in deze map maak je opnieuw met
`npm run build && npx vite preview --port 4173` en daarna `npm run store` (Nederlands en Engels).

## Wat de app al regelt

| Eis van Google Play | Hoe GeoAtlas het regelt |
| --- | --- |
| Android App Bundle (AAB), ondertekend met een uploadsleutel | Elke build op `main` maakt `GeoAtlas-play.aab` (bij de GitHub-release *android-app* en als artifact *GeoAtlas-release*), ondertekend met je eigen releasesleutel |
| Doel-API 35 of hoger | `targetSdkVersion` 36 |
| Oplopende versiecode | `versionCode` = buildnummer van GitHub Actions (1.0.N) |
| App mag zichzelf niet met een APK bijwerken | De Play-build (`bundlePlay`) heeft de permissie `REQUEST_INSTALL_PACKAGES` niet en verwijst voor app-updates naar de Play Store. Inhoudelijke updates (webcode) komen nog steeds direct binnen; Google staat dat toe voor JavaScript in een WebView |
| Privacybeleid | https://geoatlas-game.web.app/privacy.html (ook in de app: Instellingen → Over → Privacybeleid) |
| Account verwijderen in de app én via het web | Instellingen → Account verwijderen. Weblink: https://geoatlas-game.web.app/privacy.html#verwijderen |

## Stappenplan

1. **Ontwikkelaarsaccount**: maak een account op https://play.google.com/console (eenmalig $25, identiteitsverificatie).
   Daarmee is ook de Android-ontwikkelaarsverificatie voor de Play-versie geregeld.
2. **App maken**: *Alle apps → App maken*. Naam `GeoAtlas`, standaardtaal Nederlands, *App*, *Gratis*.
3. **AAB uploaden**: download `GeoAtlas-play.aab` van
   https://github.com/Miguelvdsluys/GeoAtlas/releases/tag/android-app en upload hem bij *Testen → Gesloten testen*
   (of eerst *Interne tests*). Kies bij de eerste upload **Play App Signing** (standaard).
4. **Google-inloggen laten werken**: Google ondertekent de Play-versie met een eigen sleutel. Ga naar
   *Testen en releasen → App-integriteit → App-ondertekening* en kopieer de **SHA-1** en **SHA-256** van de
   *App signing key certificate*. Voeg ze in Firebase toe: *Projectinstellingen → Je apps → Android-app
   com.geoatlas.game → Vingerafdruk toevoegen*. Zonder deze stap werkt "Inloggen met Google" niet in de Play-versie.
5. **Testers**: nieuwe persoonlijke ontwikkelaarsaccounts moeten eerst een **gesloten test met minstens 12 testers,
   14 dagen achter elkaar** draaien voordat je productietoegang kunt aanvragen. Voeg de Gmail-adressen van de
   testers toe aan de gesloten test en deel de testlink.
6. **Store-vermelding en formulieren** invullen met de teksten en antwoorden hieronder.
7. **Productie aanvragen** na de testperiode (*Dashboard → Productietoegang aanvragen*).

> Let op: de Play-versie en de APK van GitHub zijn met verschillende sleutels ondertekend. Wie van de GitHub-versie
> naar de Play-versie overstapt, logt eerst in (dan staat de voortgang in de cloud), verwijdert de oude app en
> installeert GeoAtlas uit de Play Store.

## Store-vermelding

**Categorie**: Onderwijs · **Tags**: Trivia, Educatief, Aardrijkskunde · **Contact-e-mail**: vul je eigen adres in
(verplicht, wordt openbaar getoond) · **Privacybeleid**: https://geoatlas-game.web.app/privacy.html

**Afbeeldingen**: `icon-512.png`, `feature-graphic-nl.png` / `feature-graphic-en.png`, en de screenshots in
`screenshots/nl` en `screenshots/en` (1440 × 2560, 8 stuks: dashboard, quizzen, kaartquiz, vlaggen, atlas, wereldpuzzel, dagelijkse uitdaging,
voortgang). Ze tonen voorbeeldvoortgang op 10 maart, zodat er geen seizoensbanners op staan.

### Nederlands

**App-naam** (max 30): `GeoAtlas: aardrijkskunde quiz`

**Korte beschrijving** (max 80):
`Leer landen, hoofdsteden en vlaggen met kaarten, quizzen en je vrienden.`

**Volledige beschrijving**:

```
Leer de wereld kennen met GeoAtlas: een interactieve wereldatlas met quizzen die zich aanpassen aan wat je al weet.

WERELDATLAS
• Zoom en verken alle 197 landen, met hoofdsteden, vlaggen, bevolking, oppervlakte en buren
• Bekijk de wereld als kaart of als draaiende wereldbol, met kaartlagen voor klimaat, tijdzones en meer
• Vergelijk tot vier landen naast elkaar, ook op ware grootte

QUIZZEN
• Meer dan twintig quizvormen: landen aanwijzen op de kaart, hoofdsteden, vlaggen, silhouetten, buurlanden, grensroutes, grenshoppen, plaatsen prikken, groter of kleiner, cultuur, skylines, landschappen en meer
• Elke quiz heeft 20 tot 30 levels, van beginner tot expert: verdien sterren en speel het volgende level vrij
• Versla de eindbaas van elk werelddeel
• Kies een werelddeel en moeilijkheid, of speel de hele wereld

SPELLEN
• Wereldpuzzel: leg de landen als puzzelstukjes op hun plek
• Vlag tekenen, Volg de lijn, Spookrace tegen je vrienden en Partymodus voor 2 tot 6 spelers op één telefoon
• Elke dag een nieuwe dagelijkse uitdaging, Warmer of kouder en Grenshoppen, en elke week een nieuwe detectivezaak

SLIM LEREN
• De leermodus herhaalt precies wat je nog lastig vindt (gespreide herhaling)
• Je fouten worden bewaard zodat je ze gericht kunt oefenen

VOORTGANG
• Zie per land, werelddeel en vaardigheid hoe goed je het kent
• Verdien XP, levels, badges en titels, houd je streak vast en klim in de weekcompetitie
• Houd in Mijn reizen bij welke landen en steden je hebt bezocht

SAMEN SPELEN
• Voeg vrienden toe, vergelijk je statistieken en daag ze uit voor dezelfde quiz
• Speel live multiplayer tegen of samen met elkaar

Geen reclame. Werkt zonder account; met een gratis account wordt je voortgang op al je apparaten bewaard.
```

### English

**App name** (max 30): `GeoAtlas: geography quiz`

**Short description** (max 80):
`Learn countries, capitals and flags with maps, quizzes and your friends.`

**Full description**:

```
Get to know the world with GeoAtlas: an interactive world atlas with quizzes that adapt to what you already know.

WORLD ATLAS
• Zoom in and explore all 197 countries, with capitals, flags, population, area and neighbours
• View the world as a map or as a spinning globe, with layers for climate, time zones and more
• Compare up to four countries side by side, including their true size

QUIZZES
• More than twenty quiz types: find countries on the map, capitals, flags, silhouettes, neighbours, border routes, border hopping, pinpointing places, higher or lower, culture, skylines, landscapes and more
• Every quiz has 20 to 30 levels, from beginner to expert: earn stars and unlock the next level
• Beat the boss of every continent
• Pick a continent and difficulty, or play the whole world

GAMES
• World puzzle: put the countries in place like puzzle pieces
• Draw the flag, Follow the line, Ghost race against your friends and Party mode for 2 to 6 players on one phone
• A new daily challenge, Warmer or colder and Border hop every day, and a new detective case every week

SMART LEARNING
• Learn mode repeats exactly what you still find hard (spaced repetition)
• Your mistakes are saved so you can practise them

PROGRESS
• See how well you know each country, continent and skill
• Earn XP, levels, badges and titles, keep your streak and climb the weekly league
• Keep track of the countries and cities you have visited in My travels

PLAY TOGETHER
• Add friends, compare your statistics and challenge them to the same quiz
• Play live multiplayer against or together with each other

No ads. Works without an account; a free account keeps your progress on all your devices.
```

## Formulieren in de Play Console (*App-content*)

**Privacybeleid**: https://geoatlas-game.web.app/privacy.html

**Advertenties**: Nee, de app bevat geen advertenties.

**App-toegang**: *Sommige functionaliteit is beperkt*. Vrienden en multiplayer vereisen inloggen. Maak een
testaccount (e-mail + wachtwoord) in de app en vul die gegevens hier in, met de uitleg:
"Inloggen via Instellingen → Account. Vrienden en Multiplayer staan in het menu Meer."

**Contentbeoordeling (IARC)**: categorie *Trivia, quiz of educatief* (Referentie/educatief).
Geweld, angst, seksualiteit, gokken, drugs, grof taalgebruik: nee. Gebruikers kunnen met elkaar communiceren:
**ja, beperkt** (zelfgekozen naam en scores zichtbaar voor vrienden en medespelers; er is geen chat). Deelt
locatie: nee. Digitale aankopen: nee.

**Doelgroep**: kies **13 jaar en ouder**. (Kies je jonger dan 13, dan gelden de extra eisen van het
Gezinsbeleid, onder andere voor inloggen met Google.) "Kan de app onbedoeld kinderen aanspreken?": nee.

**Nieuws-app**: nee · **Gezondheidsapp**: nee · **Financiële functies**: geen · **Overheidsapp**: nee.

**Gegevensbeveiliging (Data safety)**:

- Verzamelt of deelt de app gegevens? **Ja, verzamelt** (niet gedeeld met derden; Firebase is een dienstverlener).
- Worden gegevens versleuteld verzonden? **Ja**.
- Kunnen gebruikers verwijdering aanvragen? **Ja** (in de app en via https://geoatlas-game.web.app/privacy.html#verwijderen).
- Verzamelde gegevenstypen (allemaal **optioneel**, alleen met een account, doel *App-functionaliteit* en
  *Accountbeheer*, niet gedeeld, niet tijdelijk verwerkt):
  - Persoonlijke info → **Naam**
  - Persoonlijke info → **E-mailadres**
  - Persoonlijke info → **Gebruikers-ID's**
  - Foto's en video's → **Foto's** (alleen de profielfoto van Google): of laat dit weg, de foto wordt niet
    opgeslagen, alleen getoond. Kies weglaten.
  - App-activiteit → **App-interacties** (quizresultaten en voortgang)
  - App-activiteit → **Andere door gebruikers gegenereerde content**: **ja** (bezochte landen en steden in Mijn reizen,
    zelf ingevuld; geen apparaatlocatie)
- Locatie, contacten, financiële gegevens, gezondheid, berichten, audio, bestanden, agenda, apparaat-ID's,
  crashlogs, diagnostiek: **niet verzameld**.

**Machtigingen**: de Play-versie vraagt alleen internet en meldingen (dagelijkse herinnering, Android 13+ vraagt
toestemming), plus trillen en het opnieuw inplannen van de herinnering na een herstart. Geen exacte alarmen en geen gevoelige permissies die een verklaring nodig hebben.
