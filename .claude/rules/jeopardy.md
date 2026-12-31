---
paths:
  - "src/games/Jeopardy*"
  - "src/games/jeopardy*"
  - "src/constants/jeopardy/**"
  - "scripts/validate-jeopardy.mjs"
---

## Jeopardy

Brett mit 5 Kategorien × 100–500 Punkten (Issue #14). Reine Logik in
[jeopardyLogic.ts](../../src/games/jeopardyLogic.ts), geprüft von `jeopardyLogic.test.ts` (`pnpm test`).
Engine, Setup und Moderator-Bausteine sind die ersten Spiele-Dateien in TypeScript (`.tsx`).

- **Zwei Modi.** `TURNS` („Der Reihe nach“): Teams wählen reihum A → B → C, egal wer richtig lag.
  Richtig gibt +Wert, falsch −Wert/2. Danach haben die anderen Teams **5 s** (`STEAL_WINDOW_MS`, ab der
  Falschantwort, startet nicht neu; Ausnahme Reinrufen, s. u.) zum Buzzern; die Reihenfolge zählt. Der Erste antwortet (±Wert/2), bei
  falsch der Nächste aus der Liste, solange sein Team noch nicht dran war und nicht gespickt hat. Nach Ablauf
  der 5 s kommt niemand mehr dazu; ist die Liste leer, wird aufgelöst (`teamsLeftAfter`, `windowEnd`).
  `BUZZER`: Buzzer nach 3 s Lesezeit frei, richtig +Wert, falsch −Wert (abschaltbar), dann das
  nächste Team in der Buzz-Reihenfolge; wer richtig lag, wählt. **Daily Double** in beiden Modi: nur das
  wählende Team, Einsatz 5 bis max(eigene Punkte, 500), kein Abstauben. Keine Pflicht zur Frageform.
- **Antwortzeit** (`cfg.seconds`, frei eintippbar 5–300, Standard 30) gilt für das Team am Zug und im
  Buzzer-Modus für das Buzzer-Fenster (nach jeder Falschantwort neu). Ohne Buzz wird danach aufgelöst (`timeoutAction`). **Das Team am Zug wertet nie die Uhr:** Bei 0
  steht „Zeit ist um“, und der Wertende tippt in Ruhe „Richtig“ oder „Falsch“ (sonst geht eine Antwort in der letzten Sekunde verloren). **Beim Abstauben** (`TURNS`, mit und ohne Fernseher) hat, wer gebuzzert oder gerufen hat, **8 s**
  zum Antworten (`STEAL_ANSWER_MS`), sonst falsch und der Nächste aus der Liste. Die Uhr (`gameState.answerBy`) startet nur
  der Wertende; er darf nach Ablauf noch 5 s werten (`STEAL_JUDGE_MS`). Im Modus `BUZZER` steht, wer gebuzzert hat, nicht unter Zeitdruck.
- **Genau eine Person wertet** (`judgeFor`): der Moderator, sonst der Host, sonst (sein Team antwortet)
  jemand aus dem nächsten Team. Ohne Moderator sieht der Wertende die Lösung erst nach „Lösung ansehen“,
  dann darf sein Team bei dieser Frage nicht mehr buzzern (`clue.peek`).
- **Anzeige:** oben „Du bist Team …“ in Teamfarbe, darunter der Spielstand (handelndes Team umrandet,
  eigenes mit „(ihr)“, antippen zeigt die Mitglieder), ein Banner in der Farbe des handelnden Teams („… wählt“, „… antwortet“,
  „… hat gebuzzert“) und die Buzz-Reihenfolge mit Status. Teams immer mit Form (`TeamToken`) plus Farbe.
- **Moderator** (Setup, beliebiger Spieler): spielt nicht mit, sieht immer die Lösung, wertet, darf
  für das Team am Zug wählen, Punkte von Hand setzen (absolute Werte) und Fragen ohne Punkte auflösen.
- **Auf Fernseher spielen** (`setup.tv`, im Spiel `cfg.tv`): ab 2 Handys. Immer `TURNS`, kein Daily Double
  (`effectiveSetup` erzwingt beides, die Rohwerte bleiben). Das **Fernseher-Handy** (`cfg.tv.deviceId`) rendert nur
  [JeopardyTv.tsx](../../src/games/JeopardyTv.tsx), quer und ohne Spielknöpfe; die Lösung reicht die Engine erst bei
  `REVEAL` hinein. Das **Moderator-Handy** ist `cfg.moderatorId`: hier ein *Gerät*, sein Besitzer spielt bei
  `handOver` („Handy wird weitergegeben“) mit. Wer es gerade hält, weiß die App absichtlich nicht. `myTeam` ist auf
  beiden Geräten `null`. Nur der Moderator wählt Felder.
  - **Abstauben** (`cfg.tv.steal`): `SHOUT` Reinrufen (10 s, `SHOUT_WINDOW_MS`, **nach jeder falschen
    Antwort neu**, weil am Tisch alle still sind, solange jemand antwortet; der Moderator trägt die *Seite* in
    `buzz.{n}` ein, deshalb kennt `teamOf` auch Seiten-Schlüssel), `BUZZ` Buzzer am Handy (5 s, jede Seite braucht ein
    Handy außer den beiden Geräten, `buzzerGaps`), `NONE` sofort Lösung. Fällt ein Buzzer-Handy im Spiel aus, trägt
    der Moderator diese Seite ein. Beim Reinrufen kann er einen Eintrag zurücknehmen (✕), das Fenster startet dann neu.
    Zu zweit mit wanderndem Handy gibt es kein Abstauben: Der einzige Gegner kennt die Lösung.
  - **Gäste ohne Handy** stehen in `setup.roster` (`RosterPanel`, max. 20; `rosterOf` lässt Gegangene weg und hängt später Dazugekommene an, `setup.out` = vom Host herausgenommen) mit `guest-…` als id in `members`. Namen aller
    Mitspieler liegen in `cfg.tv.names`, sonst hieße ein Gast „Weg“. Einzelspieler sind in Listenreihenfolge dran.
  - **Gerät fällt aus:** Der Host vergibt es über `DevicePanel` neu (öffnet sich von selbst, wenn es in der Lobby fehlt).
- **Schreibrechte:** Buzzern schreibt nur `buzz.{n}` per arrayUnion (n = Fragennummer, ein später Buzz
  trifft nie die nächste Frage). Stufenwechsel tragen `gameState.phase` (nicht optimistisch). Zeitablauf,
  „Weiter“, Auflösen, Beenden: Moderator **und** Host; Zeitablauf (nur beim Buzzern) erst nach `TIMEOUT_GRACE_MS`, damit
  ein knapper „Richtig“-Tipp vorher ankommt.
- **Keine Sicherheitsgrenze (bewusst, wie bei allen Spielen bis Phase 1–5):** Alle Antworten liegen im
  JS-Bundle, die gezogenen Fragen-ids im `gameState`. Wer die Entwicklertools öffnet, findet die Lösung,
  und jedes Lobby-Mitglied kann per `legacy_apply_patch` beliebige Punkte schreiben. Abhilfe erst
  serverseitig: Fragen in eine Tabelle, Lösung nur per RPC an Moderator/Wertenden.

### Fragenkatalog

Eine Datei pro Kategorie in `src/constants/jeopardy/` (Dateiname = Kategorie-id), geladen von
[jeopardyCatalog.ts](../../src/games/jeopardyCatalog.ts), geprüft von `pnpm check:cards`:

```json
{ "category": "Flaggen", "hint": "Welches Land hat diese Flagge?", "questions": [
  { "id": "fla-100-1", "points": 100, "question": "🇩🇪", "answer": "Deutschland", "accept": ["BRD"] },
  … mehrere Fragen je Punktwert (aktuell 4)
] }
```

- **Pool je Punktwert:** `buildBoard` zieht beim Start pro Kategorie und Punktwert eine Frage; im
  `gameState` stehen nur die Fragen-ids (`board.ids[ci][pi]`), deshalb müssen ids **eindeutig** bleiben
  und dürfen sich nicht ändern, solange Partien laufen.
- **Keine Wiederholung über Partien hinweg:** Jedes Gerät merkt sich gezeigte Fragen (localStorage `jeopardy-seen-v1`, wie bei
  Activity). Der Host zieht beim Start Ungesehenes, erst wenn ein Feld keine neue Frage mehr hat (nach 4 Partien mit derselben
  Kategorie) die älteste. Wechselt der Host das Gerät, zählt nur, was dessen Handy gesehen hat.
- `hint` (optional) steht bei jeder Frage der Kategorie unter dem Text, `accept` (optional) sieht nur der
  Wertende. Kurze Fragen (≤ 12 Zeichen, z. B. Flaggen-Emojis) werden groß gezeigt.
- „Frage zur Antwort“: `question` ist die vorgegebene Antwort, `answer` eine Beispielfrage.
- Flaggen sind Emojis: auf Handys gut, **Windows zeigt statt der Flagge nur zwei Buchstaben**.
- **Schwierigkeit je Punktwert:** 100 = kennt fast jeder · 200 = Allgemeinbildung · 300 = man muss
  überlegen · 400 = für Kenner · 500 = Detailwissen.
- Nur eindeutige Antworten, keine zeitabhängigen Fakten („aktueller …“, „derzeit …“), deutsch.
