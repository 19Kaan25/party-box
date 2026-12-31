# CI und `pnpm verify` schneller

**Was:**
- `pnpm verify` startet Lint, Typen, Tests, Kartenprüfung und Build gleichzeitig. Lint merkt sich geprüfte Dateien.
- Reine Logiktests laufen ohne jsdom, dessen Start dauerte länger als die Tests.
- Die DB-Prüfung wartet nicht mehr 90 Sekunden auf „offline“: `verify-friends-login.sql` datiert den Herzschlag zurück und prüft
  beide Seiten der Grenze (89 und 91 Sekunden).
- Die Realtime-Prüfung wartet auf die Meldung, dass der Server die Tabelle beobachtet. Vorher scheiterte sie nach jedem Kaltstart,
  und die ganze DB-Prüfung lief ein zweites Mal.
- Die Ports von Supabase sind in der CI reserviert. Ab und zu belegte sie eine ausgehende Verbindung, dann brach der Start ab.
- Playwright läuft in der CI mit 4 statt 2 Browsern, der Browser lädt während des Supabase-Starts.

**Warum:** Ein CI-Lauf dauerte über 6 Minuten, gut die Hälfte davon war Warten in der DB-Prüfung.

**Folgen:** Keine Prüfung ist weggefallen. Untergrenze bleiben der Supabase-Start und der E2E-Test, der 30 echte Sekunden auf die
Übernahme der Partyleitung wartet.
