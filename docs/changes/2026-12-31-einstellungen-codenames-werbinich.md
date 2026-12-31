# Einstellungen von Codenames und „Wer bin ich?“ im neuen Rahmen

**Was:** Beide Spiele nutzen `SetupShell`.
- **Codenames** hat nur noch einen Einstellungsbildschirm: oben Teams und Chefs, die Wörter unter „Weitere Regeln“. „Spiel starten“ legt das Spielfeld sofort an.
- **Wer bin ich?** zeigt die Erklärung nur zur gewählten Art. Jedes Auswahlfeld heißt „Anna schreibt für“.

**Behoben:**
- Codenames startete ohne Teams, ohne Chefs und allein. Jetzt braucht es 4 Spieler, alle in einem Team, je Team einen Chef und einen Ermittler.
- Traten zwei gleichzeitig einem Team bei, fiel einer heraus. Jeder schreibt jetzt nur seinen eigenen Eintrag (`gameState.picks.<uid>`).
- „Zu den Spieleinstellungen“ behält bei Codenames Teams, Chefs und Wörter, bei „Wer bin ich?“ Art und Zuweisung.
- „Wer bin ich?“ startet erst ab 2 Spielern, und im Pool bekommt niemand mehr seinen eigenen Begriff (`dealWords`).
- Eigene Codenames-Wörter lassen sich löschen und haben höchstens 16 Zeichen.

**Folgen:** Zuschauer gibt es bei Codenames beim Start nicht mehr. Wer nicht mitspielt, geht über „← Lobby“ in die Pause.
Öffnet jemand noch die alte App-Version, sieht er die neue Einteilung erst nach dem Neuladen.
