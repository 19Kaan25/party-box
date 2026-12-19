# Entwicklung gegen ein Dev-Supabase-Projekt statt Docker

**Was:** `pnpm dev` und `pnpm test:e2e` zeigen über die gitignorierte `.env.development.local` auf das
kostenlose Projekt „Party-box-test“ (`bncyydrhptuctposjftw`). Die Supabase-CLI ist damit verknüpft,
`--remote` ohne Wert trifft also das Dev-Projekt; Produktion nur mit `--remote=wlgvwpkqtiymlpctgufb`.

**Warum:** Das lokale Supabase in Docker belegt über 10 GB. Es bleibt als Alternative (und in der CI) erhalten.

**Folgen:** `pnpm db:verify`, `db:reset` und `db:types` brauchen weiter Docker. Neue Migrationen pusht der
Projektinhaber zuerst aufs Dev-Projekt. Kostenlose Projekte pausieren nach 7 Tagen ohne Nutzung
(im Dashboard wieder starten).

**Geprüft:** `pnpm verify`; Vite löst im Dev-Modus die URL des Dev-Projekts auf.
