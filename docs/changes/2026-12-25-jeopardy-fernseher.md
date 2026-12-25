# Jeopardy: „Auf Fernseher spielen“

**Was:**
- Neuer Schalter in den Jeopardy-Einstellungen. Ein Handy zeigt das Spiel quer auf dem Fernseher, eines bedient alles.
- Gäste ohne Handy spielen mit, einzeln oder im Team (Liste aus Imposter/Werwolf, max. 20).
- „Fester Moderator“ oder „Handy wird weitergegeben“: dann spielen alle mit, vor jeder Frage erinnert ein Hinweis ans Weitergeben.
- Abstauben nach falscher Antwort: Reinrufen (Moderator tippt an, wer zuerst war, 10 s), Buzzer am Handy (ein Handy pro Team oder Spieler, 5 s) oder gar nicht.
- **Auch ohne Fernseher:** Wer beim Abstauben gebuzzert hat, hat 8 Sekunden zum Antworten. Danach zählt es als falsch und das nächste Team in der Reihenfolge ist dran.
- Kleine Taste „Teams“ auf dem Moderator-Handy zeigt, wer in welchem Team ist.
- Reinrufen vertippt: Der Moderator nimmt den Eintrag mit ✕ zurück. Fällt ein Buzzer-Handy aus, trägt er das Team selbst ein.
- Der Host kann Geräte und Abstauben im laufenden Spiel ändern. Fehlt ein Gerät, wird er direkt gefragt.

**Warum:** Jeopardy im Wohnzimmer spielen, auch wenn nur zwei Handys in der Lobby sind.

**Folgen:**
- Keine Migration. Ohne den Schalter ändert sich nur die Antwortzeit beim Abstauben.
- `cfg.moderatorId` meint am Fernseher ein Gerät, nicht zwingend eine Person, die nicht mitspielt.
- `buzz.{n}` kann beim Reinrufen Seiten (`red`) statt Nutzer-ids enthalten.
- Die Übertragung (AirPlay, Cast) startet man am Handy selbst, eine Web-App kann das nicht.

**Geprüft:**
- `pnpm verify`, neue Logik- und Komponententests je Gerät (zuerst rot), zwei E2E-Tests (`e2e/jeopardy.spec.ts`).
- Fernsehbild im Browser bei 844×390, 667×330 und 1440×800 mit 2 bis 20 Mitspielern.
- **Nicht geprüft:** echtes AirPlay oder Cast auf einem Fernseher.
