---
paths:
  - "src/games/Tabu*"
  - "src/games/tabu*"
  - "src/constants/tabuCards.json"
---

## Tabu

Klassisches Tabu: pro Zug so viele Karten wie möglich, Gegner buzzern. Teams oder
„Jeder gegen jeden" (bei 3 Spielern fest). Baut auf Activity auf (Setup-Bausteine,
`TEAM_INFO`, `shuffled`/`leastUsed`/`rankOf`, Gedächtnis-Helfer mit eigenem Schlüssel
`tabu-seen-v1`); reine Logik in [tabuLogic.js](../../src/games/tabuLogic.js), geprüft von
[tabuLogic.test.js](../../src/games/tabuLogic.test.js) (`pnpm test`).

- **Schreibrechte im Zug:** Kartenergebnisse `turn.results.{nr}` schreibt **nur der
  Erklärer**; die aktuelle Karte ist die erste `nr` ohne Ergebnis. Aufpasser schreiben
  **nur** `turn.buzz.{nr}` mit der Nummer der Karte, die sie gesehen haben — der
  Erklärer-Client schließt ausschließlich die *aktuelle* Karte als `TABU` ab. Ein später
  Buzzer trifft so nie die nächste Karte; Gleichzeitiges korrigiert die Auswertung.
- **Verbucht wird nur vom Host, einmal** (`appliedN`), im selben Patch wie der nächste Zug.
  Zeitablauf dürfen Host und Erklärer auslösen; Bereit/Läuft/Auswertung/nächster Zug
  tragen `gameState.phase` (nicht optimistisch).
- **Spielende nur am Ende eines Umlaufs** (jede Seite gleich viele Züge). „Rundenzahl"
  zählt Umläufe = Runden × größte Teamgröße.
- **Karten:** `activityTabu.json` (8 Kategorien, von Activity mitbenutzt) + `tabuCards.json`
  (6 Tabu-eigene). `sport_spiele` gibt es in beiden — `CARDS` in [tabuUi.js](../../src/games/tabuUi.js)
  verkettet gleiche Schlüssel, statt sie zu überschreiben (Anzeige in Tabu: „Sport & Spiele“). Pool = `poolFor(cfg)`, feste Kategorie-Reihenfolge, damit alle Geräte
  dieselben Stapel-Indizes auflösen. Neue Karten mit `pnpm check:cards`
  prüfen; bei `tabuCards.json` sollen die naheliegendsten Tabu-Wörter vorn stehen
  (Einstellung „3 Tabu-Wörter" zeigt die ersten drei).
- **Jeder gegen jeden:** niemand außer dem Erklärer sieht die Karte (alle raten), buzzern
  dürfen alle; Klauen ist dort aus.
