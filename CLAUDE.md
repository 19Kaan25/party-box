# PartyBox — CLAUDE.md

Multiplayer-Partyspiel-App (8 Minispiele) für Freundesgruppen im selben Raum.
React SPA + Supabase, deutschsprachige UI.

## Stand der Supabase-Migration

Phase 0 (Schema, Client-Umbau, Benutzernamen/Freunde) ist fertig. **Welches Spiel
als nächstes serverseitig wird, ist offen** (Imposter bringt Schummelschutz, Stadt Land
Fluss hätte den spürbareren Nutzen: Rundenende zur selben Serverzeit).

- Die Engines schreiben weiterhin **clientseitig** und ohne Geheimnis-Trennung — Absicht,
  Aufgabe der Phasen 1–5. Klartext-Geheimnisse sind im Freundeskreis akzeptiert, kein Blocker.
- Übergangscode (verschwindet mit der ersten Spiele-Phase, beide mit `TRANSITIONAL`-Header):
  `src/lib/firestoreBridge.ts`, `legacy_apply_patch()` / `lobbies.legacy_state`.
- Pläne und Details: [docs/supabase-migration-plan.md](docs/supabase-migration-plan.md)
  (Schema, RLS, Phasen, `games.state` je Spiel in §4), [supabase/README.md](supabase/README.md),
  offene Punkte: [docs/known-issues.md](docs/known-issues.md).

## Offene Todos

- **Pantomime als eigenes Spiel** (bisher nur als Aufgabenart in Activity).
- **Jeopardy/Quizduell-Spiel**, ungefähr nach dem Vorbild des YouTubers Schmobin.
- **Imposter verbessern:** Kategorien durchsehen, prüfen ob ein Hilfswort (Hinweis für den Imposter) möglich ist.
- **Codenames verbessern.**
- **Sprücheklopfer verbessern.**
- **Tabu und Activity: Mehrfach-Meldung des Verbotenen abschalten/entschärfen.**
  Problem: Jemand drückt „Tabu", die nächste Karte erscheint schon, ein anderer drückt
  sofort ebenfalls „Tabu" — meinte aber noch das Wort davor. Wahrscheinlich: Funktion
  „mehrere melden dasselbe" ausmachen. Entscheidung offen, s. `turn.buzz.{nr}` in Tabu.

### Infrastruktur (Stand 11.12.2026, nach dem Umbau PR #2–#9)

- **Branch-Schutz für `main`** fehlt noch; Pflicht-Checks: `pnpm verify` und „Migrationen, DB-Prüfungen, E2E“.
- **Firebase-Deploy-Workflow** ist vorbereitet, aber inaktiv, bis Secret und Variablen gesetzt sind
  ([RUNBOOK](docs/RUNBOOK.md) „Firebase-Deploy per GitHub Actions einrichten“). Danach den Abschnitt „Hosting“ unten anpassen.
- **E2E deckt nur Imposter und Stadt Land Fluss ab** (`e2e/imposter.spec.ts`, `e2e/slf.spec.ts`); die anderen 6 Spiele haben keinen Mehrspieler-Test.
- Grund für das zweite Hosting (Firebase) in [ARCHITECTURE.md](docs/ARCHITECTURE.md) §7 nachtragen.

## Identität: es gibt genau zwei Namen

Häufigste Verwechslung beim Arbeiten an diesem Code.

| Begriff | Spalte | Wo sichtbar | Verhalten |
|---|---|---|---|
| **Benutzername** `Kaan#1234` | `profiles.username` + `profiles.discriminator` | oben rechts, Profil, Freundesliste | dauerhaft, nur mit Account, damit fügt man sich hinzu |
| **Anzeigename / Nickname** | `lobby_members.display_name` | Spielerliste, alle Spiele | frei getippt vor dem Erstellen/Beitreten |

`profiles.display_name` ist **kein dritter Name**, nur der zuletzt benutzte Nickname als
Vorbelegung des Eingabefelds ([useLobby.ts](src/hooks/useLobby.ts): `typedName ?? userData?.name`).

Eindeutig ist das **Paar** Name + Code (`profiles_handle_unique`), der Name allein
absichtlich nicht. Beide Namen max. **20 Zeichen**. Jede Änderung des Benutzernamens
würfelt per `set_username()` einen **neuen** Code, sonst ließe sich eine fremde
Wunschkombination gezielt ansteuern.

Profilbild, Freundesliste, Einladungen, Beitrittsanfragen: [docs/profile-friends.md](docs/profile-friends.md).
Wichtigste Regel: `components/friends/Avatar.jsx` ist die **einzige** Stelle, die ein Profilbild rendert.

## Supabase-Konfiguration

`supabase/config.toml` ist die Quelle der Wahrheit, angewendet per `pnpm exec supabase config push`
— **nicht** übers Dashboard, sonst divergieren die Stände. Nicht optional:

