---
paths:
  - "src/games/StadtLandFluss*"
  - "src/games/slfLogic*"
  - "e2e/slf.spec.ts"
---

## Stadt Land Fluss

Alle schreiben gleichzeitig auf dem eigenen Handy, danach stimmt die Gruppe gemeinsam ab.
Die Wertung steckt komplett in [slfLogic.ts](../../src/games/slfLogic.ts) (getestet in
`slfLogic.test.ts`); die Engine rechnet sie bei jedem Render aus dem gemeinsamen Zustand neu.
Festgeschrieben wird sie erst, wenn der Host weiterschaltet.

- **Punkte:** 20, wenn man als Einziger eine gültige Antwort hat, 10 normal, 5 bei Gleichheit.
  „Doppelt“ heißt dasselbe Wort nach `normalize()`, also ohne Unterschied bei Groß/klein,
  ä/ae, ß/ss, Satzzeichen oder führendem Artikel, oder per Mehrheit mit „Doppelt“ markiert
  (Stimme `dup`, gleiche Stimmberechtigte und Schwelle wie „Ungültig“, gilt nur für diese eine Antwort).
  Bei Hand-Markierung muss jede der gleichen Antworten einzeln markiert werden.
- **Falscher Anfangsbuchstabe** gibt automatisch 0 Punkte. Geprüft wird mit und ohne Artikel,
  sodass „Das Boot“ bei D und bei B passt. Die Mehrheit kann mit „Zählt doch“ widersprechen.
- **Wer entscheidet** (Einstellung `referee`, Standard `VOTE`):
  - `VOTE`: Anwesende (`onlineIds`), die diese Runde abgegeben haben, außer dem Verfasser, im Teammodus
    also auch sein Team. Nötig ist mehr als die Hälfte **aller**
    Anwesenden, höchstens so viele, wie abstimmen dürfen. Der Verfasser zählt damit wie „bleibt“.
    Sonst hätten bei zwei gleich großen Teams die Gegner allein immer die Mehrheit.
  - `HOST`: Ein Tipp des Hosts (`lobby.hostId`) entscheidet, auch über seine eigene Antwort.
- **Stimmen:** eine pro Person und Antwort unter `votes.{autor}.{kategorieIndex}.{wähler}`. Jeder
  schreibt nur seinen eigenen Pfad, so überschreibt gleichzeitiges Tippen keine fremde Stimme.
  Kategorien stehen als **Index** im Pfad, weil ein frei getippter Name Punkte enthalten kann.
- **Teams** (ab 4 Spielern, mindestens 2 pro Team): Mit Ausgleich (`balance`, Standard an, im Setup
  abschaltbar) bekommt ein kleineres Team für jeden fehlenden Spieler seinen Durchschnitt dazu,
  rechnerisch `Summe × größtes/eigenes`, gerundet. Ohne Ausgleich zählt nur die Summe. Gezählt wird, wer in der Runde abgegeben hat.
  Der Faktor wird pro Runde in `teamScores` eingefroren. Wer später dazukommt, landet bei
  `nextRound` per `placeNewcomers` im kleinsten Team.
- **Abstimmung:** eine Kategorie nach der anderen, der Host blättert (`reviewIndex`), damit am Handy
  alle dasselbe sehen und laut diskutieren können. `reviewIndex === Anzahl Kategorien` ist die Rundenwertung.
- **Buchstaben:** `pickLetter` zieht nur, was weder ausgeschlossen noch in `usedLetters` steht;
  erst wenn alle durch sind, beginnt der Vorrat von vorn.
- **Fertig!** beendet die Runde für alle. Klickbar ist der Knopf erst, wenn jedes Feld ausgefüllt ist und
  mit dem Rundenbuchstaben beginnt (`canFinish`); eine Nachfrage gibt es nicht.
- **Neues Spiel** (Endergebnis, nur Host): globale Punkte wie bei „Zurück zur Lobby“, dann
  `createRestartGameState` → Einstellungen der gerade gespielten Partie (inkl. `setup`: Modus, Teams …).
