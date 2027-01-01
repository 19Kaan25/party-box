# Codenames: bessere Wörter, klarere Bedienung (Issue #16)

**Neu**
- **Wortpakete:** Klassisch (neu zusammengestellt), Marvel, Sport, Popkultur und Deutschland, einzeln oder gemischt. Gemischte kommen zu
  gleichen Teilen aufs Feld. Klassisch beruht auf der [Wortliste des Codenames-Wikis](https://codenames.miraheze.org/wiki/Category:Core_Word)
  (CC BY-SA 4.0). Bei „Nochmal“ kommen gespielte Wörter erst wieder, wenn das Paket leer ist.
- **Spielbildschirm:** eigene Rolle, wer dran ist, größere Schrift, deutliche Farben für den Chef, bisherige Hinweise.
- **Vormerken:** Knopf oben rechts an jeder Karte, sichtbar für das eigene Team, gilt für einen Zug.
- **Aufdecken in zwei Schritten**, damit ein Fehltipp nicht das Spiel beendet.
- **Zeit auf Wunsch**, getrennt für Chef und Ermittler. „Nochmal“ mit denselben Teams.
- **Expertenhinweise** mit 0 und ∞, normal aus. Ohne sie geht die Zahl von 1 bis 9, geraten wird höchstens Zahl + 1.
- **Mindestens eine Karte pro Zug**, wie in der Anleitung: Vorher geht „Zug beenden“ nicht.

**Behoben**
- Deckten zwei gleichzeitig auf, überschrieb das spätere Handy das frühere. Jetzt hängt jeder seine Aktion an `gameState.moves` an.
- „Fuß“ stand als „FUSS“ auf der Karte.

**Folgen:** Eine Partie, die beim Ausrollen läuft, beginnt mit ihrem Spielfeld von vorn. Alle müssen die App einmal neu laden.
Ein Wort darf in mehreren Paketen stehen, auf dem Spielfeld liegt es nur einmal.
