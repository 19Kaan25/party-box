# Einstellungen von Activity, Stadt Land Fluss, Finto und Jeopardy im neuen Rahmen

**Was:** Vier weitere Spiele nutzen `SetupShell` wie Tabu. Neu darin: `SecondsChoice` (gängige Zeiten oder eigene Zahl) und `everyone` (Bereich, den auch Mitspieler bedienen dürfen). Die alten Bausteine `Chips`, `Section` und `MultiChips` sind weg.

Dabei behoben:
- **Stadt Land Fluss, Finto:** Angezeigte und gespielte Zeit sind immer gleich.
- **Stadt Land Fluss:** Start nur ab 2 Spielern und mit mindestens einem Buchstaben, 1 bis 26 Runden, „stadt“ und „Stadt“ sind dieselbe Kategorie. In der Liste sieht man, was schon gewählt ist, Antippen wirkt sofort.
- **Jeopardy am Fernseher:** Wer nach der ersten Änderung an der Mitspielerliste dazukommt, spielt mit (`rosterOf`, `setup.out`), wer die Lobby verlässt, nicht mehr. Zu zweit mit wanderndem Handy steht kein Abstauben mehr zur Wahl, weil es dort nie eine Wirkung hatte.

**Folgen:** `setup.rounds` und `setup.timer` sind bei Stadt Land Fluss jetzt Zahlen, alte Lobbys mit Text werden gelesen (`slfSetup`).
