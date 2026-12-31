# Imposter: Zufallsrunden, in denen alle Imposter sind; Werwolf: nicht zu viele Wölfe

**Was:** Unter „Weitere Regeln“ lässt sich einstellen, wie oft zufällig alle Imposter sind (aus bis 95 %, in Schritten von 5, Voreinstellung aus). Fest einstellen lässt sich das nicht mehr, einer bleibt sonst immer unschuldig. Die Nachfrage beim Start ist damit weg.

Werwolf startet nur, wenn die Werwölfe weniger sind als alle anderen zusammen.

**Warum:** Die Überraschung lebt davon, dass niemand sie vorher bemerkt. Die Karte sieht deshalb aus wie jede Imposter-Karte, auch mit Kategorie-Hinweis. Erst das Ergebnis löst auf. Bei Werwolf hätten die Wölfe sonst schon mit der ersten Prüfung gewonnen.

**Folgen:** `drawRound` in `imposterWords.js` lost die Runde für beide Modi aus.
