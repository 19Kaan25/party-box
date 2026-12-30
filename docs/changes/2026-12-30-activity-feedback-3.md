# Activity: dritte Rückmeldung aus dem Test

**Was:**
- Offene Runden sind einstellbar (Aus, 10, 20, 35, 50 % oder immer) und von Haus aus aus. Vorher kamen sie fest mit 1/6.
- Offene Runden zeigt jedes Handy mit weißem Balken und einer Karte mit den Feldern.
- Felder über dem Ziel zählen: „Ziel +3“ schlägt „Ziel +1“. Vorher wurde am Ziel abgeschnitten.
- Neue Einstellung „Gleichstand am Ende“: geteilter Platz (Standard) oder das im Schnitt schnellere Team gewinnt.
- Jeder Countdown zeigt noch eine Sekunde lang die 0.
- Lange Begriffe werden kleiner statt mitten im Wort zu brechen, notfalls nach Silben getrennt.
- Bei unbegrenztem Überspringen steht „Ganze Partie / Pro Zug“ nicht mehr zur Wahl.

**Fehler behoben:**
- Versetzte der Host das Team, das dran war, blieb die alte Aufgabe, auch nach Abbrechen und Wiederholen.
- „Ergebnis ändern“ machte Feldkorrekturen rückgängig, die danach kamen.

**Warum:** Rückmeldungen von Kaan nach dem dritten Test am Handy.

**Folgen:** Neue Felder `cfg.openChance`, `cfg.tiebreak`, `gameState.times`, `turn.moved`, `turn.result.ms`. Kein neues Schema.
