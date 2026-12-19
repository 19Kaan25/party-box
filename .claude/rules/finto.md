---
paths:
  - "src/games/Finto*"
  - "src/games/fintoLogic*"
  - "src/constants/fintoQuestions.json"
  - "e2e/finto.spec.ts"
---

## Finto

Bluff-Quiz (Fibbage-Prinzip, Issue #12), ersetzt Sprücheklopfer. Reine Logik in
[fintoLogic.ts](../../src/games/fintoLogic.ts), geprüft von `fintoLogic.test.ts` (auch die Fragen-JSON)
und `FintoEngine.test.tsx`.

Ablauf pro Runde: `WRITING` → `VOTING` → `REVEAL`, danach die nächste Runde oder `RESULTS`.

- **Punkte:** +2 für jeden Autor einer Lüge pro Mitspieler, der darauf tippt (nie für die eigene
  Stimme), +1 für die richtige Antwort (`scoreRound`). Am Ende global 5/3/1 (`rankOf`/`globalPointsFor`).
- **Setup:** Runden 5/8/10, Schreibzeit 30/60/90 s oder eigene Eingabe (`clampSeconds`: 5–300, leer = 60).
  Abstimmen immer `VOTE_SECONDS` (30 s). Mindestens 3 Spieler.
- **Lügen:** max. 60 Zeichen. Trifft eine Lüge nach `normalize()` (aus `slfLogic.ts`: ohne Artikel,
  Umlaute, Akzente, Satzzeichen, Leerzeichen) `answer` oder `acceptedAnswers`, wird sie im Client
  abgelehnt („zu nah an der echten Antwort“). `buildOptions` filtert solche Lügen zur Sicherheit noch einmal.
  Gleiche Lügen werden eine Option mit mehreren `authors`. „Passen“ schreibt `''`: keine Lüge, aber abstimmen.
- **Gleiche Reihenfolge für alle:** Der Host baut und mischt `options` einmal beim Wechsel zu `VOTING`;
  Stimmen sind Indizes darin. Die eigene Lüge ist gesperrt.
- **Weiterschalten:** Der Host schaltet automatisch weiter, wenn alle fertig sind oder `endsAt`
  (`serverNowMs`) plus `TIMEOUT_GRACE_MS` vorbei ist. Ein `useRef`-Riegel pro Phase+Runde, weil
  Phasenwechsel nicht optimistisch ankommen. Dazu „Überspringen“ für den Host. Beim Warten zeigt
  `Waiting`, wer noch fehlt.
- **Fragen:** Alle Fragen der Partie werden einmal beim Start gezogen (`questionIds`, ohne Wiederholung).
  ids in [fintoQuestions.json](../../src/constants/fintoQuestions.json) müssen eindeutig bleiben.
  `acceptedAnswers` dient nur dem Abgleich, angezeigt wird `answer`, nach der Auflösung `explanation`.
- **Keine Sicherheitsgrenze (bewusst, bis Phase 1–5):** Die Lösungen stehen im JS-Bundle, die Lügen im
  Klartext im `gameState`. Schutz erst serverseitig: Fragen in eine Tabelle, Lösung erst in REVEAL.
- **Nicht gebaut** (stand in der Vorlage): eigener Großbildschirm im Querformat, eigener Raumcode und
  Reconnect (beides gibt es schon in der Lobby).
