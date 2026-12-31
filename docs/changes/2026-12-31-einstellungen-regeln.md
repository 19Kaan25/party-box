# Regeln der Einstellungen getestet, Fehler behoben

**Was:** Rund 150 Tests halten die Regeln der Einstellungen aller neun Spiele fest, vor dem Umbau der Bildschirme. Dabei behoben:
- **Wer bin ich?:** Nach dem Ändern eines Ziels konnte jemand für sich selbst schreiben, zu dritt immer (`swapTarget`).
- **Werwolf, jeder sein Handy:** startete ohne Werwolf und mit weniger als 4 Personen. Beide Modi nutzen jetzt `setupBlock`.
- **Werwolf, Wer bin ich?, Imposter auf einem Handy:** Mitspieler konnten per Tastatur starten.
- **Jeopardy:** Ein Handy konnte Fernseher und Moderator zugleich sein, dann ging nichts weiter. Eine geleerte Antwortzeit wurde zu 5 Sekunden.

**Warum:** Jedes Spiel hat eigene Regeln, beim Umbau der Bildschirme darf keine verloren gehen.
