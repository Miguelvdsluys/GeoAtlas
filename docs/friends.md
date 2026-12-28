# Vrienden in GeoAtlas

## Gebruik

Open **Meer → Vrienden** (of Vrienden in de zijbalk), log in en kies een spelersnaam. Delen is opt-in. Zoek een vriend op (het begin van) de spelersnaam, of deel je vriendencode; de ontvanger moet een verzoek accepteren voordat jullie statistieken kunnen bekijken.

De ranglijst toont totale XP, week-XP (vanaf maandag) of de score van de dagelijkse uitdaging. Gelijke scores delen dezelfde plaats. Een niet-gespeelde daguitdaging telt niet als 0%. De dagelijkse uitdaging gebruikt voor iedereen dezelfde datumseed. Een gezamenlijk weekdoel telt 500 XP per deelnemer. Statistieken worden na succesvolle voortgangssynchronisatie bijgewerkt; met **Bijwerken** kun je direct publiceren.

Scores zijn door spelers gerapporteerd; er is geen server die quizresultaten controleert. Gebruik deze ranglijst als onderlinge motivatie, niet voor wedstrijden met prijzen.

## Privacy en gegevens

- `users/{uid}`: volledige voortgang en instellingen; alleen de eigenaar heeft toegang.
- `socialProfiles/{uid}`: zelfgekozen naam, deelstatus en wijzigingsdatum. Een profiel is alleen met een exacte vriendencode op te halen, niet als lijst. E-mailadressen worden hier niet opgeslagen.
- `playerNames/{uid}`: de zoeklijst: spelersnaam en dezelfde naam zonder hoofdletters en accenten. Doorzoekbaar voor ingelogde spelers die zelf delen, hooguit 20 resultaten per keer. De app zet je erin als delen aanstaat; wie dat uitzet (**Anderen kunnen mij op naam vinden**) staat er niet in; die keuze staat in `playerNames/{uid}/private/hidden`, alleen leesbaar voor diegene zelf. Delen stoppen of het account verwijderen haalt de naam weg.
- `socialProfiles/{uid}/stats/current`: alleen samengevatte XP, scores, streak, aantallen antwoorden, quizzen en badges. Alleen eigenaar en geaccepteerde actieve vrienden kunnen lezen.
- `friendships/{sender}~{recipient}`: verzoek en status. Alleen betrokken gebruikers kunnen lezen. Alleen de ontvanger kan accepteren. Beide gebruikers kunnen een verzoek of vriendschap verwijderen.

- `conquests/{id}`: een spel **Verover de wereld**: maker, uitgenodigden, deelnemers, starttijd en het aantal vragen per aanval (tien, minstens zeven goed; een spel zonder dat getal is van vóór die regel en houdt vijf en drie). Alleen zij kunnen het lezen. `players/{uid}` bevat spelersnaam en gebruikte aanvallen, `lands/{land}` de eigenaar met score en tijd. Alleen de maker nodigt uit, en alleen geaccepteerde vrienden; de regels bewaken tien aanvallen per speeldag, de week speeltijd en dat een land alleen met een beter resultaat van eigenaar wisselt. Verlaten, delen stoppen of het account verwijderen wist je naam en landen; stopt de maker, dan verdwijnt het hele spel.

**Delen stoppen** verwijdert de gedeelde statistieken en blokkeert toegang via de regels. Volledige voortgang blijft bewaard. Bestaande vriendschappen worden hervat als delen later opnieuw wordt ingeschakeld. Vriend verwijderen trekt toegang in beide richtingen in. Reeds bekeken informatie kan niet van de telefoon van een vriend worden teruggehaald.

## Firebase activeren

De volledige regels staan in [firestore.rules](../firestore.rules). Publiceer deze in de **(default)** Firestore-database van project **geoatlas-game**. Er zijn geen samengestelde indexen of Cloud Functions nodig; verzoeken gebruiken afzonderlijke queries op `from` en `to`.

De GitHub-workflow **Validate and deploy Firestore rules** test de regels tegen de Firestore-emulator en probeert ze vervolgens te publiceren met de bestaande Firebase-serviceaccountbinding. Als die geen deployrechten voor regels heeft, publiceer dan het bestand handmatig via Firebase Console → Firestore Database → Rules → Publish. De Android-workflow voert de emulatorcontroles ook uit vóór een APK wordt gepubliceerd. De app meldt `permission-denied` wanneer de actieve regels nog geen vrienden ondersteunen; de bestaande privévoortgangssynchronisatie blijft onafhankelijk werken.

## Ontwikkeling en controles

- `npm test`: berekeningen, grensgevallen en scherminteracties.
- `npm run test:rules`: echte Firestore-regels, met Java 21 en netwerktoegang tot de Firebase-emulatordownload. Gebruikt uitsluitend project `demo-geoatlas`, poort 8185 en de in-memory emulator. Raakt geen productiegegevens.
- `npm run build:app`: typecheck en APK-webbundel.
- `npm run build`: web/PWA-build.
