# Activity: Rückmeldungen aus dem ersten Test

**Was:**
- Zeit pro Durchgang: 30 Sekunden zum Antippen und eine eigene Zahl (10 bis 600), jetzt direkt im Setup.
- Stufen heißen nur noch Leicht, Mittel, Schwer.
- Schiedsrichter-Menü: „Letzten Durchgang wiederholen“ ganz oben, seltene Werkzeuge sind zugeklappt.
- Ein Tipp auf ein Team zeigt, wer in welchem Team ist.
- Teams von Hand: Team wählen, Namen antippen, „Alle übrigen in Team …“, „Teams leeren“. Gilt auch für Tabu, Jeopardy
  und Stadt Land Fluss.
- Das Startfeld hat pro Partie eine ausgeloste Art für alle Teams.
- Zurückschieben wirkt als Kette, und die Auflösung nennt der Reihe nach, wer wen warum schiebt.
- Die Kurzanleitung kommt nicht mehr mitten im Spiel.
- Regelverstöße klären nur die zwei betroffenen Teams: Verstoß, kein Verstoß oder wiederholen. Uneinig heißt
  wiederholen. Vorher entschied der Darsteller allein, und ein Einspruch endete bei zwei Teams oft unentschieden.
- Zeit um: Wer die Karte sieht, hat noch 5 Sekunden für „Ja, erraten“ oder „Nein“.
- „Tauschen“ heißt jetzt „Wort überspringen“.
- Startseite: Beitreten steht über „Neue Lobby erstellen“.

**Warum:** Rückmeldungen von Kaan nach dem ersten Test am Handy.

**Folgen:** Neue Felder `gameState.startType`, `turn.repeat` und `turn.report.votes`, kein neues Schema. `applyMoves` schiebt jetzt in Kette. Der Einspruch ist weggefallen.
