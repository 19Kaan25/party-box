# Imposter: 6 Kategorien, Hilfswörter, klarerer Ablauf

**Was:** Sechs statt neun Kategorien mit 604 Wörtern, jedes mit einem Hilfswort für den Imposter (Voreinstellung, umstellbar auf Kategorie oder Nichts).
Eigene Wörter brauchen auch eins. Zu Beginn sind alle Kategorien gewählt. Beide Modi teilen sich Karte, Raten und Ergebnis (`ImposterScreens.tsx`).

Behoben:
- In der Diskussion stand das Wort offen da, nur beim Imposter fehlte es. Karten sind jetzt bei allen gleich und nur beim Gedrückthalten offen.
- Rote und grüne Karten verrieten die Rolle vom Nachbarplatz aus.
  Beim Imposter steht groß „Imposter“ und klein das Hilfswort, damit es niemand für das Geheimwort hält.
- „Neu austeilen“, wenn jemand das Wort nicht kennt oder geht. Wer geht, wird angezeigt; wer mitten in der Runde zurückkommt, sieht das Wort nicht.
- Alle sehen, wie viele geschaut haben und wessen Stimme fehlt. Das Ergebnis zeigt, wer wen gewählt hat.
- Beim Raten deckt der Host das Wort erst nach dem Versuch auf, denn er kann selbst Imposter sein.
- Ein Doppeltipp auf „Nächste Runde“ teilte zweimal aus.
- Das Spielmenü verdeckte die Überschrift im Ergebnis, „Nächste Runde“ lag unter dem Bildschirmrand.

**Warum:** Issue #15. Ohne Hinweis hatte ein Imposter, der beginnen muss, kaum eine Chance.

**Folgen:** Keine Migration. `HoldCard` ist aus der Werwolf-Karte herausgezogen. „Ein Handy“ hat zwei Schritte pro Person statt drei.
