# Mitarbeiten

Für Menschen und für Claude Code. Projektregeln im Detail: [CLAUDE.md](../CLAUDE.md).

## Einrichten

```bash
nvm use                 # Node 24 aus .nvmrc
corepack enable pnpm    # einmalig
pnpm install
pnpm dev                # gegen das Dev-Projekt, braucht .env.development.local (s. RUNBOOK)
```

Ohne `.env.development.local` zeigt `pnpm dev` aufs lokale Docker-Supabase (`pnpm db:start`).
Login: `anna@partybox.local` / `partybox-demo`. Weitere Abläufe: [RUNBOOK.md](RUNBOOK.md).

## Ablauf einer Änderung

1. **Branch** von `main`: `feat/…`, `fix/…`, `chore/…`, `docs/…`, `test/…`. Nie direkt auf `main`.
2. **Roter Test zuerst** (TDD): Test neben den Code, `pnpm test`, scheitert aus dem richtigen Grund.
3. Code, bis der Test grün ist. Neue Dateien in TypeScript.
4. **`pnpm verify`** grün (lint, typecheck, test, check:cards, build). Bei Änderungen an Lobby,
   Realtime oder einem Spielablauf zusätzlich `pnpm test:e2e`.
5. **Doku mitziehen:**
   - betroffene [CODEMAPS](CODEMAPS/) aktualisieren (neue Datei, neuer Hook, neue Tabelle, neue Phase),
   - eine Datei in [changes/](changes/) für den PR anlegen,
   - neue Migration: `pnpm db:reset && pnpm db:types`, Typen mitcommitten.
6. **Commit** auf Deutsch, Conventional Commits: `feat: …`, `fix: …`, `chore: …`, `docs: …`, `test: …`.
7. **PR** gegen `main`. Die CI muss grün sein. Gemergt wird nur nach Durchsicht.
   Bei gestapelten PRs (PR zielt auf den Branch eines anderen PRs) einzeln mergen und warten, bis GitHub den
   nächsten auf `main` umgestellt hat; „Create a merge commit“, nicht Squash.

## Konventionen in Kürze

- UI-Texte, Kommentare, Commits deutsch; Bezeichner englisch.
- Einrückung der Datei beibehalten (meist 4, Codenames/Stadt Land Fluss 2).
- Schreibzugriffe nur über RPCs bzw. die Bridge, nie direkt auf Tabellen.
- Phasenwechsel über `gameState.phase` (gemeinsamer Moment).
- Profilbilder nur über `components/friends/Avatar.jsx`.
- Kein `any` in TypeScript; freies JSON als `unknown` bzw. `Json` und gezielt prüfen.
