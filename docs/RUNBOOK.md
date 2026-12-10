# Runbook

Wiederkehrende Abläufe. Voraussetzung immer: `nvm use`.

## Lokale Entwicklung

| Ziel | Befehl |
|---|---|
| Supabase starten (Docker) | `pnpm db:start` |
| DB auf Migrationen + Testdaten zurücksetzen | `pnpm db:reset` |
| DB-Typen neu erzeugen | `pnpm db:types` |
| App starten | `pnpm dev` (zeigt dank `.env.development` auf `127.0.0.1:54321`) |
| Mit Handys im WLAN | `pnpm dev:lan` |
| Mehrere Spieler in einem Fenster | `pnpm dev`, dann `http://localhost:5173/?devLab=1` |
| Studio / Mails | http://127.0.0.1:54323 / http://127.0.0.1:54324 |
| Supabase stoppen | `pnpm db:stop` |

## Prüfen

| Befehl | Was |
|---|---|
| `pnpm verify` | lint, typecheck, test, check:cards, build. Pflicht vor jedem Commit |
| `pnpm db:verify` | SQL-Prüfskripte + zwei echte Clients, nur gegen lokal. Erster Lauf nach `db:start` kann an Realtime scheitern (Kaltstart): wiederholen |
| `pnpm test:watch` | Tests im Beobachtungsmodus |

## Neue Migration

1. Datei `supabase/migrations/YYYYMMDDHHMMSS_beschreibung.sql` anlegen.
2. `pnpm db:reset` (wendet alles neu an) und `pnpm db:verify`.
3. `pnpm db:types`, Typen mitcommitten.
4. Nach dem Merge wendet **der Projektinhaber** sie auf Produktion an:
   `pnpm exec supabase db push --remote`. Claude macht das nie.

Produktion nur lesend abfragen: `pnpm exec supabase db query --remote --read-only "…"`.

## Ausrollen

- **Vercel:** automatisch bei Push auf `main`. Previews für jeden PR.
- **Firebase Hosting:** nach jedem Merge mit Code-Änderung, manuell:
  `pnpm build && firebase deploy --only hosting --project party-box-45d2b`
  (Workflow in `.github/workflows/`, sobald das Secret eingerichtet ist).
- `.env.local` muss dieselben `VITE_*`-Werte haben wie Vercel, sonst spielen die Deployments nicht zusammen.

## Konfiguration ändern

Supabase-Auth-Einstellungen nur in `supabase/config.toml`, dann `pnpm exec supabase config push`.
Nicht im Dashboard (sonst divergieren die Stände). `enable_anonymous_sign_ins = true` und
`enable_confirmations = false` sind Pflicht.

## Störungen

| Symptom | Ursache / Abhilfe |
|---|---|
| App bleibt leer | `VITE_SUPABASE_*` fehlen zur Build-Zeit → Env setzen, neu bauen |
| Nach Abriss fehlen Änderungen | Realtime holt nichts nach; `useLobby` refetcht bei `SUBSCRIBED`, `useFriends` noch nicht |
| Startbildschirm-App zeigt alten Stand | [known-issues.md](known-issues.md) §6–8 |
| Supabase-Projekt pausiert | Keep-Alive-Cron prüfen (Vercel → Cron Jobs), Projekt im Dashboard fortsetzen |
| Port 54321 belegt | anderes Supabase-Projekt läuft: `pnpm exec supabase stop --project-id <id>` |