- `enable_anonymous_sign_ins = true` — jeder Besucher wird zuerst anonym angemeldet; `false` legt die App lahm.
- `enable_confirmations = false` — bei `true` verschickt `updateUser({email})` eine Bestätigungsmail
  (`email_sent = 2`/Stunde) und der Account wird **nicht** angelegt.

`additional_redirect_urls` muss die Origin des Passwort-Resets enthalten (aktuell nur localhost, Vercel-URL fehlt).

## Stack

React 19 (`StrictMode`), TypeScript schrittweise (s. u.), Vite 8, Tailwind v4 via `@tailwindcss/vite`
(keine `tailwind.config`/`postcss.config`), `lucide-react`, Supabase (Auth anonym + Email,
Postgres, Realtime, Storage, pg_cron). State: vier Hooks (`useAuth`, `useLobby`, `usePresence`,
`useFriends`) + Prop-Drilling, kein Redux/Context. Kein Router: `GameRouter` schaltet per
`switch` auf `lobby.currentGame`. Tests: Vitest + Testing Library (jsdom).

Einstiege: `App.jsx` (orchestriert die Hooks), `components/GameRouter.jsx`,
`games/*Engine.jsx` (8 Engines, je 400–900 Zeilen), `lib/supabase.ts`, `hooks/`.

## Doku

Lagepläne: [docs/CODEMAPS/](docs/CODEMAPS/) (architecture, frontend, data, games), Entscheidungen:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), Ablauf einer Änderung: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md),
Betrieb: [docs/RUNBOOK.md](docs/RUNBOOK.md).

**Nach jedem Feature** die betroffene Codemap aktualisieren (neue Datei, Hook, Tabelle, RPC, Phase) und
für den PR eine Datei in [docs/changes/](docs/changes/) anlegen. Eine veraltete Codemap ist schlimmer als keine.

## Befehle

Node 24 + pnpm 12. **Zuerst `nvm use`** (liest `.nvmrc`); einmalig `corepack enable pnpm`,
dann `pnpm install`. Kein npm mehr: `package-lock.json` gibt es nicht. Neues Paket mit
Install-Skript: pnpm blockiert es, in `pnpm-workspace.yaml` unter `allowBuilds` freigeben.

`pnpm dev` · `pnpm build` (nach `dist/`) · `pnpm preview` · `pnpm lint` (ESLint 9 Flat Config) ·
`pnpm test` (Vitest, einmal) · `pnpm test:watch` · `pnpm test:e2e` (Playwright, mehrere Spieler, braucht `pnpm db:start`) · `pnpm check:cards` (Karten-JSON).
`pnpm db:verify` führt die DB-Prüfskripte (`scripts/verify-*.sql` per psql im Container,
`verify-phase0b/c.mjs` mit zwei echten Clients) gegen das **lokale** Supabase aus.
Der erste Lauf direkt nach `db:start` kann an der Realtime-Prüfung scheitern (Kaltstart), dann wiederholen.

**Entwickelt wird gegen ein lokales Supabase in Docker, nie gegen die Produktion.**
Docker Desktop starten, dann `pnpm db:start` (alle Migrationen + `supabase/seed.sql`).
`pnpm dev` liest `.env.development` (lokale Standard-Schlüssel, committet) und zeigt damit
auf `127.0.0.1:54321`; `vite build` liest sie nicht und nimmt die Produktionswerte aus `.env.local`.
`pnpm db:reset` setzt die lokale DB auf Migrationen + Testdaten zurück
(Demo-Login `anna@partybox.local` / `partybox-demo`, befreundet mit `ben@…`).
Mit Handys im WLAN: `pnpm dev:lan`. Studio: http://127.0.0.1:54323, Mails: http://127.0.0.1:54324.

Die Supabase-CLI ohne Flag zielt auf den lokalen Stack. `--remote` (Produktion, Projekt
`wlgvwpkqtiymlpctgufb`) nur bewusst und nur lesend:

- Neue Migrationen zuerst lokal mit `pnpm db:reset` prüfen; `pnpm exec supabase db push --remote` wendet der Nutzer selbst an.
- Lesen: `pnpm exec supabase db query --remote --read-only "…"` (ohne `--read-only` verlangt die CLI im Agent-Modus Bestätigung).

## Vor jedem Commit: `pnpm verify`

Lint, Tests, Kartenprüfung und Build in einem Befehl. Erst grün, dann committen.
Lint hat 0 Fehler; die 2 Warnungen in `StadtLandFlussEngine.jsx` sind bekannt (fehlende
Effect-Abhängigkeiten, die Engine wird in der Supabase-Phase 5 neu geschrieben). Neue Fehler sind nicht erlaubt.

## Tests zuerst (TDD)

