# Werwolf: einfache Erzähler-Ansicht

**Was:**
- Der Erzähler sieht in beiden Modi einen Schritt pro Bildschirm: was er vorliest, wen er antippt und unten einen großen Knopf, der sagt, was gleich passiert („Ben ist das Opfer“, „Ben hängen“).
- „Zurück“ macht jeden Tipp rückgängig. „Rollen“ zeigt alle Rollen und korrigiert Fehler.
- „Jeder sein Handy“ hat jetzt denselben geführten Ablauf wie „Ein Handy“ statt einer Liste mit sechs Knöpfen pro Spieler. Opfer erfahren erst am Morgen, dass sie tot sind. Liebeskummer passiert automatisch.
- Der Jäger schießt weiter auf seinem eigenen Handy, der Erzähler kann es auch für ihn antippen.
- Das Erzähler-Handy bleibt an.
- **Alle Spiele:** Zwei schnelle Tipps auf demselben Handy können sich beim Speichern nicht mehr überholen (`firestoreBridge.ts`). Vorher konnte der ältere Stand gewinnen.

**Warum:** Erzählen soll ohne Regelkenntnis und ohne Suchen gehen.

**Folgen:**
- Keine Migration. `gameState.game` ersetzt bei „Jeder sein Handy“ die einzelnen Felder (`playerState`, `isDay`, …). Eine Partie, die beim Update gerade läuft, muss neu gestartet werden.
- Die Regeln stehen in `werwolfLogic.ts` und sind ohne Oberfläche testbar.

**Geprüft:** `pnpm verify`, Logik-, Ansichts- und Bridge-Tests, neuer E2E-Test mit fünf Handys (`e2e/werwolf.spec.ts`), Ansicht im Browser bei 375×667.
