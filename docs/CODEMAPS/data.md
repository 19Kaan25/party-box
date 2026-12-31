# Codemap: Daten und Backend

Stand: 11.12.2026. Ausführlich (Schema-Begründungen, RLS, Phasen): [supabase-migration-plan.md](../supabase-migration-plan.md).
Betrieb (lokal starten, Migration ausrollen): [RUNBOOK.md](../RUNBOOK.md).

## Client-Seite (`src/lib/`, TypeScript)

| Datei | Aufgabe |
|---|---|
| `supabase.ts` | `createClient<Database>`, Server-Uhr (`server_now`) für synchrone Timer |
| `database.types.ts` | **generiert** (`pnpm db:types`), nie von Hand ändern |
| `legacyPatch.ts` | `LobbyView`/`LobbyPlayer`/`LegacyPatch`, `applyLegacyPatch` (Firestore-Semantik lokal), `isSyncedMoment` |
| `firestoreBridge.ts` | `db`/`doc`/`updateDoc`/`arrayUnion` für die Engines → RPC `legacy_apply_patch`. `TRANSITIONAL` |
| `sendPush.ts` | ruft `api/send-push` auf, liefert `sent`/`no_device`/`failed` |
| `handle.ts` | `parseHandle` (Name#1234 aus beliebigem Text), `suggestUsername` |
| `clipboard.ts` | `copyText`, auch ohne HTTPS |
| `qr.ts` | QR-Code aus einem Bild lesen |

**Regel:** Schreibzugriffe nur über RPCs bzw. `legacy_apply_patch`, nie direkt auf Tabellen
(Ausnahme: das eigene Profil in `useAuth`).

## Tabellen (`public`)

| Tabelle | Inhalt | Vom Client benutzt |
|---|---|---|
| `profiles` | Benutzername + Code, letzter Nickname, Avatar-Pfad | `useAuth`, `useLobby` (Join) |
| `lobbies` | Code, Host, Status, `current_game`, `legacy_state` (`TRANSITIONAL`) | `useLobby` |
| `lobby_members` | Mitgliedschaft, **Anzeigename**, Punkte | `useLobby` |
| `games` | ein aktives Spiel pro Lobby, `state` (jsonb), `phase_deadline` | `useLobby` |
| `player_secrets` | geheime Rolle/Wort pro Spieler (eigen-lesbar) | `useLobby` (`mySecret`), Spiele noch nicht |
| `round_submissions`, `game_events` | für die Spiele-Phasen 1–5 vorbereitet | noch nicht |
| `friendships`, `lobby_invites`, `lobby_join_requests` | Freunde, Einladungen (24 h), Beitrittsanfragen | `useFriends` über RPCs |
| `lobby_handoffs` | Einmal-Tokens (10 min) für das Anmelden in der Lobby | nur über die beiden RPCs |
| `login_attempts` | Fehlversuche beim Anmelden per Name (15-Minuten-Fenster) | nur über `login_email` |
| `user_status` | `last_seen_at` / aktuelle Lobby für die Freundesliste | über `touch_presence`, `list_friends` |
| `push_subscriptions` | Web-Push-Abos | RPC `save_push_subscription`; gelesen von `api/` |
| `activity_word_events` | Statistik erratener/übersprungener Activity-Begriffe | RPC `log_activity_word` |
| `heartbeat` | Keep-Alive gegen die Free-Tier-Pause | nur `api/keep-alive.js` |

## RPCs nach Bereich

- **Lobby:** `create_lobby`, `join_lobby`, `leave_lobby`, `kick_member`, `promote_host`, `claim_host`, `legacy_apply_patch`, `begin_lobby_handoff` / `finish_lobby_handoff` (Anmelden in der Lobby: Platz wandert vom Gast auf den Account, `useAuth`)
- **Identität:** `set_username` (würfelt Code neu), `find_profile_by_handle`, `touch_presence`, `go_offline`, `login_email` (Name#1234 + Passwort → Adresse), `set_account_email`; Trigger `guard_oauth_identity` auf `auth.identities` (Google nur an Gäste und neue Nutzer, [google-login.md](../google-login.md))
- **Freunde:** `send_friend_request`, `respond_friend_request`, `remove_friend`, `list_friends`, `list_recent_players`
- **Einladungen:** `invite_friend_to_lobby`, `decline_invite`, `list_my_invites`, `request_to_join_lobby`, `respond_join_request`, `list_my_join_requests`
- **Sonstiges:** `server_now`, `save_push_subscription`, `delete_push_subscription`, `log_activity_word`

Fehler kommen als `raise exception 'UPPER_SNAKE_TOKEN'`; die Hooks übersetzen sie (`mapRpcError`, `mapFriendError`).

## Wartung (pg_cron)

| Job | Takt | Zweck |
|---|---|---|
| `close-stale-lobbies` | alle 15 min | verlassene Lobbys schließen |
| `purge-old-games` | täglich 03:17 | alte Spiele löschen |
| `purge-stale-anonymous-users` | täglich 03:43 | anonyme Nutzer ohne Aktivität löschen |
| `purge-old-invites` / `purge-old-join-requests` | stündlich | abgelaufene Einladungen/Anfragen |

## Außerhalb der Datenbank

| Ort | Aufgabe |
|---|---|
| Storage-Bucket `avatars` | Profilbilder, Pfad `{user_id}/…`, Größenlimit per Migration |
| `api/keep-alive.js` | Vercel-Cron täglich 04:00, schreibt `heartbeat` (Service-Role-Key) |
| `api/send-push.js` | Web Push zu Einladungen und Anfragen, prüft die Zeile serverseitig |

## Migrationen und Prüfskripte

- `supabase/migrations/` (29 Stück), Name `YYYYMMDDHHMMSS_beschreibung.sql`. Nach einer neuen
  Migration: `pnpm db:reset && pnpm db:types`, beides committen.
- `supabase/seed.sql`: nur lokal (Anna#1111, Ben#2222, befreundet).
- `scripts/verify-*.sql` und `verify-phase0b/c.mjs`: `pnpm db:verify` gegen das **lokale** Supabase.
