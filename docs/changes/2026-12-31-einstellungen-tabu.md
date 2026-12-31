# Tabu-Einstellungen im neuen Rahmen (Muster für alle Spiele)

**Was:** `components/SetupShell.tsx` ist der gemeinsame Rahmen für Spieleinstellungen, Tabu nutzt ihn als erstes Spiel.
- „Spiel starten“ bleibt unten sichtbar und sagt direkt darüber, was noch fehlt.
- Keine Kästen in Kästen mehr, alle Auswahlknöpfe gleich groß, Mehrfachauswahl mit Kästchen, die beim Antippen ihre Größe behalten.
- Kategorien stehen in zwei gleich breiten Spalten (`grid`), passende nebeneinander.
- Kategorien lassen sich mit „Alle“ und „Keine“ auf einmal umschalten.
- Selten geänderte Regeln stehen eingeklappt unter „Weitere Regeln“ und rücken beim Aufklappen ins Bild. Mitspieler können alles lesen und aufklappen.

**Warum:** Der Bildschirm war 2.800 Pixel lang, der Startknopf ganz unten und der Grund für eine Sperre leicht zu übersehen.

**Folgen:** Regeln und Werte sind unverändert (`TabuSetup.test.tsx`). Weggefallen ist nur die Namensliste bei „Jeder gegen jeden“.
