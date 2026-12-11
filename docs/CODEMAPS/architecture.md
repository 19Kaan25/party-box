# Codemap: Architektur

Stand: 11.12.2026. **Nach jedem Feature mitpflegen** (siehe [CONTRIBUTING](../CONTRIBUTING.md)).
Warum die Dinge so sind: [ARCHITECTURE.md](../ARCHITECTURE.md). Hier steht, **wo** sie sind.

## Überblick

```
Browser (PWA, React 19 SPA)
  main.jsx ─► App.jsx ─► GameRouter.jsx ─► WelcomeScreen | LobbyWaitingScreen | *Engine.jsx
                │
                ├─ useAuth      anonyme Sitzung, Account, Profil
                ├─ useLobby     Lobby-Zustand, Realtime, optimistische Patches
                ├─ useFriends   Freunde, Einladungen, Beitrittsanfragen
                └─ usePresence  wer ist online (Realtime Presence + Herzschlag)
                         │
                         ▼
Supabase (ein Projekt, Produktion; lokal in Docker)
  Auth (anonym + E-Mail) · Postgres (RPCs, RLS) · Realtime · Storage (avatars) · pg_cron
                         ▲
Vercel Functions (api/): keep-alive (Cron), send-invite-push (Web Push)
```

Ausgeliefert wird nur `dist/`, von **Vercel** (automatisch bei Push auf `main`) und
**Firebase Hosting** (manuell). Beide zeigen auf dasselbe Supabase-Projekt.

## Datenfluss einer Spielaktion

1. Engine ruft `updateDoc(doc(db, 'lobbies', code), { 'gameState.x': … })` auf
   (`lib/firestoreBridge.ts`, Firestore-Schreibweise, **Übergang**).
2. Die Bridge meldet den Patch an `useLobby` (`setPatchObserver`): Der Patch wird sofort lokal
   angewendet (`lib/legacyPatch.ts`), außer es ist ein gemeinsamer Moment (`isSyncedMoment`).
3. RPC `legacy_apply_patch(p_lobby, p_patch)` löst die Punkt-Pfade serverseitig auf `games.state` auf.
4. `postgres_changes` auf `lobbies`/`lobby_members`/`games` → `useLobby` lädt den **vollen** Zustand
   neu (gebündelt) und verwirft bestätigte optimistische Patches.
5. Alle Clients rendern aus `LobbyView` (`lobby.gameState`, `lobby.players`, …).

## Verzeichnisse

| Pfad | Inhalt | Codemap |
|---|---|---|
| `src/App.jsx`, `src/components/` | Orchestrierung, Router, Lobby-, Profil-, Freunde-UI | [frontend.md](frontend.md) |
| `src/hooks/` | Die vier Zustands-Hooks + PWA-Hooks (TypeScript) | [frontend.md](frontend.md) |
| `src/lib/` | Supabase-Client, DB-Typen, Bridge, Patch-Logik (TypeScript) | [data.md](data.md) |
| `src/games/` | 8 Engines + `*Logic.js`/`*Ui.js`/Setup-Panels | [games.md](games.md) |
| `src/constants/` | Kartendecks (JSON), Wortlisten, Start-Zustände | [games.md](games.md) |
| `src/utils/` | kleine reine Helfer (TypeScript) | – |
| `src/sw.js` | Service Worker (Precache + Push) | [frontend.md](frontend.md) |
| `supabase/` | Migrationen, `seed.sql`, `config.toml` | [data.md](data.md) |
| `api/` | Vercel Serverless Functions | [data.md](data.md) |
| `scripts/` | Kartenprüfung, Icons, DB-Prüfskripte (`verify-*`) | [data.md](data.md) |
| `docs/` | Pläne, Leitfäden, bekannte Probleme, `changes/` | – |
| `.claude/rules/` | Regeln je Spiel, laden automatisch beim Arbeiten an den Dateien | – |

## Prüfungen

| Befehl | Was | Wo es läuft |
|---|---|---|
| `pnpm verify` | lint, typecheck, test, check:cards, build | lokal vor jedem Commit, CI (Job `verify`) |
| `pnpm db:verify` | SQL-Prüfskripte + zwei echte Clients gegen lokales Supabase | lokal, CI (Job `database`) |
| `pnpm test:e2e` | Playwright, mehrere Spieler in getrennten Browser-Kontexten (`e2e/`) | lokal, CI (Job `database`) |

CI: `.github/workflows/ci.yml` (Jobs `verify` und `database`, Letzterer prüft auch, ob
`database.types.ts` zum Schema passt). Firebase-Deploy: `.github/workflows/deploy-firebase.yml`
(inaktiv bis eingerichtet, s. [RUNBOOK](../RUNBOOK.md)).
