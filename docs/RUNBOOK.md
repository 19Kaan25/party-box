# Runbook

Wiederkehrende Abläufe. Voraussetzung immer: `nvm use`.

## Lokale Entwicklung

Standard ist das Dev-Projekt „Party-box-test“ (`bncyydrhptuctposjftw`), kein Docker nötig: die gitignorierte
`.env.development.local` (URL + anon-Key) hat Vorrang vor `.env.development`. Ohne sie greift das lokale Docker-Supabase.
Das Dev-Projekt gehört einem zweiten Supabase-Konto; die CLI bleibt mit dem Produktionskonto angemeldet, das dort als
Developer eingeladen ist. Sieht `pnpm exec supabase projects list` nur eins der Projekte, ist das falsche Konto angemeldet.

| Ziel | Befehl |
|---|---|
| App starten | `pnpm dev` (Dev-Projekt, ohne `.env.development.local` `127.0.0.1:54321`) |
| DB-Typen aus dem Dev-Projekt | `pnpm exec supabase gen types typescript --remote > src/lib/database.types.ts` |
| Supabase starten (nur Docker) | `pnpm db:start` |
| DB auf Migrationen + Testdaten zurücksetzen (nur Docker) | `pnpm db:reset` |
| DB-Typen neu erzeugen (nur Docker) | `pnpm db:types` |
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
| `pnpm test:e2e` | Mehrspieler-E2E (Playwright) gegen das Dev-Projekt (bzw. lokal, s. o.); startet selbst einen Dev-Server auf Port 5180. Einmalig vorher: `pnpm exec playwright install chromium`. Jeder Spieler ist eine anonyme Anmeldung, lokal sind 30 pro Stunde erlaubt |

## Neue Migration

1. Datei `supabase/migrations/YYYYMMDDHHMMSS_beschreibung.sql` anlegen.
2. **Der Projektinhaber** wendet sie aufs Dev-Projekt an: `pnpm exec supabase db push --remote`
   (die CLI ist mit dem Dev-Projekt verknüpft). Mit Docker stattdessen `pnpm db:reset` und `pnpm db:verify`.
3. Typen neu erzeugen (s. o.), mitcommitten.
4. Nach dem Merge wendet **der Projektinhaber** sie auf Produktion an:
   `pnpm exec supabase db push --remote=wlgvwpkqtiymlpctgufb`. Claude macht beides nie.

Produktion nur lesend abfragen: `pnpm exec supabase db query --remote=wlgvwpkqtiymlpctgufb --read-only "…"`.
`--remote` ohne Wert trifft das Dev-Projekt.

## Ausrollen

- **Vercel:** automatisch bei Push auf `main`. Previews für jeden gepushten Branch.
- **Firebase Hosting:** nach jedem Merge mit Code-Änderung, manuell:
  `pnpm build && firebase deploy --only hosting --project party-box-45d2b`
  oder automatisch per Workflow, sobald er eingerichtet ist (unten).
- `.env.local` muss dieselben Supabase-Werte haben wie Vercel, sonst spielen die Deployments nicht zusammen.
- `.env.production.local` (gitignored, nur für `pnpm build`) braucht `VITE_VAPID_PUBLIC_KEY` und `VITE_API_BASE_URL`, sonst gibt es
  auf der Firebase-Seite keine Mitteilungen. Nicht in `.env.local`: der Dev-Server würde sonst die Produktion aufrufen.

## Firebase-Deploy per GitHub Actions einrichten

`.github/workflows/deploy-firebase.yml` liefert nach jedem Push auf `main` aus, ist aber inaktiv,
bis diese drei Schritte erledigt sind:

1. **Service-Account-Schlüssel:** `firebase init hosting:github` im Projektordner ausführen und das
   Repo `19Kaan25/party-box` angeben. Das legt den Service-Account und das Secret
   `FIREBASE_SERVICE_ACCOUNT_PARTY_BOX_45D2B` an. Die vorgeschlagenen Workflow-Dateien und
   Änderungen an `firebase.json` **nicht** übernehmen (gibt es schon).
2. **Build-Werte als Repo-Variablen** (GitHub → Settings → Secrets and variables → Actions → Reiter „Variables“): `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY` (dieselben Werte wie bei Vercel) und
   `VITE_API_BASE_URL` = Vercel-Produktions-URL ohne abschließenden Slash. Alle vier sind öffentlich
   (landen ohnehin im Bundle), deshalb Variablen statt Secrets.
3. **Einschalten:** Repo-Variable `FIREBASE_DEPLOY` = `true`. Erster Lauf: Actions → „Deploy Firebase Hosting“ → „Run workflow“.

Danach entfällt der manuelle `firebase deploy`; der Abschnitt „Hosting“ in CLAUDE.md ist dann anzupassen.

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
