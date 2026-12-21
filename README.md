# Mijn Dashboard

Je agenda, nieuws en e-mail in één venster: als app op je Mac, of op je eigen server en dan op elk apparaat.

## Installeren op een Mac

1. Installeer [Node.js](https://nodejs.org/en/download) (de LTS-versie), als je dat nog niet hebt.
2. Open Terminal in de map van dit project en voer uit:

   ```bash
   npm install && npm run app
   ```

Daarna staat **Mijn Dashboard** in de map Programma's van je gebruiker (`~/Applications`).
Open hem met Cmd + spatie en typ "Mijn Dashboard". Terminal heb je dan niet meer nodig.

Op Windows of Linux, of om iets uit te proberen: `npm install` en daarna `npm start`.

## Op een Proxmox-server, bereikbaar via Tailscale

Nodig: Proxmox 8.2 of nieuwer en een (gratis) [Tailscale](https://tailscale.com)-account met Tailscale op je Mac en telefoon.

1. Open Proxmox in je browser, klik links op je server en kies **Shell**.
2. Voer uit:

   ```bash
   bash -c "$(curl -fsSL https://raw.githubusercontent.com/Tmenten/My-Dashboard/main/server/proxmox.sh)"
   ```

   Dit maakt een nieuwe container met Debian en zet het dashboard erin. Bestaande containers en VM's blijven ongemoeid.
   Heet je opslag niet `local-lvm`, zet dan `OPSLAG=naam` voor de opdracht.
3. Onderweg verschijnen er links van Tailscale. Open ze, log in en sta HTTPS toe.
4. Aan het eind staat het adres, zoals `https://dashboard.jouw-netwerk.ts.net`. Open dat op een apparaat met Tailscale aan.

Op je iPhone: open het adres in Safari, tik op Deel en kies **Zet op beginscherm**. Op je Mac: in Safari **Archief > Voeg toe aan Dock**.

Heb je al een Debian- of Ubuntu-server? Voer daar als root `server/installeer.sh` uit.

**Verhuizen van je Mac naar de server**: kies in de Mac-app bij Instellingen **Back-up opslaan** en op de server
**Back-up terugzetten**. Je e-mail koppel je daar opnieuw. Daarna staan de Mac-app en de server los van elkaar, dus
gebruik er één.

**Bijwerken**: `pct exec NUMMER -- bash /root/installeer.sh` in de Proxmox-shell, met het nummer van de container.

**Wie kan erbij**: alleen het Tailscale-account waarmee je de server hebt aangemeld. Het dashboard staat niet op het
open internet en is ook niet te openen vanaf je gewone thuisnetwerk zonder Tailscale.

## Wat kan het

- **Snel plannen**: typ "tandarts morgen 14u30" en het staat in je agenda. Zonder uur wordt het een taak. "Van 9 tot 10u", "vrijdag", "24 december" en "24/12" werken ook.
- **Agenda**: bekijk je dag als lijst of per uur, of zie de hele week. Tik op de maand voor een maandoverzicht. Afspraken kunnen herhalen en een kleur, locatie en notitie hebben. Je kunt ook je Google Agenda koppelen via het geheime iCal-adres. Een gekoppelde agenda is alleen-lezen.
- **Taken**: vink af, schuif door naar morgen of plan ze in op een uur. Wat je niet afkrijgt, staat de volgende dag vanzelf weer bij vandaag.
- **Aanpassen**: licht of donker, kleur, achtergrond, tekstgrootte, en welke onderdelen je ziet en in welke volgorde. De instellingen gelden op al je toestellen die dezelfde server gebruiken.
- **Nieuws**: koppen van VRT NWS, HLN en De Morgen. Bij Instellingen voeg je andere sites toe of haal je ze weg.
- **E-mail**: lees je inbox van Gmail, iCloud of een andere dienst met IMAP. Open je een bericht, dan staat het daarna op gelezen, ook in je andere mailapps. Dat kun je per bericht terugdraaien of bij Instellingen uitzetten. Het dashboard verstuurt en verwijdert niets. Outlook.com en Hotmail werken niet, omdat Microsoft inloggen met een wachtwoord heeft uitgezet.

Alles wordt elke 10 minuten ververst.

## Je gegevens

- **Mac-app**: in `~/Library/Application Support/Mijn Dashboard/dashboard.json`. Je mailwachtwoord is versleuteld met een sleutel uit de sleutelhanger van je Mac. Na een nieuwe versie kan je Mac één keer vragen of de app die sleutel mag gebruiken.
- **Server**: in `/var/lib/mijn-dashboard`. Je mailwachtwoord is versleuteld met een sleutel in dezelfde map, `geheim.key`. Wie volledige toegang heeft tot je server of tot een back-up van de container, kan het dus lezen.

## Ontwikkelen

| Opdracht | Wat het doet |
| --- | --- |
| `npm start` | Bouwt en start de app |
| `npm test` | Test agenda, nieuws en opslag |
| `npm run test:app` | Start de echte app en loopt hem na (eerst `npm install --no-save playwright-core`) |
| `npm run server` | Start de serverversie op http://127.0.0.1:3000, alleen op je eigen computer |
| `npm run test:server` | Loopt de serverversie na in Chrome |
| `npm run app` | Maakt de Mac-app in `~/Applications` |

- `src/core`: ophalen van agenda, nieuws en mail, en opslag
- `src/desktop`: de Mac-app (Electron)
- `src/server`: de serverversie, met `server/` voor de installatie
- `src/renderer`: het venster (React)
- `src/shared`: datumfuncties voor allemaal

## Licentie

MIT, zie [LICENSE](LICENSE).
