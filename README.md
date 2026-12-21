# Mijn Dashboard

Je agenda, nieuws en e-mail in één venster op je computer.

## Installeren op een Mac

1. Installeer [Node.js](https://nodejs.org/en/download) (de LTS-versie), als je dat nog niet hebt.
2. Open Terminal in de map van dit project en voer uit:

   ```bash
   npm install && npm run app
   ```

Daarna staat **Mijn Dashboard** in de map Programma's van je gebruiker (`~/Applications`).
Open hem met Cmd + spatie en typ "Mijn Dashboard". Terminal heb je dan niet meer nodig.

Op Windows of Linux, of om iets uit te proberen: `npm install` en daarna `npm start`.

## Wat kan het

- **Agenda**: voeg zelf afspraken toe, of koppel je Google Agenda via het geheime iCal-adres. Een gekoppelde agenda is alleen-lezen.
- **Nieuws**: koppen van VRT NWS, HLN en De Morgen. Bij Instellingen voeg je andere sites toe of haal je ze weg.
- **E-mail**: lees je inbox van Gmail, iCloud of een andere dienst met IMAP. Het dashboard leest alleen mee: het verstuurt en verwijdert niets, en markeert niets als gelezen. Outlook.com en Hotmail werken niet, omdat Microsoft inloggen met een wachtwoord heeft uitgezet.

Alles wordt elke 10 minuten ververst.

## Je gegevens

Alles staat alleen op je eigen computer, op een Mac in `~/Library/Application Support/Mijn Dashboard/dashboard.json`.
Je mailwachtwoord staat daar versleuteld in, met een sleutel uit de sleutelhanger van je Mac. Na een nieuwe versie kan
je Mac één keer vragen of de app die sleutel mag gebruiken.

## Ontwikkelen

| Opdracht | Wat het doet |
| --- | --- |
| `npm start` | Bouwt en start de app |
| `npm test` | Test agenda, nieuws en opslag |
| `npm run test:app` | Start de echte app en loopt hem na (eerst `npm install --no-save playwright-core`) |
| `npm run app` | Maakt de Mac-app in `~/Applications` |

- `src/main`: achtergrond, zoals ophalen van agenda, nieuws en mail, en opslag
- `src/renderer`: het venster (React)
- `src/shared`: datumfuncties voor beide

## Licentie

MIT, zie [LICENSE](LICENSE).
