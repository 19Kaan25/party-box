# Partyleitung übernehmen, wenn das Handy des Hosts ausfällt

**Was:** Ist der Host 30 Sekunden am Stück nicht verbunden, sehen alle anderen „Partyleitung übernehmen“, in der Lobby und in jedem Spiel, auch auf dem Fernseher-Handy von Jeopardy (#26).

**Warum:** Der Host blieb Host, auch wenn sein Handy aus war. Alles, was nur er darf, ging dann nicht.

**Folgen:**
- Neue Komponente `HostOfflineBanner`, einmal in `App.jsx`. Keine Migration, `claim_host` gab es schon.
- Kommt der alte Host zurück, ist er normaler Mitspieler. Zurückgeben geht über die Krone in der Lobby.
- Fehler beim Übernehmen kommen als `window.alert`; `errorMsg` zeigt nur der Startbildschirm.

**Geprüft:** `pnpm verify`, neuer E2E-Test `e2e/host.spec.ts`, Komponententests zuerst rot.
