<img src="assets/icon.png" width="120" alt="Icoon van Mijn Dashboard">

# Mijn Dashboard

[English](README.en.md)

Een rustige plek om te studeren en te werken. Je ziet wat er nu telt, start een focussessie en laat de app je examens plannen, met je agenda, taken, e-mail en nieuws erbij. Als app op je Mac, of op je eigen server en dan op elk apparaat.

![Home op een computer: de dag van nu, taken, agenda, maand, weer, e-mail en nieuws](docs/computer.jpg)

![Op een iPhone: Home, het focusscherm, de focuspagina en een studieplan](docs/iphone.jpg)

## Installeren op een Mac

1. Installeer [Node.js](https://nodejs.org/en/download) (de LTS-versie), als je dat nog niet hebt.
2. Open Terminal en plak deze regel:

   ```bash
   mkdir -p ~/mijn-dashboard && curl -fsSL https://github.com/Tmenten/My-Dashboard/archive/main.tar.gz | tar xz --strip-components=1 -C ~/mijn-dashboard && cd ~/mijn-dashboard && npm install && npm run app
   ```

Daarna staat **Mijn Dashboard** in de map Programma's van je gebruiker (`~/Applications`).
Open hem met Cmd + spatie en typ "Mijn Dashboard". Terminal heb je dan niet meer nodig.

**Bijwerken**: sluit de app en plak dezelfde regel opnieuw. Je gegevens blijven staan.

Op Windows of Linux: download het project, open een terminal in die map en voer `npm install` en daarna `npm start` uit.
Dat is niet getest op Windows.

## Op een Proxmox-server, bereikbaar via Tailscale

Nodig: Proxmox 8.2 of nieuwer op een server met een Intel- of AMD-processor, en een (gratis) [Tailscale](https://tailscale.com)-account met Tailscale op je Mac en telefoon.

1. Open Proxmox in je browser, klik links op je server en kies **Shell**.
2. Voer uit:

   ```bash
   bash -c "$(curl -fsSL https://raw.githubusercontent.com/Tmenten/My-Dashboard/main/server/proxmox.sh)"
   ```

   Dit maakt een nieuwe container met Debian en zet het dashboard erin. Bestaande containers en VM's blijven ongemoeid.
   Heet je opslag niet `local-lvm`, zet dan `OPSLAG=naam` voor de opdracht.
3. Onderweg verschijnt er een link van Tailscale. Open die en log in met je eigen account. Soms volgt er een tweede link om HTTPS aan te zetten.
4. Aan het eind staat het adres, zoals `https://dashboard.jouw-netwerk.ts.net`. Open dat op een apparaat met Tailscale aan.

Op je iPhone: open het adres in Safari, tik op Deel en kies **Zet op beginscherm**. Op je Mac: in Safari **Archief > Voeg toe aan Dock**.

Heb je al een Debian- of Ubuntu-server? Voer daar als root `server/installeer.sh` uit.

**Verhuizen van je Mac naar de server**: kies in de Mac-app bij Instellingen, Back-up voor **Back-up opslaan** en op de server
voor **Back-up terugzetten**. Je afspraken, taken en instellingen verhuizen mee. Je e-mail koppel je daar opnieuw. Daarna staan de Mac-app en de server los van elkaar, dus
gebruik er één.

**Bijwerken**: voer `pct exec NUMMER -- bash /root/installeer.sh` uit in de Proxmox-shell, met het nummer van de container. Je gegevens blijven staan.

**Wie kan erbij**: alleen het Tailscale-account waarmee je de server hebt aangemeld, op elk toestel dat met dat account is
ingelogd. Gebruikt iemand anders zo'n toestel, dan kan die er dus ook bij. Deel je andere apparaten uit je Tailscale-netwerk met iemand, dan komt die niet in het dashboard. Het dashboard staat niet op het
open internet en is ook niet te openen vanaf je gewone thuisnetwerk zonder Tailscale.

## Wat kan het

- **Kennismaking**: de eerste keer kies je je taal, zet je drie dingen voor vandaag klaar en koppel je wat je wilt. Drie korte stappen, en je kunt ze overslaan.
- **Nu**: bovenaan Home staat waar je in zit, tot wanneer je vrij bent en welke taak je het best eerst doet. Eén tik en je bent bezig.
- **Je dag plannen en afsluiten**: 's morgens kies je wat er met de rest van gisteren gebeurt en met welke drie taken je begint, en je ziet of het in je dag past. Wil je dat, dan krijgen die drie meteen een uur in je agenda, rond je afspraken. Loop je achter, dan schuif je met één tik alles op vanaf nu. 's Avonds kijk je terug, zet je morgen klaar en is het dashboard stil.
- **Focus**: een sessie van 25, 50 of 90 minuten, of zonder einde. De zon trekt over het scherm terwijl je werkt. Daarna volgt een pauze die past bij hoe lang je werkte. Er is ruis, regen of golfgeluid, je vinkt stappen af terwijl je bezig bent, en een gedachte die je afleidt, parkeer je bij je taken. Geen zin? Begin met vijf minuten. Stop je vroeger, dan schrijf je op waar je bent gebleven en zie je dat de volgende keer terug. E-mail en nieuws houden zich intussen stil. De timer loopt op de server, dus je telefoon en je computer tonen dezelfde. In de Mac-app loopt hij op je Mac.
- **Examens en deadlines**: vul de datum en je leerstof in, en je krijgt een studieplan: elk onderdeel eerst leren, en later nog twee keer herhalen met dagen ertussen. Het plan houdt rekening met je afspraken en je andere examens, zet nooit meer dan vier blokken op een dag als dat kan, en zegt het als je tijd tekortkomt. Blijft er iets liggen of verandert de datum, dan wordt het opnieuw verdeeld. Met een uur en een lokaal erbij staat je examen ook in je agenda.
- **Test jezelf**: schrijf vragen en antwoorden per vak en overhoor jezelf, in je hoofd of door het antwoord te typen, en ook omgekeerd. Wat je niet wist, komt morgen terug; wat je kent, na steeds meer dagen, en altijd nog voor je examen. Na een studieblok kun je meteen je vragen over dat vak doen.
- **Voortgang**: je focustijd per dag en per vak, met een dagdoel dat je zelf kiest. Vergat je de timer, dan voeg je je tijd achteraf toe. Geen reeksen die je kunt breken.
- **Meldingen**: een seintje voor een afspraak, aan het einde van een sessie of pauze, en op je eigen uur om je dag te plannen en af te sluiten. Je zet ze per toestel aan bij Instellingen, Meldingen. Op een iPhone kan dat alleen als het dashboard op je beginscherm staat. Ze gaan versleuteld via de meldingsdienst van je toestel (Apple, Google of Mozilla). In de Mac-app komen ze zolang de app open staat.
- **Home**: je eigen beginscherm met widgets voor je agenda, taken, examens, e-mail, nieuws en het weer, en ook een maandoverzicht, snel plannen, notities en links naar eigen sites. Houd een widget lang vast, of kies onderaan **Home aanpassen**, om widgets toe te voegen, te verslepen, te vergroten of te verwijderen. Je telefoon en je computer hebben elk hun eigen indeling. Tik op de titel van een widget om dat onderdeel te openen.
- **Volledige pagina's**: op een computer opent de balk bovenaan elk onderdeel als volledige pagina, met een grote maand- of weekkalender, je taken in kolommen, het nieuws als kaarten en je e-mail met een leesvenster.
- **Weer**: kies je gemeente in de weerwidget. De gegevens komen van [Open-Meteo](https://open-meteo.com/), zonder account. Die dienst krijgt de naam die je opzoekt en daarna alleen de plaats, op ongeveer een kilometer nauwkeurig.
- **SMC Terminal**: vul in de widget het adres van je SMC Terminal in. Je ziet de kansen van de scanner. Je saldo, rendement en aantal open posities komen erbij als je dit dashboard daar aan je account koppelt. Het dashboard leest alleen en kent je wachtwoord niet.
- **Snel plannen**: typ "tandarts morgen 14u30" en het staat in je agenda. Zonder uur wordt het een taak. "Van 9 tot 10u", "vrijdag", "24 december" en "24/12" werken ook, net als "elke maandag en woensdag", "om half drie", "morgenavond 8 uur", "over een week" en "dit weekend".
- **Agenda**: bekijk je dag als lijst of per uur, of zie de hele week. Tik op de maand voor een maandoverzicht. Afspraken kunnen herhalen en een kleur, locatie en notitie hebben. Je kunt ook je Google Agenda koppelen via het geheime iCal-adres. Een gekoppelde agenda is alleen-lezen. Op een computer versleep je een afspraak naar een andere dag of een ander uur, en een taak naar het uur waarop je ze wilt doen. Zo'n blok blijft bij zijn taak horen: vink je de taak af of schuif je ze door, dan verandert je agenda mee.
- **Taken**: vink af, schuif door naar morgen of plan ze in op een uur. Wat je niet afkrijgt, staat de volgende dag vanzelf weer bij vandaag. Op een telefoon veeg je naar rechts voor klaar en naar links voor morgen. Een taak kan stappen hebben, en kan terugkomen: vink je hem af, dan staat de volgende keer klaar.
- **Zoeken**: het vergrootglas (of Cmd + K) zoekt in je afspraken, taken, vragen, inbox en het nieuws. Typ de naam van een vak en je vindt alles wat erbij hoort.
- **Sneltoetsen** op een computer: N maakt een taak, A een afspraak, F opent focus, P plant je dag, 1 tot 6 kiezen een onderdeel en Cmd + Z maakt je laatste actie ongedaan. Met ? zie je de hele lijst.
- **Zonder verbinding**: het dashboard opent meteen, met wat je de vorige keer zag. Wijzigen kan pas weer met verbinding.
- **Talen**: Nederlands en Engels. De app begint in de taal van je toestel; kies een andere bij Instellingen, Uiterlijk. Ook snel plannen verstaat dan Engels, zoals "dentist tomorrow 2:30pm".
- **Aanpassen**: licht of donker, kleur, achtergrond, tekstgrootte, en welke onderdelen je ziet en in welke volgorde. De instellingen gelden op al je toestellen die dezelfde server gebruiken.
- **Nieuws**: koppen van VRT NWS, HLN en De Morgen. Bij Instellingen voeg je andere sites toe, haal je ze weg of verberg je berichten over bepaalde onderwerpen.
- **E-mail**: lees en beantwoord je inbox van Gmail, iCloud of een andere dienst met IMAP. Gmail en iCloud vragen een app-wachtwoord; bij Instellingen staat hoe je dat maakt. Open je een bericht, dan staat het daarna op gelezen, ook in je andere mailapps. Dat kun je per bericht terugdraaien of bij Instellingen uitzetten. Berichten staan er met hun eigen opmaak, zonder scripts en zonder de onzichtbare plaatjes waarmee afzenders zien dat je een mail opende. Ook andere afbeeldingen kunnen dat verraden: bij Instellingen laat je ze pas laden als je erom vraagt. Antwoorden, een nieuwe mail sturen, archiveren en verwijderen kan ook. Verwijderde mail gaat naar je prullenbak en is met één tik terug. Belangrijke mails staan bovenaan, reclame en nieuwsbrieven apart onderaan. Bij Gmail volgt de app wat Gmail daar zelf van vindt, en per afzender kies je het zelf. Een spammail stuur je met één tik naar je spammap. Een volle inbox zet je in één keer op gelezen, bijvoorbeeld alles ouder dan een maand. Op een telefoon veeg je een mail naar links om te archiveren en naar rechts voor gelezen of ongelezen. Bijlagen open je met één tik, en je stuurt er zelf mee tot 12 MB per mail. Doorsturen kan ook, met de bijlagen erbij. Vergeet je een bijlage waar je over schrijft, dan zegt de app dat. Je laatste lijst en je nieuwste berichten staan klaar in het geheugen van de app of de server, dus ze openen meteen; dat geheugen is leeg na een herstart. Bijlagen worden pas opgehaald als je ze opent. Outlook.com en Hotmail werken niet, omdat Microsoft inloggen met een wachtwoord heeft uitgezet.

Alles wordt elke 10 minuten ververst. Bij Instellingen, Uiterlijk maak je daar 5, 30 of 60 minuten van.

## Je gegevens

- **Mac-app**: in `~/Library/Application Support/Mijn Dashboard/dashboard.json`. Je mailwachtwoord is versleuteld met een sleutel uit de sleutelhanger van je Mac. Na een nieuwe versie kan je Mac één keer vragen of de app die sleutel mag gebruiken.
- **Server**: in `/var/lib/mijn-dashboard`. Je mailwachtwoord is versleuteld met een sleutel in dezelfde map, `geheim.key`. Wie volledige toegang heeft tot je server of tot een back-up van de container, kan het dus lezen.

- **Op je telefoon of in je browser** (serverversie): je laatste agenda, taken, instellingen, nieuws en weer blijven op het toestel staan, zodat het dashboard ook zonder verbinding opent. Je e-mail niet.

## Ontwikkelen

| Opdracht | Wat het doet |
| --- | --- |
| `npm start` | Bouwt en start de app |
| `npm test` | Test agenda, taken, dagplanning, meldingen, e-mail, focus, studieplan, snel toevoegen, nieuws, weer, widgets, opslag en toegang |
| `npm run test:app` | Start de echte app en loopt hem na (eerst `npm install --no-save playwright-core`) |
| `npm run server` | Start de serverversie op http://127.0.0.1:3000, alleen op je eigen computer |
| `npm run test:server` | Loopt de serverversie na in Chrome (eerst `npm install --no-save playwright-core`) |
| `npm run app` | Maakt de Mac-app in `~/Applications` |

- `src/core`: ophalen van agenda, nieuws en mail, en opslag
- `src/desktop`: de Mac-app (Electron)
- `src/server`: de serverversie, met `server/` voor de installatie
- `src/renderer`: het venster (React)
- `src/shared/lang`: de vertalingen
- `src/shared`: gedeelde regels voor datums, taken, focus, studieplan, voorkeuren en snel toevoegen

Wat er per versie veranderde, staat in [WIJZIGINGEN.md](WIJZIGINGEN.md).

## Licentie

MIT, zie [LICENSE](LICENSE).
