# Lokales Supabase in Docker (PR #2)

**Was:** `pnpm db:start/stop/reset`, `supabase/seed.sql` (Anna#1111, Ben#2222), `.env.development`
mit den lokalen Standard-Schlüsseln, `pnpm dev:lan`.

**Warum:** Bisher lief die Entwicklung gegen die Produktion. Ein zweites Cloud-Projekt kam nicht in Frage.

**Folgen:** `pnpm dev` zeigt auf `127.0.0.1:54321`, `pnpm build` weiter auf Produktion.
Die Prüfskripte `verify-phase0b/c.mjs` schrieben vorher in die Produktions-DB, jetzt lokal.

**Geprüft:** alle 22 Migrationen sauber, Login Anna, Lobby erstellen/beitreten gegen lokal.
