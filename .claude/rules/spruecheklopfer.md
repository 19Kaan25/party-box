---
paths:
  - "src/games/Spruecheklopfer*"
  - "src/constants/bluffStatements.json"
---

## Sprücheklopfer

Lückensatz ausfüllen, anonym über den besten Spruch abstimmen (Quiplash-Prinzip).
Einzige Engine ohne Einzelgerät-Modus und ohne Timer.

Ablauf pro Runde: `WRITING` → `VOTING` → `REVEAL`, danach nächste Runde oder
`RESULTS`. **10 Punkte pro erhaltener Stimme**, am Ende global 5/3/1 für die
Plätze 1–3 (Gleichstand teilt sich den Platz — `rankOf()`).

- **Daten:** [bluffStatements.json](../../src/constants/bluffStatements.json), 7 Kategorien
  à 50 Sätze. Jeder Satz enthält genau **ein `___`** als Lücke; der Schlüssel im
  JSON heißt `statements` (nicht `prompts`). Neue Kategorien brauchen keinen
  Code — `Object.keys()` baut die Auswahl im Setup selbst auf.
- **Alle Sätze der Partie werden EINMAL beim Start gezogen** und liegen in
  `gameState.statements`. Sonst müsste jede Runde erst der Host würfeln und
  alle anderen auf seinen Roundtrip warten.
- **Mindestens 3 Spieler** (`MIN_PLAYERS`): bei zweien hätte jeder genau eine
  fremde Antwort zur Auswahl und müsste sie zwangsläufig wählen.
- **Der Host zieht automatisch weiter**, sobald alle geschrieben haben — mit
  einem `useRef`-Riegel pro Phase+Runde, weil Phasenwechsel bewusst nicht
  optimistisch angezeigt werden (`gameState.phase` steht also noch kurz auf
  dem alten Wert, während der Effect erneut läuft).
- Antworten stehen wie überall im Klartext in `gameState` — vor der Abstimmung
  technisch einsehbar, dieselbe bewusste Abwägung wie beim Imposter-Wort.
