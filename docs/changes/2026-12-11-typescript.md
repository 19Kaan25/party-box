# TypeScript schrittweise (PR #5)

**Was:** `tsconfig` strict mit `allowJs`; `lib/`, `hooks/`, `utils/` in TypeScript;
generierte DB-Typen (`pnpm db:types`), typisierter Supabase-Client; `pnpm typecheck` in `verify`.

**Warum:** Tippfehler in Tabellen, Spalten und RPC-Parametern fallen vor dem Ausführen auf.
TypeScript fand drei ungeprüfte Stellen (RPC-Antwort `lobby_id`, `user.id` bei der Registrierung,
Push-Abo ohne Schlüssel).

**Folgen:** neue Dateien `.ts/.tsx`, kein `any`. Engines bleiben `.jsx` bis zum Neuschreiben.
TypeScript 6, weil typescript-eslint 7 noch nicht unterstützt.

**Geprüft:** 91 Tests; im Browser mit zwei Sitzungen gegen lokal (Lobby, Realtime, Spielstart, Patch).
