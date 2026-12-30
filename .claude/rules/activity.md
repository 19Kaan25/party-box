---
paths:
  - "src/games/Activity*"
  - "src/constants/activity*.json"
  - "scripts/*activity*"
---

## Activity

Zeichnen / Pantomime / Erklären im Team, Figur zieht über ein Brett aus 3/4/6
Bereichen à 8 Feldern. Feldart = `typeAt(position)`, im festen Wechsel.
Regelwerte stehen als Konstanten oben in [activityLogic.js](../../src/games/activityLogic.js)
(offene Runde 6 / 4 / 2 aus einer **Sekundärquelle**, Drei-Spieler-Malus, `WATCHER_BONUS`) —
die reine Logik prüft [activityLogic.test.js](../../src/games/activityLogic.test.js) (`pnpm test`).

- **Zeichnen läuft per Broadcast, nicht über `gameState`**
  ([ActivityCanvas.jsx](../../src/games/ActivityCanvas.jsx), Kanal `activity:{code}`): jeder
  Patch löste bei allen einen Refetch aus. Striche alle 100 ms gebündelt, Koordinaten 0–1
  auf fester 5:4-Fläche. Wer neu lädt, fragt mit `need` nach, der Darsteller antwortet mit
  `full`. Lädt der Darsteller selbst neu, ist die Zeichnung weg (akzeptiert).
  Feste interne Auflösung 1000×800 auf jedem Gerät (CSS skaliert) — sonst liefe der
  Füll-Eimer je nach Gerät unterschiedlich aus. Füllungen sind Einträge `{f:1, p:[Punkt]}`
  in derselben Strichliste, Radierer = weißer Strich, Rückgängig zeichnet alles neu.
- **Begriff erst nach „Los" + Countdown sichtbar**, Tauschen auch erst dann (Zeit läuft
  weiter) — sonst ließe sich vorab das leichteste Wort heraussuchen. Tausch-Budget
  `cfg.skipScope`: `'GAME'` pro Team (`skipsLeft`), `'TURN'` pro Zug (`turn.skipsUsed`).
- **Ein Ergebnisfeld, ein Verrechner:** Erraten/Zeit/Regelverstoß/Aufgeben/Abbruch schreiben
  nur `turn.result` mit Versuchsnummer `n`; nur der Host verrechnet es, genau einmal
  (`appliedN`), und verwirft Ergebnisse mit falscher Nummer. Zeitablauf dürfen Host **und**
  Darsteller auslösen.
- **Gemeinsame Momente** (Los, Auflösung, nächster Versuch) schreiben zusätzlich
  `gameState.phase: 'PLAYING'` mit — nur damit `isSyncedMoment` sie nicht optimistisch zeigt.
- **Timer:** `startAt`/`endsAt` in Serverzeit (`serverNowMs()`), Pause speichert die
  Restzeit, nicht die Endzeit.
- **Karten:** `src/constants/activity{Tabu,Malen,Pantomime}.json`, oberste Ebene =
  Kategorie-Schlüssel (8 einzelne: `zuhause`, `essen`, `berufe`, `unterwegs`, `tiere`, `natur`,
  `sport_spiele`, `freizeit`), Einträge `{ word, difficulty: 3|4|5, forbidden?: [5 Wörter] }`.
  Im `gameState` liegen nur Stapel-Indizes, nie Karten. Neue Karten mit
  `pnpm check:cards` prüfen.
- **Schwierigkeit:** Maßstab ist der [Leitfaden](../../docs/activity-karten-leitfaden.md) (schwer
  darzustellen, nie schwer zu wissen). Eingestuft wird **fest nach erwarteter Ratezeit** (3 unter 15 s, 4 bis
  35 s, 5 darüber), nie nach Anteilen — Quote und Prozentverteilung hatten beide zum Auffüllen
  verleitet, und die 5er waren oft nach Sekunden erraten. Entscheidend ist der Fünf-Sekunden-Test im Leitfaden, viele Handgriffe
  machen nichts schwer. Pantomime-Begriffe müssen auf jeder Stufe spielbar sein, jede 5 hat einen Spielweg im
  [Prüfbogen](../../docs/activity-pruefbogen.md). Der Validator
  verlangt nur noch mindestens 10 pro Kategorie und Stufe. Gespeicherte Kategorien alter Lobbys
  filtert `knownCategories()` ([activityUi.js](../../src/games/activityUi.js)).
- **Wort-Statistik aus echten Partien:** Jeder gezeigte Begriff landet als Ereignis in
  `activity_word_events` (erraten / Zeit / nicht erraten / Regelverstoß / Tausch, plus Sichtzeit in ms),
  über `log_activity_word()` — nur Lobby-Mitglieder, ohne `user_id`, kein SELECT für Clients.
  Das Ergebnis schreibt der **Host** beim Verrechnen (einmal dank `appliedN`), einen Tausch der
  **Darsteller**; `turn.cardFromMs` merkt, ab wann der aktuelle Begriff sichtbar war. Auswerten
  und umstufen: `node scripts/activity-word-stats.mjs [--apply] [--min=5]` (dieselben
  festen Grenzen, gerechnet auf 60 s; meldet zusätzlich oft getauschte Begriffe).
