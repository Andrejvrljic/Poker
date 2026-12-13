# Texas Hold'em Poker

No-Limit Texas Hold'em im Browser für 2 bis 6 Spieler – auf **einem Gerät** abwechselnd oder **online** auf verschiedenen Geräten.

**Live:** https://poker.dinnerboneagg.workers.dev

## Funktionen

- Komplette Regeln: Small/Big Blind, Ante (optional), Dealer-Button wandert, Heads-up-Sonderregel, Knöpfe Fold / Check / Call / Raise, Setzen, Erhöhen (ab der kleinsten Münze), All-In, unvollständige All-In-Erhöhungen öffnen die Runde nicht neu, Haupt- und Nebenpots, geteilte Pots, Showdown, Burn-Karten, automatisches Aufdecken, wenn alle All-In sind.
- **Münzen antippen**: Jede angetippte Münze wird auf den Tisch gelegt (der Gegner sieht das live). Antippen der gelegten Münze nimmt sie zurück. Fehlt eine kleine Münze, wird automatisch gewechselt.
- **Zurücknehmen**: Die letzte Aktion kann zurückgenommen werden, solange der nächste Spieler noch nichts gemacht hat.
- **Handanzeige**: Deine beste Hand steht groß da (z. B. „Straße“), die Karten dazu sind rot umrandet.
- **Gastgeber legt fest**, wer wie viele Münzen welcher Sorte bekommt, Münzwerte und -farben, Blinds, Ante, Blind-Erhöhung. Im Spiel: Blinds ändern, Chips nachkaufen.
- Online sind die eigenen Karten verschlüsselt (ECDH + AES-GCM): Jeder sieht nur seine eigenen.
- Der Stand jedes Online-Tisches wird auf Cloudflare gespeichert: Fällt der Gastgeber kurz aus, sehen alle weiter den Tisch, und er macht danach weiter.

## Aufbau

| Teil | Wo | Aufgabe |
|---|---|---|
| `public/` | Browser | Seite, Spielregeln (`js/engine.js`), Oberfläche (`js/app.js`) |
| `worker/index.js` | Cloudflare Worker | liefert die Seite aus, leitet `/ws` an das Durable Object |
| `PokerHub` (in `worker/index.js`) | Cloudflare Durable Object | Multiplayer-Räume per WebSocket, SQLite-Datenbank mit dem letzten Stand jedes Tisches (3 Tage) |
| `.github/workflows/deploy.yml` | GitHub Actions | testet die Regeln und veröffentlicht bei jedem Push |
| `server.js` | eigener Rechner | Alternative ohne Cloudflare (`npm start`) |

## Veröffentlichen über GitHub

Einmalig im GitHub-Repo unter **Settings → Secrets and variables → Actions → New repository secret** anlegen:

- `CLOUDFLARE_API_TOKEN` – dein Cloudflare-API-Token (Berechtigung „Edit Cloudflare Workers“)
- `CLOUDFLARE_ACCOUNT_ID` – deine Cloudflare-Account-ID

Danach veröffentlicht jeder Push auf `main` (oder den aktuellen Arbeits-Branch) automatisch. Von Hand: Reiter **Actions → Auf Cloudflare veröffentlichen → Run workflow**.

## Lokal

```bash
npm install
npm test             # Spielregeln testen
npm run dev          # wie auf Cloudflare, lokal (wrangler)
npm start            # einfacher Node-Server auf http://localhost:3000
npm run deploy       # direkt zu Cloudflare (braucht CLOUDFLARE_API_TOKEN)
```

`public/index.html` lässt sich zum Spielen auf einem Gerät auch direkt im Browser öffnen.
