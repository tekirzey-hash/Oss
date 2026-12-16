# ChessNova

[ChessNova öffnen](https://chessnova-six.vercel.app/) · [Partieanalyse starten](https://chessnova-six.vercel.app/#analysis)

React, TypeScript, Vite, chess.js und Stockfish 18 Lite. Die Engine läuft in einem Web Worker direkt im Browser. Die Partieanalyse berechnet eigene Bewertungen aus Stockfish-Varianten und erkennt Buchzüge anhand des Eröffnungstrainings.

## Lokale Entwicklung

Node.js 24 installieren und im Projektordner folgende Befehle ausführen.

```sh
npm ci
npm run build
npm run check
npm run dev
```

Der Build kopiert Stockfish einschließlich der Lizenz aus dem installierten npm-Paket in den öffentlichen Engine-Ordner. Die lokale Vorschau mit Vite unterstützt Spiele am selben Gerät, Bots, Rätsel, Eröffnungen und Analysen. Online-Konten und Mehrspielerpartien benötigen die Vercel-Funktion im Ordner `api` mit einem privaten Vercel Blob Store. Das Zugriffstoken ausschließlich serverseitig über die Integration bereitstellen.

## Bereitstellung

Auf Vercel verwendet das Projekt `vercel.json`. Für GitHub Pages im Repository Oss erstellt `npm run build:pages` eine statische Version unter `dist` mit dem Basispfad `/Oss/`. Diese Version ruft die Online-Funktionen auf der Vercel-Domain auf. Für eine andere Domain müssen Client und erlaubter Ursprung in der API gemeinsam angepasst werden.

## Quellen

- [Stockfish.js 18.0.8 mit Quellcode und Build-Anleitung](https://github.com/nmrugg/stockfish.js/tree/v18.0.8) unter GPLv3
- [Lichess-Aufgabendatenbank](https://database.lichess.org/#puzzles) unter CC0
- [chess.js](https://github.com/jhlywa/chess.js) unter BSD-2-Clause
