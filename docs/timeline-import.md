# Google Maps-tijdlijn en Google Foto's importeren (Mijn reizen)

In Mijn reizen kies je een export van je Google Maps-tijdlijn. De app vult daarmee landen en steden in en toont
statistieken. Locatiegeschiedenis is gevoelige data, dus het ontwerp is: **alles op het toestel, niets ruws bewaren,
de gebruiker kiest**.

## Ondersteunde bestanden

| Bron | Bestand | Vorm |
| --- | --- | --- |
| Android, Tijdlijn op het toestel | `Tijdlijn.json` / `Timeline.json` (Instellingen → Locatie → Locatieservices → Tijdlijn → Tijdlijngegevens exporteren) | `semanticSegments`, `rawSignals`, `userLocationProfile`; coördinaten `"52.37°, 4.89°"` |
| iPhone / oudere toestel-export | `location-history.json` | array met `visit` / `activity` / `timelinePath`; coördinaten `"geo:52.37,4.89"` |
| Google Takeout (oud) | `Semantic Location History/2019/2019_JANUARY.json` | `timelineObjects` met `placeVisit` / `activitySegment`, `latitudeE7` |
| Google Takeout (oud) | `Records.json` | `locations[]` met `latitudeE7`, `longitudeE7`, `timestamp`; wordt **gestreamd** gelezen (kan honderden MB zijn) |
| Google Takeout | `.zip` | alle `.json` in het zipbestand (uitpakken met `DecompressionStream`, ook Zip64 voor archieven > 4 GB) |
| Google Takeout van Google Foto's | `.zip` (meerdere delen, vaak vele GB) | per foto een `.json` / `.supplemental-metadata.json` met `geoData` (anders `geoDataExif`) en `photoTakenTime`. Alleen die `.json`-bestanden worden via de centrale map van de zip gelezen; foto's en video's worden nooit geopend. Een foto telt als stop. `.tgz` wordt niet ondersteund (vraag .zip aan). |

Meerdere bestanden tegelijk kiezen kan (bijv. alle maandbestanden).

## Privacy

- **Lokaal lezen.** Het bestand gaat via `<input type="file">` naar een Web Worker (`src/lib/timeline/worker.ts`). De
  worker doet geen netwerkverzoeken. Na afloop (of bij annuleren/sluiten) wordt de worker beëindigd, waarmee alles wat
  hij las uit het geheugen verdwijnt; het file-input wordt leeggemaakt.
- **Offline reverse geocoding.** Landen via point-in-polygon op de landgrenzen die al in de app zitten (inclusief
  overzeese gebieden en de vier VK-landen uit `src/lib/overseas.ts`). Steden via de dichtstbijzijnde plaats uit
  `public/data/cities.json` (GeoNames, ≥ 10.000 inwoners plus hoofdsteden, gemaakt met `node scripts/build-cities.mjs`).
  Er wordt geen geocoding-API gebruikt.
- **Direct samenvatten.** Punten worden per cel van ~1 km en per dag geteld (vroegste/laatste tijd, wel/geen stop);
  exacte coördinaten en tijden worden niet bewaard. De worker stuurt alleen terug: land- en stad-id's met aantal dagen,
  eerste en laatste jaar. Een stad draagt de coördinaten van het **stadscentrum** (openbare data), nooit die van jou.
- **`userLocationProfile`** (thuis/werk) wordt niet gelezen. Van foto-metadata wordt alleen plaats en tijd gebruikt
  (geen titel, beschrijving, personen, album of link).
- Onbekende varianten van de tijdlijnexport worden met een generieke doorloop gelezen: alles wat op een coördinaat lijkt
  (ook met komma als decimaalteken), met de tijd van het omliggende segment.
- Punten net naast de vereenvoudigde kustlijn (strand, boot, kleine eilanden) krijgen het land van de dichtstbijzijnde
  plaats binnen 40 km.
- **Gebruiker kiest.** Eerst een overzicht met vinkjes per land en stad. Landen waar je alleen doorheen reisde (geen stop
  en korter dan 3 uur op één dag) staan standaard uit. Aantal dagen en jaartallen bewaren is een aparte keuze en kan
  later gewist worden ("Dagen en jaartallen wissen").
- **Opslag.** Landen in `progress.travel` (zoals altijd, met optioneel `d`, `y0`, `y1`), steden in `progress.cities`.
  Met een account staat dat in `users/{uid}`, dat alleen de eigenaar mag lezen (firestore.rules ongewijzigd).
- **Delen.** Vrienden lezen `socialProfiles/{uid}/stats/travel`, dat alleen land-id's bevat (`socialTravel`). Steden,
  dagen en jaartallen komen daar niet in.
- **Uitloggen.** `replace`/`reset` van de voortgang wissen nu ook reizen en steden, zodat het volgende account op het
  toestel ze niet erft.

## Regels voor "bezocht"

- Land: bezocht als er een stop was, of meer dan 3 uur op één dag, of punten op meerdere dagen. Anders "doorreis".
- Stad: punt binnen de straal van een plaats (6–30 km, groter voor grote steden; de dichtstbijzijnde naar verhouding
  wint) én een stop of minstens 45 minuten op één dag.
- Dagen worden geteld in de tijdzone van het toestel.

## Code

- `src/lib/timeline/parse.ts` formaten herkennen en punten uitlezen, `RecordsScanner` voor streaming
- `src/lib/timeline/read.ts` bestanden en zip lezen
- `src/lib/timeline/aggregate.ts` cellen → landen en steden
- `src/lib/timeline/geocode.ts` offline geocoder
- `src/lib/timeline/places.ts` vormen en steden voor de worker (hoofdthread)
- `src/components/travel/TimelineImport.tsx` importvenster, `TravelTimelineStats.tsx` statistieken
- Tests: `src/test/timeline.test.ts`
