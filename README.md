# PartyBox

## Einrichten

```bash
nvm use                 # Node 24 aus .nvmrc
corepack enable pnpm    # einmalig: pnpm 12 aus package.json
pnpm install
pnpm dev                # gegen das Dev-Supabase-Projekt (.env.development.local, s. docs/RUNBOOK.md)
```

## Entwicklungs-Spielerlabor

Der lokale Dev-Server kann zwei bis zehn voneinander getrennte PartyBox-Clients
gleichzeitig darstellen. Jeder Client besitzt eine eigene, über Reloads hinweg
gespeicherte Supabase-Sitzung und verhält sich damit wie ein separates Handy.

```bash
pnpm dev
```
## Firebase-Seite deployen
pnpm build && firebase deploy --only hosting --project party-box-45d2b

## Alleine Multiplayer testen
Danach `http://localhost:5173/?devLab=1` öffnen. Spieler 1 erstellt die Lobby.
Den angezeigten Code oben ins Labor eintragen und „Alle Spieler zur Lobby“
drücken: Alle Testspieler wechseln in diese Lobby und verlassen dabei eine
eventuell vorher aktive Testlobby automatisch. Das Labor ist nur im
Vite-Entwicklungsmodus erreichbar.

## Imposter

In beiden Geräte-Modi kann jede Spielerzahl zwischen einem Imposter und „alle
sind Imposter“ eingestellt werden. Optional sehen Imposter beim Aufdecken ihrer
Rolle die Kategorie des Geheimworts. Ist jeder Imposter, gibt es kein
Geheimwort. Ein zufällig bestimmter Startspieler wird angezeigt; danach läuft
die Diskussion ohne App-Timer. Es folgt genau eine Abstimmung, deren Auswahl
bis zur Auswertung geändert werden kann. Bei Gleichstand entscheidet das Los
unter den Höchstplatzierten. Ein rausgewählter Imposter darf das Wort einmal
erraten, sofern es mindestens einen Unschuldigen gab.

> `pnpm dev` verwendet das Dev-Supabase-Projekt (ohne `.env.development.local` das lokale
> aus `pnpm db:start`), nie die Produktions-Datenbank. Testlobbys und Testspieler landen nicht bei echten Spielern.

## Navigation während eines Spiels

Das globale „Spielmenü“ ist in jeder Phase aller sechs Spiele sichtbar. Hosts
können eine laufende Runde verwerfen und zu den Spieleinstellungen oder mit
allen zurück in die Lobby wechseln. Andere Spieler können in eine persönliche
Lobbyansicht wechseln, ohne die Lobby zu verlassen; solange sie dort sind,
blockieren sie keine laufenden Wartebedingungen oder Abstimmungen. „Zum
Hauptmenü“ verlässt die Lobby vollständig und übergibt die Spielleitung bei
Bedarf automatisch an den nächsten Spieler.

## Doku

- [docs/CODEMAPS/](docs/CODEMAPS/): wo was liegt (Architektur, Frontend, Daten, Spiele)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): warum es so gebaut ist
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md): Ablauf einer Änderung (TDD, `pnpm verify`, Branch, Freigabe)
- [docs/RUNBOOK.md](docs/RUNBOOK.md): lokale DB, Migrationen, Ausrollen, Störungen
- [docs/known-issues.md](docs/known-issues.md): bekannte Probleme
