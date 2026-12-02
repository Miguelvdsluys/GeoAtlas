# Live multiplayer

Open **Meer → Multiplayer**. Iedere deelnemer logt in met een eigen account. Delen met vrienden hoeft niet aan te staan.

1. Kies een spelersnaam en maak een kamer (hoofdsteden, vlaggen, buurlanden of wereldmix; 5 of 10 rondes).
2. Deel de zescijferige/letterige kamercode. Er kunnen 2–8 spelers meedoen.
3. Iedereen tikt op **Ik ben klaar**. De host start.
4. Iedere vraag duurt maximaal 20 seconden en sluit eerder als alle actieve spelers geantwoord hebben.
5. Een goed antwoord levert 1.000 punten plus maximaal 500 snelheidspunten op. De vaste live stand bovenaan werkt tijdens het antwoorden bij; na iedere ronde verschijnen het juiste antwoord en de volledige tussenstand. Na zes seconden gaat de host automatisch verder.
6. Na de laatste ronde volgt het eindscorebord. Gelijke punten en aantallen goede antwoorden delen een plaats. Multiplayer kent geen persoonlijke XP toe.

## Verbinding en verlaten

De host moet de app open houden; zonder actieve host worden geen nieuwe rondes gestart en worden nog niet verwerkte punten later verwerkt. Dit wordt in het scherm uitgelegd. Heropen de kamer met dezelfde account en code om te hervatten. De laatste kamercode wordt per account lokaal bewaard. Nieuwe spelers kunnen niet aansluiten na de start. Een speler die tijdens de wedstrijd vertrekt blijft in het scorebord staan. De host sluit met **Verlaten** de kamer voor iedereen af. Er is geen achtergrondserver of automatische hostoverdracht.

## Puntentelling en privacy

Alleen ingelogde gebruikers met een kamercode kunnen die kamer vinden; kamers zijn niet doorzoekbaar als lijst. Alleen leden mogen deelnemers, rondes en punten bekijken. Alleen de host kan starten, antwoorden onthullen en doorgaan. De host genereert vragen en beheert de wedstrijd; dit is bedoeld voor vriendschappelijke wedstrijden.

De volledige vragenreeks met correcte antwoorden is alleen door de host leesbaar. Andere spelers kunnen vóór de uitslag alleen hun eigen ingestuurde antwoord lezen. Ingestuurde antwoorden en toegekende punten zijn onveranderlijk. Firebase valideert de deadline en slaat de ontvangsttijd op. De host berekent punten uit opgeslagen antwoorden; Firestore-regels controleren de puntwaarde opnieuw met dezelfde formule en tijdstempels. Spelers kunnen zelf geen score invullen. De persoonlijke voortgang en e-mailadressen worden niet naar de kamer gekopieerd. Namen en matchgegevens blijven in Firestore bewaard; er is geen automatische TTL-opruiming ingesteld.

## Firebase activeren

Publiceer de **volledige** actuele [firestore.rules](../firestore.rules) in Firestore **(default)** van project **geoatlas-game**. Deze bevat ook de bestaande voortgangs- en vriendenregels. Er zijn geen samengestelde indexen of Cloud Functions nodig. Een `permission-denied` bij aanmaken of aansluiten betekent doorgaans dat deze nieuwe regels nog niet actief zijn. Tijdens antwoorden kan het ook een dubbele of te late inzending zijn.

De regels worden met echte Firestore-emulatorclients getest vóór publicatie van web of APK. De deployworkflow probeert de regels te publiceren met de bestaande serviceaccountbinding. Als die geen deployrechten heeft, moet een projectbeheerder de regels handmatig publiceren; een geslaagde APK-build activeert geen regels.

## Verificatie

- `npm test`: vraaggeneratie, punten, gelijke standen en scherminteracties.
- `npm run test:rules`: start de Firestore-emulator (`demo-geoatlas`, poort 8185), voert de bestaande beveiligingstests uit en speelt via de echte multiplayer-API een volledige wedstrijd met twee clients. Test ook acht plaatsen, opnieuw verbinden, verlaten, te laat antwoorden, scorevervalsing en afgeschermde antwoorden. Vereist Java 21 en netwerktoegang tot de Firebase-emulator.
- `npm run build:app` en `npm run build`: Android-webbundel en web/PWA.

## Mobiele speelstand en extra quizzen

Actieve games gebruiken op mobiel het scherm zonder de gewone appnavigatie. De live puntenstand blijft boven de vraag staan; de volledige tabel verschijnt na afloop weer. Online zijn ook **Continentenstrijd**, **Bevolkingsbattle** en **Oppervlakterace** beschikbaar; Wereldmix gebruikt nu alle zes vraagtypes. Oppervlakte en inwoneraantallen komen uit de centrale landendatabase. Publiceer de bijgewerkte Firestore-regels om de extra spelvormen toe te staan.