Jeder Bugfix und jedes Feature beginnt mit einem Test, der **rot** ist: erst den Test
schreiben, `pnpm test` laufen lassen und sehen, dass er aus dem richtigen Grund scheitert,
dann den Code, bis er grün ist. Ein Test, der nie rot war, beweist nichts.

- Testdatei **neben** dem Code: `foo.js` → `foo.test.js`, Komponenten `Foo.jsx` → `Foo.test.jsx`.
- Reine Logik (`*Logic.js`, `lib/`, `utils/`) direkt testen. Komponenten bekommen Daten
  und Callbacks als Props, Tests übergeben Fakes (`vi.fn()`), nie eine echte DB. Vorlage:
  [GamePausedScreen.test.jsx](src/components/lobby/GamePausedScreen.test.jsx).
- Spiellogik, die heute noch in einer Engine steckt, erst in eine `*Logic.js` herausziehen,
  dann testen (so entstanden `tabuLogic.js` und `activityLogic.js`).
- Zufall und Zeit kontrollieren: `vi.useFakeTimers()` / `vi.setSystemTime()`, Zufall als Parameter.
- **Mehrspieler-Abläufe** (Lobby, Realtime, Phasenwechsel) testet Playwright in `e2e/`: ein Browser-Kontext
  pro Spieler, gegen das lokale Supabase. Vorlage: [e2e/imposter.spec.ts](e2e/imposter.spec.ts). Auf
  sichtbare Texte und Rollen prüfen, nie auf feste Wartezeiten.

## Spiele

Pro Spiel gibt es eine Regel-Datei in `.claude/rules/`, die automatisch lädt, sobald
du an den zugehörigen Dateien arbeitest: [activity](.claude/rules/activity.md),
[tabu](.claude/rules/tabu.md), [spruecheklopfer](.claude/rules/spruecheklopfer.md),
[single-device](.claude/rules/single-device.md) (Imposter/Werwolf auf einem Handy),
[slf](.claude/rules/slf.md) (Stadt Land Fluss: Wertung, Abstimmung, Teams).
Kartenvalidierung: `pnpm check:cards`.

## TypeScript

Schrittweise Umstellung, `strict`. TypeScript sind `lib/`, `hooks/`, `utils/` und alle neuen Dateien;
Komponenten und Engines sind noch `.jsx` (`allowJs`, ungeprüft) und werden erst umgestellt, wenn sie
ohnehin neu geschrieben werden (Engines: Supabase-Phasen 1–5). `pnpm typecheck` prüft, `pnpm verify` enthält es.

- **Neue Dateien immer `.ts`/`.tsx`.** Kein `any`; bei freiem JSON `unknown` und gezielt prüfen.
- **DB-Typen** kommen aus `src/lib/database.types.ts` (generiert, nie von Hand ändern). Nach jeder
  neuen Migration: `pnpm db:reset && pnpm db:types` und die Datei mitcommitten. Der Client in
  `lib/supabase.ts` ist damit typisiert: falsche Tabellen, Spalten oder RPC-Parameter fallen beim Typecheck auf.
- Gemeinsame Typen: `LobbyView`/`LobbyPlayer`/`LegacyPatch` in `lib/legacyPatch.ts`, `AppUser`/`UserData`
  in `hooks/useAuth.ts`.

## Konventionen

- **Sprache:** UI-Texte, Kommentare und Commit-Messages deutsch, Code-Bezeichner englisch.
- **Engine-Writes über die Bridge:** Punkt-Pfade (`'gameState.phase'`), Arrays per `arrayUnion`.
  Firestore-Semantik, serverseitig auf `games.state` aufgelöst (`legacy_apply_patch`) — keine Transactions, kein Batch.
- **Host-Autorität:** rein clientseitig (`if (!isHost) return;`), keine Sicherheitsgrenze.
- **Engine-Signatur:** `({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby })`;
  `db` wird als Prop durchgereicht, obwohl importierbar.
- **Phasen-Rendering:** `if (gameState.phase === 'X') return (...)`, am Ende `return null`.
  **Alle Hooks ganz oben.**
- **Bestätigungen:** `window.confirm(...)` für destruktive Aktionen.
- **Styling:** Tailwind inline, dunkles `slate-900`-Theme, `rounded-3xl`-Karten, Gradient-Buttons.
- **Einrückung** pro Datei beibehalten (meist 4 Space, `CodenamesEngine.jsx`/`StadtLandFlussEngine.jsx` 2 Space).

## Multiplayer-Modell

- **Sync:** drei `postgres_changes`-Subscriptions (`lobbies`, `lobby_members`, `games`) auf einem
  Kanal pro Lobby ([useLobby.ts](src/hooks/useLobby.ts)). Jedes Event löst einen Refetch des vollen
  Zustands aus (nicht den Payload verwenden); Refetches werden gebündelt.
