# Activity: Schwierigkeitsstufen neu bewertet

**Was:**
- Alle rund 1300 Begriffe sind einzeln neu eingestuft: 349 haben eine andere Stufe, 151 davon kommen aus Stufe 5 heraus.
- 27 Begriffe sind raus (doppelt, mehrdeutig oder zu unbekannt, etwa „Narwal“ und „Gürteltier“), 27 neue sind dabei („Ausrede“, „Gerücht“, „Tapetenwechsel“).
- Die Stufen folgen jetzt einer festen Ratezeit: 3 unter 15 s, 4 bis 35 s, 5 darüber. Das Statistik-Skript benutzt dieselben Grenzen.

**Warum:** Bisher wurden immer die schwersten 30 % zu Stufe 5, egal wie schwer sie wirklich waren. So landete Leichtes wie „Ohrwurm“ zeichnen (Ohr plus Wurm) bei den schweren Begriffen.

**Folgen:**
- Eine Partie, die beim Update gerade läuft, zieht aus den geänderten Stapeln und sollte neu gestartet werden.
- Die Stufen sind eine Einschätzung, keine Messung. Aus echten Partien gibt es bisher zu wenige Daten (38 Ereignisse). Zum Nachprüfen: `docs/activity-pruefbogen.md`.

**Geprüft:** `pnpm check:cards`, `pnpm verify`.
