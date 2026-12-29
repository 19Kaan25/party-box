# Jeopardy: Reinrufen startet nach jeder falschen Antwort neu

**Was:** Liegt beim Reinrufen jemand falsch, haben die übrigen Teams wieder volle 10 Sekunden. Die Lösung kommt erst, wenn alle dran waren oder 10 Sekunden lang niemand ruft (#25).

**Warum:** Die 10 Sekunden liefen weiter, während der Erste seine 8 Sekunden Antwortzeit hatte. Am Tisch sind dann alle still, das Fenster war danach meist vorbei.

**Folgen:** Gilt nur für „Reinrufen“. „Buzzer am Handy“ bleibt bei 5 Sekunden ab der ersten falschen Antwort, weil man dort auch drücken kann, während jemand antwortet. Keine Migration.

**Geprüft:** `pnpm verify`, `pnpm test:e2e` (Jeopardy), neue Tests zuerst rot.