- **Keine Wiederholung über Partien hinweg:** Jeder Stapel wird pro Partie frisch gemischt;
  damit nicht dieselben Begriffe wiederkommen, merkt sich jedes Gerät gesehene Begriffe
  (localStorage `activity-seen-v1`, letzte 600), und der ziehende Darsteller überspringt sie,
  solange Ungesehene übrig sind (`drawFromDeck(…, avoid)`).
- **Was passiert gerade?** Jeder Satz im Kopfband kommt aus `guideFor()` in
  [activityGuide.ts](../../src/games/activityGuide.ts), getestet für jede Rolle in jedem Schritt. Neue Rolle,
  Stufe oder Pause: erst dort Text und Test ergänzen. Die Hilfe zeigt denselben Satz.
- **Farben:** Zeichnen türkis, Pantomime pink, Erklären violett färben den ganzen Bildschirm (`TYPE_INFO`). Orange
  heißt „hier tippen“, Teamfarben bleiben den Teams. Während der Runde ist das Brett eingeklappt.
- **Platz beim Zeichnen:** Hauptknopf über der Leinwand und nichts Schwebendes darunter, sonst verdeckt es die
  Werkzeuge. Teamstand und Ablauf sind für den Zeichner ausgeblendet, damit Fläche (volle Breite) und Werkzeugleiste
  ohne Scrollen passen. Änderungen am Kopfbereich auf 375 × 667 ansehen, auch in einer offenen Runde.
- **Startfeld:** Jede Partie lost **eine** Art für Feld 0 aus (`gameState.startType`), sie gilt für alle Teams und
  steht auf dem Brett.
- **Zurückschieben mit Kette:** Wer auf ein besetztes Feld zieht, schiebt die Figur dort eins zurück, und die schiebt
  weiter, bis ein Feld frei ist oder der Start kommt (`traceMoves`). Die Auflösung erklärt jeden Schritt aus denselben
  `pushes` (`moveNotes`), nie eine zweite Rechnung daneben bauen.
- **Durchgang wiederholen** (`repeatTurn`, Knopf oben im Schiedsrichter-Menü, in jedem Schiedsrichter-Modus): gleiche
  Person, Art nach dem Feld der Figur, neuer Begriff, Figuren auf den Stand davor. Der gewertete Eintrag verschwindet aus `history`, sonst
  ließe er sich danach noch ändern. Ein schon ausgeloster Zug kommt danach dran. Verbrauchte Tausche bleiben weg.
- **Meldung klären** (`settleReport`): Nur das darstellende und das meldende Team antworten (`turn.report.votes`), nie
  ein unbeteiligtes, das hätte einen Vorteil davon. Gleiche Antwort gilt, verschiedene heißt wiederholen. Der Host-Client
  wertet aus. Nur bei `referee: 'OFF'` entscheidet der Darsteller allein. Die Abstimmung (`proposal`) gibt es nur noch
  für Korrekturen des Hosts.
- **Die 0:** Jeder Countdown zeigt am Ende noch eine Sekunde (`ZERO_MS`) die 0. Bei der Hauptzeit geht in dieser Sekunde
  „Erraten“ noch ganz normal.
- **Zeit um:** Nach `endsAt` + `ZERO_MS` gibt es `GRACE_MS` (5 s und die 0) für „Ja, erraten“ oder „Nein“, nur für Darsteller und Aufpasser, die
  erste Antwort zählt. Rein aus der Uhr abgeleitet, kein eigenes Feld im `gameState`.
- **Schiedsrichter-Menü:** Felder und Überspringen werden erst lokal eingestellt und dann mit einem Tipp als **eine**
  Korrektur `adjust` gespeichert (Änderungen, keine Zielfelder, damit ein Zug dazwischen erhalten bleibt). Sonst käme pro
  Feld eine Abstimmung. „Ergebnis … ändern“ gibt es nur, solange kein Durchgang läuft.
- **Figur versetzt, Aufgabe neu:** Ändert eine Korrektur das Feld des Teams, das dran ist, aber noch nicht läuft, wird
  die Art neu bestimmt und neu gewählt (`retypePatch`, `turn.moved`). Jede neue Korrektur, die Felder ändert, muss da durch.
- **Offene Runden** sind aus (`cfg.openChance` = 0) und kommen sonst mit dieser Prozentzahl. Weißer Balken und Punkte-Karte
  für alle, beim Zeichner aus Platzgründen nur eine Marke.
- **Über das Ziel hinaus** wird weitergezählt (`fieldLabel`: „Ziel +3“), mehr Felder gewinnen. Bei Gleichstand teilt man sich
  den Platz, mit `cfg.tiebreak: 'TIME'` gewinnt der schnellere Schnitt pro eigenem Durchgang (`gameState.times`, `rankTeams`).
- **Lange Begriffe:** immer über `FitWord` anzeigen, sonst brechen sie mitten im Wort.
- **Rückfrage** (`window.confirm`) vor allem, was Figuren versetzt oder etwas beendet. Nie bei „Erraten“ und bei der Frage
  nach Zeitende, dort zählt jede Sekunde. Auch nicht beim Speichern der Felder, das ist schon der zweite Schritt.
- **Kurzanleitung** öffnet sich nur im Setup von selbst, nie während der Partie.
- **`TeamSection`** ([ActivitySetup.jsx](../../src/games/ActivitySetup.jsx)) teilen sich Activity, Tabu, Jeopardy und
  Stadt Land Fluss: Team wählen, dann Namen antippen (`assignTo`).