- **Optimistische Überlagerung:** Eigene Patches wendet [legacyPatch.ts](src/lib/legacyPatch.ts)
  sofort lokal an, bis ein Refetch sie bestätigt. Ohne das ging bei zwei schnellen Klicks auf
  dieselbe Liste der erste verloren. Alle Patch-Operationen sind idempotent.
- **Gemeinsame Momente sind ausgenommen** (`isSyncedMoment`): Patches mit `status`, `currentGame`,
  komplettem `gameState` oder `gameState.phase` werden **nicht** optimistisch angezeigt — sonst
  hätte der Auslöser bei Schnelligkeitsspielen einen Vorsprung. **Neue Phasenwechsel immer über
  einen dieser Keys schreiben.**
- **Schreibzugriffe** laufen über RPCs bzw. `legacy_apply_patch`, nie über direkte Tabellen-Updates.
- **Reconnect** über `lobby_members` (aktive Mitgliedschaft), **Presence** über öffentlichen Kanal
  (`usePresence.ts`) plus Herzschlag.

## PWA und Push

Zwei nicht verhandelbare PWA-Regeln:

- **Precache nur Build-Artefakte** — kein `index.html`, kein `navigateFallback`, **kein `runtimeCaching`**.
  Ein gecachter Lobby-/Spielzustand wäre nicht veraltet, sondern falsch. Preis: offline startet die App nicht.
- **Icons nur über** `node scripts/generate-icons.mjs [quelle]` neu erzeugen (Maskable-Varianten brauchen mehr Rand).

Service Worker ist `injectManifest` mit eigener `src/sw.js` (nicht `generateSW`). Push ist Web Push (VAPID), bewusst
kein FCM. Alles Weitere (iOS-Einschränkung, Versandweg über Vercel, CORS, tote Abos):
[docs/pwa-push.md](docs/pwa-push.md); Falle „altes Startbildschirm-Symbol": [docs/known-issues.md](docs/known-issues.md) §6–8.

## Hosting: zwei Deployments, ein Backend

Vercel (primär, automatisch bei Push auf `main`) und Firebase Hosting
(https://party-box-45d2b.web.app, **manuell**). Beide liefern nur `dist/` aus und zeigen auf **dasselbe** Supabase-Projekt.
Zusätzlich baut eine **Netlify-Seite „party-box-by-kaan“** Previews für PRs gegen `main` (Herkunft undokumentiert).
GitHub Actions (`.github/workflows/ci.yml`) prüft jeden PR; das Repo ist öffentlich, Actions also kostenlos.

**Nach jedem `git push` auf `main`, der `dist/`-relevanten Code ändert (alles außer reinen Doku-/Migrations-Commits),
zusätzlich auf Firebase deployen** — sonst laufen die beiden Stände auseinander:

```bash
pnpm build && firebase deploy --only hosting --project party-box-45d2b
```

Firebase-CLI ist eingeloggt. Der lokale Build nimmt `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` aus `.env.local` —
muss dieselben Werte haben wie Vercel, sonst spielen die beiden Deployments nicht mehr zusammen.

## Fallen

- **Bewusste Versions-Pins, nicht „aktualisieren“:** `jsdom` 29 (30+ braucht Node ≥ 24.15, installiert ist 24.14),
  `typescript` 6 (typescript-eslint unterstützt 7 noch nicht), `supabase`-CLI 3.5.0 (pnpm lehnt zu frische Pakete ab,
  `minimumReleaseAge`). Bei einem Update `pnpm verify` und `pnpm db:verify` laufen lassen.
- **Gestapelte PRs nie in einem Rutsch mergen:** Jeder Merge mit `--delete-branch` löscht das Ziel des nächsten PRs;
  ohne Pause schließt GitHub die folgenden PRs, statt sie auf `main` umzustellen (so geschehen bei #4–#8, ersetzt durch #9).
  Einzeln mergen, warten, bis der nächste PR `main` als Ziel zeigt. Merge-Art „Create a merge commit“, nicht Squash.

- **Zwei getrennte Env-Variablensätze:** `VITE_*` (Client, wird zur **Build-Zeit** eingebacken; ohne sie wirft
  [supabase.ts](src/lib/supabase.ts) und die App bleibt leer; nach Ändern Redeploy nötig) vs. ohne Präfix
  (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`; nur `api/*`, nie im Client). VAPID-Public-Key
  existiert zweimal (`VITE_VAPID_PUBLIC_KEY` und `VAPID_PUBLIC_KEY`, gleicher Wert). Siehe [.env.example](.env.example).
- **Realtime holt verpasste Events nach einem Verbindungsabriss nicht nach.** `useLobby.ts` refetcht deshalb bei jedem
  `SUBSCRIBED`; `useFriends.ts` hat diese Absicherung **noch nicht**.
