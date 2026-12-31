# Werwolf: leichter zu leiten, sechs neue Rollen, Abstimmung am Handy

**Was:**
- **Ansagen vor Bildschirmen:** Tote, Jäger-Schuss und Sieg erscheinen auf den Handys erst, wenn der Erzähler sie angesagt hat. Stirbt der Jäger nachts, wachen erst alle auf. Auch der letzte Tipp vor dem Spielende lässt sich zurücknehmen. Die Rolle wird beim Tod immer mit angesagt.
- **Nichts verraten:** Die eigene Karte ist nur beim Gedrückthalten zu sehen, alle Karten haben dieselbe Farbe, und der Text der Hexe bleibt gleich, auch wenn ein Trank leer ist.
- **Erzähler:** Einführung zum Vorlesen (Ablauf, dann die Rollen im Spiel, überspringbar), Timer zur Orientierung, einzelne Karte zeigen, wenn jemand die Rolle vergessen hat.
- **Einstellungen:** Rollen folgen der Spielerzahl, bis der Host sie ändert. Das i hinter jeder Rolle erklärt sie, auch für Mitspieler. Sonderregeln gibt es in beiden Modi: „Hexe darf sich selbst heilen“ (an), „Hexe darf nur einen Trank pro Nacht nehmen“ und „Seherin sieht die genaue Rolle“ (beide aus). Amor verliebt nur noch in der ersten Nacht (die Regel dazu ist weg). Mindestens 5 Personen, und kein Start, wenn den Wölfen ein einziges Opfer zum Sieg reicht.
- **Seherin:** Daumen hoch heißt Werwolf, Daumen runter kein Werwolf (vorher umgekehrt). Das steht auf der Karte, in der Erklärung und in jeder Nacht zum Vorlesen.
- **Einzahl und Mehrzahl:** Lebt nur noch ein Werwolf, heißt es „Werwolf, wach auf. Zeig auf ein Opfer.“ Rollentexte gelten für einen wie für mehrere.
- **Neue Rollen:** Leibwächter, Dorfältester, Dorfdepp, Rabe, Günstling, Gerber. Der Vorschlag setzt sie nie von selbst ein, bei zweien steht nur eine Empfehlung.
- **Abstimmung am Handy** als Option bei „Jeder sein Handy“, Standard bleibt in echt. Bei Gleichstand gibt es eine Stichwahl, das Hängen bestätigt immer der Erzähler.
- **Noch eine Runde** bei „Jeder sein Handy“, mit gleichem Erzähler und gleichen Rollen.

**Warum:** Am Tisch verrieten die Handys Ergebnisse vor der Ansage, und zu viert war das Spiel nach der ersten Nacht vorbei.

**Folgen:**
- Keine Migration. `Game` hat neue Felder (`news`, `over`, `ballot`, …). Eine Partie, die beim Update gerade läuft, startet man am besten neu.
- Das Ergebnis hängt an `game.over`, nicht mehr an `game.winner`. Punkte beider Modi kommen aus `pointsFor`.
- `beep` liegt jetzt in `utils/sound.ts` (vorher in Tabu).

**Geprüft:** `pnpm verify`, zwei E2E-Tests mit je fünf Handys, beide Modi im Browser bei 375×667 durchgespielt. Ton und Gedrückthalten auf einem echten iPhone noch nicht.
