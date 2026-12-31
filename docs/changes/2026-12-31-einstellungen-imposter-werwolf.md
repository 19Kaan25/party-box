# Imposter- und Werwolf-Einstellungen im neuen Rahmen

**Was:** Beide Spiele nutzen `SetupShell`, „Jeder sein Handy“ und „Ein Handy“ teilen sich je einen Bildschirm (`ImposterSetup.tsx`,
`WerwolfSetup.tsx`). Die Mitspielerliste (`RosterPanel`) sieht aus wie der Rest, jeder Knopf hat einen Namen. Dabei behoben:
- **Werwolf:** „Zu den Spieleinstellungen“ behält bei „Jeder sein Handy“ Erzähler und Rollen. Den Rollenvorschlag gibt es in beiden Modi.
- **Werwolf:** Sonderrollen höchstens einmal, alte doppelte werden zu Dorfbewohnern. Nur Werwölfe geht nicht mehr.
- **Imposter:** Wären alle Imposter, zum Beispiel weil jemand gegangen ist, fragt der Start nach, auch bei „Nächste Runde“.
- **Imposter:** Ein neues eigenes Wort wählt die Kachel „Eigene Wörter“ mit. Löschen ist ein echter Knopf.
- **Mitspielerliste:** Beim Ziehen am Griff blieb die Zeile hängen und die neue Reihenfolge wurde nicht gespeichert.

**Warum:** Gleicher Aufbau in allen Spielen, und der Startknopf mit Sperrgrund ist immer sichtbar.

**Folgen:** „Runde starten“ und „Rollen verteilen“ heißen jetzt „Spiel starten“. `timerDuration` ist aus den Imposter-Startwerten
entfernt, es wurde nie benutzt.

**Nachtrag:** Bei „Ein Handy“ bleibt „Weitere Regeln“ bei Mitspielern offen, wenn der Host etwas ändert. Mitspieler lesen in den Einstellungen direkt den gespeicherten Stand (`watching`), statt neu aufgebaut zu werden.
