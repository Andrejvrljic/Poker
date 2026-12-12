# Texas Hold'em Poker

No-Limit Texas Hold'em im Browser für 2 bis 6 Spieler – auf **einem Gerät** abwechselnd oder **online** auf verschiedenen Geräten.

## Funktionen

- Komplette Regeln: Small/Big Blind, Ante (optional), Dealer-Button wandert, Heads-up-Sonderregel, Check, Mitgehen, Setzen, Erhöhen (Mindesterhöhung), All-In, unvollständige All-In-Erhöhungen öffnen die Runde nicht neu, Haupt- und Nebenpots, geteilte Pots (Odd Chip an den ersten Spieler links vom Button), Showdown, Burn-Karten, automatisches Aufdecken, wenn alle All-In sind.
- **Münzen antippen**: Jede angetippte Münze wird auf den Tisch gelegt (der Gegner sieht das live). Antippen der gelegten Münze nimmt sie wieder zurück. Fehlt eine kleine Münze, wird automatisch gewechselt.
- **Zurücknehmen**: Die letzte Aktion kann zurückgenommen werden, solange der nächste Spieler noch nichts gemacht hat.
- **Handanzeige**: Deine beste Hand steht groß da (z. B. „Straße“), die Karten, die sie bilden, sind rot umrandet. Beim Showdown werden die Gewinnerkarten markiert.
- **Gastgeber legt fest**, wer wie viele Münzen welcher Sorte bekommt (für alle gleich oder pro Spieler), Münzwerte und -farben, Blinds, Ante und automatische Blind-Erhöhung. Während des Spiels: Blinds ändern und Chips nachkaufen.
- Kartenschutz auf einem Gerät: Vor jedem Zug wird verdeckt, bis der nächste Spieler „Karten zeigen“ tippt.
- Online sind die eigenen Karten verschlüsselt (ECDH + AES-GCM): Jeder sieht nur seine eigenen.
- Verlauf, Hand-Rangfolge, Ton, Spielstand wird gespeichert (Weiterspielen nach Neuladen).

## Spielen

**Auf einem Gerät:** `index.html` im Browser öffnen (geht auch ohne Server, sogar offline).

**Online mit eigenem Server:**

```bash
npm install
npm start            # http://localhost:3000
```

Der Server liefert die Seite aus und verbindet die Spieler per WebSocket. Damit Freunde über das Internet mitspielen können, den Ordner bei einem Node-Hoster laufen lassen (z. B. Render, Railway oder Fly.io: Startbefehl `npm start`, der Port kommt aus `PORT`).

Dann: Einer tippt „Online-Tisch eröffnen“, die anderen „Online beitreten“ und wählen den Tisch (oder geben den 5-stelligen Code ein). Der Gastgeber stellt die Münzen ein und startet.

## Dateien

- `index.html` – Seite und Design
- `js/engine.js` – Spielregeln, Handbewertung, Münz-Logik (auch in Node testbar)
- `js/app.js` – Oberfläche, Ein-Geräte-Modus, Online-Modus
- `server.js` – kleiner Server für Online-Spiele
