# PartyBox — CLAUDE.md

Multiplayer-Partyspiel-App (8 Minispiele) für Freundesgruppen im selben Raum.
React SPA + Supabase, deutschsprachige UI. Ausführliche Analyse:
[docs/codebase-overview.md](docs/codebase-overview.md).

> **Migration zu Supabase: Phase 0 (a+b+c) abgeschlossen. Welches Spiel als
> nächstes serverseitig wird, ist offen** — der ursprünglich geplante
> Imposter-Pilot bringt vor allem Schummelschutz, spürbaren Nutzen hätte
> Stadt Land Fluss (Rundenende zur selben Serverzeit statt 2,5-Sekunden-Hack).
> Schema, RLS-Design und Phasenplan: [docs/supabase-migration-plan.md](docs/supabase-migration-plan.md),
> Betriebsdetails: [supabase/README.md](supabase/README.md).
>
> Phase 0a lieferte Schema, RLS, RPCs, Storage und Cron; Phase 0b stellte den
> React-Client um (Auth, Lobby, Presence, Reconnect, Avatare) und entfernte Firebase;
> Phase 0c brachte Benutzernamen mit Code, Freundesliste, Online-Status und
> Lobby-Einladungen.
> Übergangscode, der mit der ersten Spiele-Phase verschwindet: `src/lib/firestoreBridge.js`
> und `legacy_apply_patch()` / `lobbies.legacy_state` (beide mit `TRANSITIONAL`-Header).
> Die sechs Engines schreiben weiterhin clientseitig und ohne Geheimnis-Trennung —
> das ist Absicht und Aufgabe der Phasen 1–5. Geheimnisse im Klartext sind im
> Freundes-/Familienkreis bewusst akzeptiert und kein Blocker.
>
> Vermessene, bewusst offen gelassene Punkte: [docs/known-issues.md](docs/known-issues.md).

## Offene Todos

- **Pantomime als eigenes Spiel** (bisher nur als Aufgabenart in Activity).
- **Jeopardy/Quizduell-Spiel**, ungefähr nach dem Vorbild des YouTubers Schmobin.
- **Imposter verbessern:**
  - Kategorien durchsehen und prüfen, ob ein Hilfswort (Hinweis für den
    Imposter) möglich ist.
- **Codenames verbessern.**
- **Sprücheklopfer verbessern.**
- **Tabu und Activity: Mehrfach-Meldung des Verbotenen abschalten/entschärfen.**
  Problem: Jemand drückt „Tabu", die nächste Karte erscheint schon, und ein
  anderer drückt sofort ebenfalls „Tabu" — er meinte aber noch das Wort davor
  (Wahrscheinlich: Funktion, dass mehrere dasselbe Verbotene melden können,
  ausmachen. Entscheidung offen, s. Buzz-Logik in Tabu: `turn.buzz.{nr}`.)

## Identität: es gibt genau zwei Namen

Häufigste Verwechslung beim Arbeiten an diesem Code.

| Begriff | Spalte | Wo sichtbar | Verhalten |
|---|---|---|---|
| **Benutzername** `Kaan#1234` | `profiles.username` + `profiles.discriminator` | oben rechts, Profil, Freundesliste | dauerhaft, nur mit Account, damit fügt man sich hinzu |
| **Anzeigename / Nickname** | `lobby_members.display_name` | Spielerliste, alle sechs Spiele | frei getippt vor dem Erstellen/Beitreten |

`profiles.display_name` ist **kein dritter Name**, sondern nur der zuletzt
benutzte Nickname als Vorbelegung des Eingabefelds
([useLobby.js](src/hooks/useLobby.js): `typedName ?? userData?.name`).

Eindeutig ist das **Paar** aus Name und Code (`profiles_handle_unique` auf
`lower(username), discriminator`) — der Name allein absichtlich nicht. Beide
Namen sind auf **20 Zeichen** begrenzt. Bei jeder Änderung des Benutzernamens
würfelt `set_username()` einen **neuen** Code aus; sonst könnte man sich
gezielt an eine fremde Wunschkombination heranarbeiten.

## Profilbilder: Zuschnitt vor dem Upload, Vorschau überall

`AvatarCropModal.jsx` ersetzt die frühere automatische Verkleinerung
(`resizeToWebp`, proportional + `object-cover` im Kreis, unsichtbar für den
Nutzer, welcher Teil landet wo). Jetzt: kreisförmige Maske, Ziehen zum
Verschieben, Regler zum Zoomen, erst beim Bestätigen wird auf `OUTPUT`
(512 px, s. u.) zugeschnitten. `zoom = 1` entspricht `object-fit: cover` für
den ganzen Kreis. Kein Zuschneide-Paket installiert — reine Pointer-Events +
Canvas, gleiche Machart wie das Drag in `RosterPanel.jsx`.

**512 statt 256 px** (seit [20260808090000_avatar_bucket_size_limit.sql](supabase/migrations/20260808090000_avatar_bucket_size_limit.sql)):
die Klick-Vorschau in `Avatar.jsx` zeigt das Bild bildschirmfüllend — bei
256 px auf einem Handy sichtbar hochskaliert und verpixelt, obwohl die
Quelle (z. B. ein iPhone-Foto) viel mehr Auflösung hatte. In der kleinen
Darstellung (36–112 px an allen anderen Stellen) fiel das nie auf. Das
Bucket-Limit `avatars.file_size_limit` musste dafür von 256 KB auf 1 MB
mit angehoben werden — war explizit auf die alte, kleinere Auflösung
zugeschnitten.

**Löschen/Ändern räumt sauber auf, ohne eigenes Zutun:** Der Storage-Pfad ist
immer `{user_id}/avatar.webp` (fest, nicht pro Upload versioniert). Ein neuer
Upload läuft mit `upsert: true` — überschreibt exakt diese eine Datei, keine
zweite entsteht. `removeAvatar()` in [useAuth.js](src/hooks/useAuth.js)
löscht die Datei aktiv aus dem Storage, erst danach wird `avatar_path` in der
DB auf `null` gesetzt. Es gibt also nie mehrere Versionen oder verwaiste
Dateien pro Nutzer.

`components/friends/Avatar.jsx` ist die **einzige** Stelle, die ein
Profilbild rendert — Freundesliste, Einladungen, Lobby-Spielerliste,
alle darüber. Klick öffnet eine große Vorschau. Zwei Wege an die
Bild-URL: `person` (roher `avatar_path`, wird intern aufgelöst) oder ein
schon fertiger `url`-Wert (die Lobby hat ihn längst inklusive
Cache-Buster berechnet — `avatarUrl()` ein zweites Mal ohne `updated_at`
aufzurufen würde den Cache-Buster verlieren). `url` gewinnt, wenn beides
übergeben wird.

## Supabase-Projektkonfiguration

`supabase/config.toml` ist die Quelle der Wahrheit und wird per
`npx supabase config push` angewendet — **nicht** über das Dashboard, sonst
divergieren die Stände.

Zwei Einstellungen sind nicht optional:

- `enable_anonymous_sign_ins = true` — die App meldet jeden Besucher zuerst
  anonym an. Auf `false` legt ein `config push` die App komplett lahm.
- `enable_confirmations = false` — einstufige Registrierung. Auf `true`
  verschickt `updateUser({email})` eine Bestätigungsmail, läuft in
  `email_sent = 2`/Stunde und der Account wird **nicht** angelegt.

`additional_redirect_urls` muss die Origin enthalten, von der aus der
Passwort-Reset angefordert wird (aktuell nur localhost — Vercel-URL fehlt noch).

## Tech-Stack

| Bereich      | Wahl                                                             |
|--------------|------------------------------------------------------------------|
| UI           | React 19.2 (`StrictMode`), JSX, keine TypeScript-Typen           |
| Build        | Vite 8 (`@vitejs/plugin-react`, Oxc)                             |
| Styling      | Tailwind CSS v4 via `@tailwindcss/vite` — keine `tailwind.config`, keine `postcss.config` |
| Icons        | `lucide-react`                                                    |
| Backend      | Supabase: Auth (anonym + Email/Passwort), Postgres, Realtime, Storage, pg_cron |
| State        | Vier eigene Hooks (`useAuth`, `useLobby`, `usePresence`, `useFriends`) + Prop-Drilling. Kein Redux/Zustand/Context |
| Routing      | Keins. `GameRouter` schaltet per `switch` auf `lobby.currentGame` |
| Tests        | Keine. Kein Test-Runner installiert                               |
| CI/CD        | Keine. Kein Hosting-/Deploy-Config im Repo                        |

## Befehle

```bash
npm install
```

```bash
npm run dev
```

`npm run build` (Vite-Build nach `dist/`), `npm run preview`, `npm run lint` (ESLint 9 Flat Config).
Es gibt **kein** `npm test`; stattdessen die Verifikationsskripte in `scripts/`
(`verify-phase0*.sql` über `npx supabase db query --remote -f …`,
`verify-phase0*.mjs` über `node`). Supabase-Projekt `wlgvwpkqtiymlpctgufb` wird direkt
angesprochen — kein Emulator-Setup, lokale Entwicklung schreibt in die Produktions-DB.

**Supabase-CLI immer mit `--remote`:** Die CLI zielt ohne Flag inzwischen auf einen
lokalen Stack (`127.0.0.1:54322`) und bricht mit `ECONNREFUSED` ab, weil hier keiner
läuft. `--linked` ist veraltet und wird in v4 entfernt.

```bash
npx supabase db push --remote
```

Neue Migrationen wendet der Nutzer selbst an; lesende Abfragen gehen mit
`npx supabase db query --remote --read-only "…"` (ohne `--read-only` verlangt die CLI
im Agent-Modus eine Bestätigung).

> **Lint-Baseline:** `npm run lint` meldet 9 Probleme (7 Fehler, 2 Warnungen), alle
> vorbestehend in `StadtLandFlussEngine.jsx` und `WerBinIchEngine.jsx`. Neue Arbeit
> muss diese Zahl halten, nicht auf null bringen — die Engines werden in den
> Phasen 1–5 ohnehin neu geschrieben.

## Struktur

```
src/
  main.jsx                    Entry, rendert <App/> in StrictMode
  App.jsx                     Orchestriert useAuth + useLobby + useFriends, globale Overlays
  lib/supabase.js             Client-Singleton + measureClockOffset()
  lib/firestoreBridge.js      TRANSITIONAL: Firestore-kompatibler Shim für die Engines
  lib/legacyPatch.js          Clientseitiges legacy_apply_patch für die optimistische Anzeige
  utils/helpers.js            shuffleArray, ALPHABET, relativeTimeDe
  constants/gameData.js       Wortlisten (Codenames, Imposter) + Werwolf-Rollen
  constants/bluffStatements.json  350 Lückensätze für Sprücheklopfer (7 Kategorien)
  hooks/useAuth.js            Auth, Profil, Benutzername, Avatar
  hooks/useLobby.js           Lobby-RPCs + 3 postgres_changes-Subscriptions
  hooks/usePresence.js        Lobby-Presence-Kanal + globaler touch_presence-Herzschlag
  hooks/useFriends.js         Freunde, Anfragen, Einladungen (Realtime + Poll)
  hooks/useInstallPrompt.js   PWA: Plattform + beforeinstallprompt (zeigt nichts an)
  hooks/usePushNotifications.js  Web-Push-Berechtigung + Abo (zeigt nichts an)
  components/InstallBanner.jsx  PWA-Hinweis, in App.jsx in allen drei Zweigen
  lib/sendInvitePush.js       Ruft api/send-invite-push.js auf, wirft nie
  sw.js                       Eigener Service Worker (injectManifest): Precache + push/notificationclick
  api/send-invite-push.js     Vercel-Function: sendet Web-Push fuer eine Lobby-Einladung
  components/GameRouter.jsx   Welcome → Lobby → Spiel-Engine (switch)
  components/GameHeader.jsx   "Spiel beenden"/"verlassen"-Leiste
  components/auth/            AuthMenu (oben rechts), ProfileModal (Reiter Profil/Freunde),
                              AvatarCropModal (Zuschneiden vor dem Hochladen)
  components/friends/         FriendsPanel, InviteToasts, Avatar (mit Klick-Vorschau, überall wiederverwendet)
  components/lobby/           WelcomeScreen, LobbyWaitingScreen (Spielekatalog)
  games/*Engine.jsx           8 Engines: StadtLandFluss, Codenames, Werwolf,
                              WerBinIch, Imposter, Sprücheklopfer, Activity, Tabu (je 400–900 Zeilen)
  games/Activity*.jsx, activityLogic.js, activityUi.js  Activity: Brett, Zeichenfläche, Setup, Panels, reine Logik
  games/Tabu*.jsx, tabuLogic.js, tabuUi.js  Tabu: Engine, Setup, reine Logik, Kartenpool/Standards
  constants/tabuCards.json    Tabu-eigene Karten (6 Kategorien à 60), plus activityTabu.json (8 Kategorien)
  games/ImposterSingleDevice.jsx  Imposter auf EINEM Handy (pass the phone)
  games/WerwolfSingleDevice.jsx   Werwolf auf EINEM Handy (Erzähler-Dashboard)
  components/RosterPanel.jsx      Mitspielerliste der Einzelgerät-Modi (Drag, Gäste)
  utils/roster.js                 seedRoster/newGuestKey (getrennt wegen react-refresh)
  games/ImposterSetupPanels.jsx   Kategorien-/Wörter-Panels, von beiden Imposter-Modi genutzt
  games/imposterWords.js          Wortpool-Helfer (eigene Datei wegen react-refresh)
```

## Einzelgerät-Modi: Imposter und Werwolf

`ImposterEngine.jsx` und `WerwolfEngine.jsx` sind Weichen auf `gameState.settings.mode`:

- **`'MULTI'` (Voreinstellung)** — der bisherige Ablauf, jeder spielt auf seinem Gerät.
- **`'SINGLE'`** — ein Handy wandert reihum
  ([ImposterSingleDevice.jsx](src/games/ImposterSingleDevice.jsx),
  [WerwolfSingleDevice.jsx](src/games/WerwolfSingleDevice.jsx)).
  Alle anderen Lobby-Mitglieder sehen nur "Spiel läuft…".

Beide teilen sich [RosterPanel](src/components/RosterPanel.jsx): Lobby-Mitglieder sind
vorbelegt, Gäste ohne Account ergänzbar, Reihenfolge per Pointer-Drag (kein HTML5-DnD —
mobile Browser feuern kein `dragstart`). Gäste haben `userId === null` und bekommen
deshalb nie globale Punkte.

Zustandshaltung im Einzelgerät-Modus: **lokaler State zuerst, Server hinterher.** Jeder
Schritt setzt sofort den React-State — ein weitergereichtes Handy darf nicht auf einen
Roundtrip warten — und spiegelt ihn danach nach `gameState.sd`. Beim Mounten wird der
lokale State aus `gameState.sd` vorbelegt: lädt der Host mitten in der Runde neu, geht es
genau dort weiter. `gameState.phase` (`'SETUP'` / `'SINGLE_RUNNING'`) trägt den
Nicht-Host-Schirm und die jeweilige Modus-Weiche. Die `sd`-Form ist pro Spiel eigen —
Imposter: `step, roster, round, revealIndex, revealStage, votedOutKey, guessed,
sessionUsed, summary`; Werwolf: `step, roster, narratorKey, roleCounts, rules,
revealIndex, revealStage, game` (Details: [docs/codebase-overview.md](docs/codebase-overview.md) §2.2).

Dass damit auch das Geheimwort bei allen Clients liegt, ist bewusst in Kauf genommen —
genau wie im Mehrgeräte-Modus (siehe Kopf dieser Datei: Klartext-Geheimnisse sind im
Freundeskreis akzeptiert).

**Falle:** Ein Patch mit `status: 'LOBBY_WAITING'` beendet die `games`-Zeile und verwirft
alle `gameState`-Keys desselben Patches. "Nächste Runde" und "Einstellungen ändern" dürfen
die Lobby deshalb nie anfassen, sonst ist die Mitspielerliste weg.

**Werwolf-spezifisch:** Der Erzähler wird im Setup bestimmt und bekommt keine Rolle; die
Rollenanzahl muss exakt der Mitspielerzahl entsprechen. Das Dashboard führt streng durch
die Nachtschritte (`buildNightSteps` überspringt tote Rollen), Liebespaar- und Jäger-Ketten
laufen in `killPlayers` automatisch, ein sterbender Jäger blockiert per Overlay alles
Weitere — auch die Siegprüfung, denn sein Schuss kann das Ergebnis noch drehen.
Punkte: Sieger **5**, Liebespaar **8**, Erzähler immer **2** — in beiden Modi identisch.

## Sprücheklopfer

Lückensatz ausfüllen, anonym über den besten Spruch abstimmen (Quiplash-Prinzip).
Einzige Engine ohne Einzelgerät-Modus und ohne Timer.

Ablauf pro Runde: `WRITING` → `VOTING` → `REVEAL`, danach nächste Runde oder
`RESULTS`. **10 Punkte pro erhaltener Stimme**, am Ende global 5/3/1 für die
Plätze 1–3 (Gleichstand teilt sich den Platz — `rankOf()`).

- **Daten:** [bluffStatements.json](src/constants/bluffStatements.json), 7 Kategorien
  à 50 Sätze. Jeder Satz enthält genau **ein `___`** als Lücke; der Schlüssel im
  JSON heißt `statements` (nicht `prompts`). Neue Kategorien brauchen keinen
  Code — `Object.keys()` baut die Auswahl im Setup selbst auf.
- **Alle Sätze der Partie werden EINMAL beim Start gezogen** und liegen in
  `gameState.statements`. Sonst müsste jede Runde erst der Host würfeln und
  alle anderen auf seinen Roundtrip warten.
- **Mindestens 3 Spieler** (`MIN_PLAYERS`): bei zweien hätte jeder genau eine
  fremde Antwort zur Auswahl und müsste sie zwangsläufig wählen.
- **Der Host zieht automatisch weiter**, sobald alle geschrieben haben — mit
  einem `useRef`-Riegel pro Phase+Runde, weil Phasenwechsel bewusst nicht
  optimistisch angezeigt werden (`gameState.phase` steht also noch kurz auf
  dem alten Wert, während der Effect erneut läuft).
- Antworten stehen wie überall im Klartext in `gameState` — vor der Abstimmung
  technisch einsehbar, dieselbe bewusste Abwägung wie beim Imposter-Wort.

## Activity

Zeichnen / Pantomime / Erklären im Team, Figur zieht über ein Brett aus 3/4/6
Bereichen à 8 Feldern. Feldart = `typeAt(position)`, im festen Wechsel.
Regelwerte stehen als Konstanten oben in [activityLogic.js](src/games/activityLogic.js)
(offene Runde 6 / 4 / 2 aus einer **Sekundärquelle**, Drei-Spieler-Malus, `WATCHER_BONUS`) —
die reine Logik prüft `node scripts/verify-activity-logic.mjs`.

- **Zeichnen läuft per Broadcast, nicht über `gameState`**
  ([ActivityCanvas.jsx](src/games/ActivityCanvas.jsx), Kanal `activity:{code}`): jeder
  Patch löste bei allen einen Refetch aus. Striche alle 100 ms gebündelt, Koordinaten 0–1
  auf fester 3:4-Fläche. Wer neu lädt, fragt mit `need` nach, der Darsteller antwortet mit
  `full`. Lädt der Darsteller selbst neu, ist die Zeichnung weg (akzeptiert).
  Feste interne Auflösung 750×1000 auf jedem Gerät (CSS skaliert) — sonst liefe der
  Füll-Eimer je nach Gerät unterschiedlich aus. Füllungen sind Einträge `{f:1, p:[Punkt]}`
  in derselben Strichliste, Radierer = weißer Strich, Rückgängig zeichnet alles neu.
- **Begriff erst nach „Los" + Countdown sichtbar**, Tauschen auch erst dann (Zeit läuft
  weiter) — sonst ließe sich vorab das leichteste Wort heraussuchen. Tausch-Budget
  `cfg.skipScope`: `'GAME'` pro Team (`skipsLeft`), `'TURN'` pro Zug (`turn.skipsUsed`).
- **Ein Ergebnisfeld, ein Verrechner:** Erraten/Zeit/Regelverstoß/Aufgeben/Abbruch schreiben
  nur `turn.result` mit Versuchsnummer `n`; nur der Host verrechnet es, genau einmal
  (`appliedN`), und verwirft Ergebnisse mit falscher Nummer. Zeitablauf dürfen Host **und**
  Darsteller auslösen.
- **Gemeinsame Momente** (Los, Auflösung, nächster Versuch) schreiben zusätzlich
  `gameState.phase: 'PLAYING'` mit — nur damit `isSyncedMoment` sie nicht optimistisch zeigt.
- **Timer:** `startAt`/`endsAt` in Serverzeit (`serverNowMs()`), Pause speichert die
  Restzeit, nicht die Endzeit.
- **Karten:** `src/constants/activity{Tabu,Malen,Pantomime}.json`, oberste Ebene =
  Kategorie-Schlüssel (8 einzelne: `zuhause`, `essen`, `berufe`, `unterwegs`, `tiere`, `natur`,
  `sport_spiele`, `freizeit`), Einträge `{ word, difficulty: 3|4|5, forbidden?: [5 Wörter] }`.
  Im `gameState` liegen nur Stapel-Indizes, nie Karten. Neue Karten mit
  `node scripts/validate-activity-cards.mjs` prüfen.
- **Schwierigkeit:** Maßstab ist der [Leitfaden](docs/activity-karten-leitfaden.md) (schwer
  darzustellen, nie schwer zu wissen). Eingestuft wird blind und **relativ je Darstellungsart**
  (leichteste 35 % = 3, schwerste 30 % = 5), nicht per Quote — die frühere Pflichtquote 30/30/30
  hatte zum Auffüllen verleitet, und die 5er waren oft nach Sekunden erraten. Der Validator
  verlangt nur noch mindestens 10 pro Kategorie und Stufe. Gespeicherte Kategorien alter Lobbys
  filtert `knownCategories()` ([activityUi.js](src/games/activityUi.js)).
- **Wort-Statistik aus echten Partien:** Jeder gezeigte Begriff landet als Ereignis in
  `activity_word_events` (erraten / Zeit / nicht erraten / Regelverstoß / Tausch, plus Sichtzeit in ms),
  über `log_activity_word()` — nur Lobby-Mitglieder, ohne `user_id`, kein SELECT für Clients.
  Das Ergebnis schreibt der **Host** beim Verrechnen (einmal dank `appliedN`), einen Tausch der
  **Darsteller**; `turn.cardFromMs` merkt, ab wann der aktuelle Begriff sichtbar war. Auswerten
  und umstufen: `node scripts/activity-word-stats.mjs [--apply] [--min=5]` (relativ je
  Darstellungsart wie die Ersteinstufung, meldet zusätzlich oft getauschte Begriffe).
- **Keine Wiederholung über Partien hinweg:** Jeder Stapel wird pro Partie frisch gemischt;
  damit nicht dieselben Begriffe wiederkommen, merkt sich jedes Gerät gesehene Begriffe
  (localStorage `activity-seen-v1`, letzte 600), und der ziehende Darsteller überspringt sie,
  solange Ungesehene übrig sind (`drawFromDeck(…, avoid)`).
- **Startfeld:** Typ des Versuchs auf Position 0 zufällig (`typeFor`), sonst begann jede
  Partie mit Zeichnen.

## Tabu

Klassisches Tabu: pro Zug so viele Karten wie möglich, Gegner buzzern. Teams oder
„Jeder gegen jeden" (bei 3 Spielern fest). Baut auf Activity auf (Setup-Bausteine,
`TEAM_INFO`, `shuffled`/`leastUsed`/`rankOf`, Gedächtnis-Helfer mit eigenem Schlüssel
`tabu-seen-v1`); reine Logik in [tabuLogic.js](src/games/tabuLogic.js), geprüft von
`node scripts/verify-tabu-logic.mjs`.

- **Schreibrechte im Zug:** Kartenergebnisse `turn.results.{nr}` schreibt **nur der
  Erklärer**; die aktuelle Karte ist die erste `nr` ohne Ergebnis. Aufpasser schreiben
  **nur** `turn.buzz.{nr}` mit der Nummer der Karte, die sie gesehen haben — der
  Erklärer-Client schließt ausschließlich die *aktuelle* Karte als `TABU` ab. Ein später
  Buzzer trifft so nie die nächste Karte; Gleichzeitiges korrigiert die Auswertung.
- **Verbucht wird nur vom Host, einmal** (`appliedN`), im selben Patch wie der nächste Zug.
  Zeitablauf dürfen Host und Erklärer auslösen; Bereit/Läuft/Auswertung/nächster Zug
  tragen `gameState.phase` (nicht optimistisch).
- **Spielende nur am Ende eines Umlaufs** (jede Seite gleich viele Züge). „Rundenzahl"
  zählt Umläufe = Runden × größte Teamgröße.
- **Karten:** `activityTabu.json` (8 Kategorien, von Activity mitbenutzt) + `tabuCards.json`
  (6 Tabu-eigene). `sport_spiele` gibt es in beiden — `CARDS` in [tabuUi.js](src/games/tabuUi.js)
  verkettet gleiche Schlüssel, statt sie zu überschreiben (Anzeige in Tabu: „Sport & Spiele“). Pool = `poolFor(cfg)`, feste Kategorie-Reihenfolge, damit alle Geräte
  dieselben Stapel-Indizes auflösen. Neue Karten mit `node scripts/validate-activity-cards.mjs`
  prüfen; bei `tabuCards.json` sollen die naheliegendsten Tabu-Wörter vorn stehen
  (Einstellung „3 Tabu-Wörter" zeigt die ersten drei).
- **Jeder gegen jeden:** niemand außer dem Erklärer sieht die Karte (alle raten), buzzern
  dürfen alle; Klauen ist dort aus.

## Spielzustand: `games.state` (Kurzform)

Pro Spiel komplett anders geformt (Werwolf: `playerState`, `narrator`, `witchState`;
Codenames: `board`, `teams`, `spymasters`; SLF: `answers`, `votes`, `gameScores`; …).
Vollständiges Schema: [docs/supabase-migration-plan.md](docs/supabase-migration-plan.md) §4.
Die Engines schreiben weiterhin über die `TRANSITIONAL`-Brücke (siehe oben), nicht direkt.

## Konventionen

- **Sprache:** UI-Texte, Kommentare und Commit-Messages auf Deutsch. Code-Bezeichner englisch.
- **Engine-Writes über die Bridge:** Punkt-Pfade (`'gameState.phase'`), Arrays per
  `arrayUnion`. Firestore-Semantik, aber serverseitig auf `games.state` aufgelöst
  (`legacy_apply_patch`, s. Kopf dieser Datei) — keine Transactions, kein Batch.
- **Host-Autorität:** rein clientseitig (`if (!isHost) return;`). Nicht als Sicherheitsgrenze behandeln.
- **Engine-Signatur:** `({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby })`.
  `db` wird als Prop durchgereicht, obwohl es importierbar wäre.
- **Phasen-Rendering:** Engines rendern per `if (gameState.phase === 'X') return (...)`,
  fallen am Ende auf `return null`. **Alle Hooks müssen ganz oben stehen** — steht so als
  Kommentar in `WerwolfEngine.jsx` und `WerBinIchEngine.jsx`.
- **Bestätigungen:** `window.confirm(...)` für destruktive Aktionen.
- **Styling:** Tailwind-Utilities inline, keine CSS-Klassen-Abstraktion. Dunkles
  `slate-900`-Theme, `rounded-3xl`-Karten, Gradient-Buttons.
- Einrückung ist uneinheitlich (4 Space in den meisten Dateien, 2 Space in
  `CodenamesEngine.jsx` / `StadtLandFlussEngine.jsx`). Bestehende Datei-Konvention beibehalten.

## Multiplayer-Modell (Kurz)

- **Sync:** drei `postgres_changes`-Subscriptions (`lobbies`, `lobby_members`, `games`) auf
  einem Kanal pro Lobby ([useLobby.js](src/hooks/useLobby.js)), refetcht bei jedem Event
  den vollen Zustand aus den drei Tabellen statt den Payload zu verwenden. Ein Schreibvorgang
  löst bis zu drei Events aus; die Refetches werden gebündelt (läuft schon einer, wird
  genau ein weiterer nachgezogen).
- **Optimistische Überlagerung:** Eigene Patches werden über
  [legacyPatch.js](src/lib/legacyPatch.js) sofort lokal angewendet und liegen als
  Überlagerung über `currentLobby`, bis ein Refetch sie bestätigt hat. Ohne das kostete
  jeder Klick 300–600 ms, und zwei schnelle Klicks auf dieselbe Liste (Imposter-Kategorien)
  lasen beide denselben alten Serverstand — der zweite überschrieb den ersten, der Klick
  ging verloren. Alle Patch-Operationen sind idempotent, die Überlagerung darf also
  gefahrlos über einem Stand liegen, der sie bereits enthält.

  **Ausgenommen sind gemeinsame Momente** (`isSyncedMoment`): Patches mit `status`,
  `currentGame`, komplettem `gameState` oder `gameState.phase` werden **nicht** optimistisch
  angezeigt. Sonst sähe der Auslöser eine neue Phase Millisekunden vor allen anderen und
  hätte bei Spielen um Schnelligkeit einen Vorsprung. Neue Phasenwechsel deshalb immer über
  einen dieser Keys schreiben.
- **Spiellogik läuft weiterhin zu 100 % im Client** (Übergang, s. Kopf dieser Datei).
  Schreibzugriffe laufen über RPCs bzw. `legacy_apply_patch`, nie über direkte
  Tabellen-Updates vom Client.
- **Reconnect** über `lobby_members` (aktive Mitgliedschaft), **Presence** über einen
  öffentlichen Kanal (`usePresence.js`) plus periodischem Herzschlag.
- **Freundschaft aus der Lobby heraus:** `LobbyWaitingScreen` zeigt pro Mitspieler mit
  Benutzernamen einen `UserPlus`-Knopf, sobald keine Beziehung (Freund/eingehend/ausgehend)
  besteht — `send_friend_request` läuft dann direkt aus der Spielerliste, ohne Umweg über
  das Profil-Menü.
- **Lobby-Einladungen:** eigener Reiter „Einladungen" im Profil-Modal
  ([InvitesPanel.jsx](src/components/friends/InvitesPanel.jsx)), getrennt vom Reiter
  „Freunde" — beide hatten sich vorher einen kombinierten Badge geteilt, jetzt zeigt jeder
  Reiter nur seine eigene Zahl (`ProfileModal.jsx`). `AuthMenu` öffnet beim Klick auf den
  Avatar-Badge gezielt den Reiter mit etwas Neuem (Freundschaftsanfragen vor Einladungen).
  Laufen serverseitig nach 24 h ab (`list_my_invites()` filtert, `purge-old-invites` räumt
  stündlich auf) — rein clientseitiges Ausblenden reicht nicht, weil `useFriends.js` ohne
  ein DB-Ereignis oder offenes Panel nicht von selbst neu lädt. Rückmeldungen zu einer
  Lobby-Einladung (z. B. „bereits eingeladen") hängen **pro Ziel-Freund**
  (`useFriends.js`: `inviteErrors`), nicht am geteilten `error`-State — sonst blieb die
  Meldung sichtbar, nachdem man den Freunde-Reiter längst verlassen hatte. Verschwindet
  nach 4 s von selbst. Eine unbeantwortete eigene Einladung blockiert nach 2 Minuten
  keinen erneuten Versuch mehr (`invite_friend_to_lobby`).
- **Beitrittsanfragen:** Kehrseite der Lobby-Einladung — wer selbst in keiner (oder einer
  anderen) Lobby sitzt, fragt einen Freund, der schon drin ist, ob er beitreten darf
  (`request_to_join_lobby`, Button in [FriendsPanel.jsx](src/components/friends/FriendsPanel.jsx)
  sobald `p.in_lobby`). Nimmt der Freund an, entsteht daraus **keine** direkte Beitritts-Aktion,
  sondern dieselbe `lobby_invites`-Zeile wie bei einer normalen Einladung
  (`respond_join_request`) — der Anfragende sieht sie im bereits bestehenden
  „Einladungen"-Reiter und nimmt sie über den unveränderten Weg an. Eigene Tabelle
  `lobby_join_requests`, 2-Stunden-Aufräumjob (kürzer als die 24 h der Einladungen selbst,
  s. o. — eine spontane Anfrage veraltet schneller als eine ausgesprochene Einladung).

## PWA (Kurz)

Installierbar über `public/manifest.json` + die `apple-*`-Meta-Tags in
`index.html` (iOS liest das Manifest nicht). Service Worker via
`vite-plugin-pwa` in [vite.config.js](vite.config.js), `registerType: 'autoUpdate'`,
Strategie **`injectManifest`** (nicht `generateSW`) mit eigener [src/sw.js](src/sw.js) —
`generateSW` erlaubt keine eigenen Event-Listener, und `push`/`notificationclick`
(s. u.) brauchen genau das.

Zwei Regeln, die nicht verhandelbar sind:

- **Precache nur Build-Artefakte**, kein `index.html`, kein `navigateFallback`,
  **kein `runtimeCaching`**. Ein gecachter Lobby- oder Spielzustand wäre nicht
  veraltet, sondern falsch. Supabase-REST, Realtime-WebSocket und `/api/*`
  laufen unverändert am Service Worker vorbei. Preis: offline startet die App nicht.
  Gilt unverändert auch nach dem Umstieg auf `injectManifest` — `src/sw.js` ruft
  `precacheAndRoute()` mit genau derselben Dateiliste auf, Push kommt als
  unabhängiger Event-Listener dazu, rührt das Caching nicht an.
- **Icons nur über [scripts/generate-icons.mjs](scripts/generate-icons.mjs)**
  neu erzeugen (`node scripts/generate-icons.mjs [quelle]`) — die
  Maskable-Varianten brauchen mehr Rand als die normalen und müssen gemeinsam
  entstehen. Quelle ist derzeit `public/icon.png` und für 512 px zu klein.

Details und die Falle „altes Startbildschirm-Symbol repariert sich nicht":
[docs/known-issues.md](docs/known-issues.md) §6–8.

## Push-Benachrichtigungen (Kurz)

Web Push (VAPID), bewusst **kein** Firebase Cloud Messaging — Firebase wurde in
Phase 0b gerade erst entfernt (s. Kopf dieser Datei). Einziger Auslöser bisher:
eine Lobby-Einladung an einen Freund, der laut `list_friends()` gerade nicht
online ist.

- **Opt-in pro Nutzer**, unabhängig vom Einladen: Reiter „Profil" im
  Profil-Modal, `usePushNotifications.js` (Berechtigung + Abo, zeigt selbst
  nichts an) speichert das Abo über `save_push_subscription()`. Ohne
  `VITE_VAPID_PUBLIC_KEY` bleibt `supported` `false`, kein Fehler — die
  Einladung fällt dann einfach auf den normalen „Einladungen"-Reiter zurück.
- **iOS-Einschränkung:** Web Push funktioniert dort NUR für eine zum
  Home-Bildschirm hinzugefügte App (`display-mode: standalone`), nicht im
  normalen Safari-Tab. `ProfileModal.jsx` zeigt in diesem Fall einen Hinweis
  statt des Aktivieren-Knopfs (`useInstallPrompt().isIOS && !isStandalone`).
- **Ablauf beim Einladen:** Ist der Freund offline, öffnet
  [FriendsPanel.jsx](src/components/friends/FriendsPanel.jsx) statt eines
  sofortigen `inviteToLobby()`-Aufrufs eine kleine Box mit Standardtext oder
  freiem Feld. Absenden legt zuerst ganz normal die `lobby_invites`-Zeile an,
  danach ruft [sendInvitePush.js](src/lib/sendInvitePush.js)
  `/api/send-invite-push` auf — schlägt der Push-Versand fehl, bleibt die
  Einladung trotzdem gültig, `sendInvitePush()` wirft deshalb nie.
- **Der Versand läuft ausschließlich über Vercel** (`api/send-invite-push.js`,
  braucht `SUPABASE_SERVICE_ROLE_KEY` + `VAPID_PRIVATE_KEY`, beide ohne
  `VITE_`-Präfix und nur im Vercel-Dashboard gesetzt). Die Firebase-Hosting-
  Kopie hat keine eigenen Functions — ihr Client ruft denselben Vercel-
  Endpunkt über die volle URL auf (`VITE_API_BASE_URL`), das macht ihn zu
  einer Cross-Origin-Anfrage, daher die CORS-Behandlung dort. Autorisiert wird
  **nicht** über die Origin (reine Browser-Bremse), sondern serverseitig:
  Access-Token echt? Existiert wirklich eine `lobby_invites`-Zeile für genau
  dieses Aufrufer/Ziel-Paar? Erst dann wird gesendet.
- Tote Abos (Push-Dienst antwortet 404/410, z. B. nach Berechtigungsentzug)
  räumt `api/send-invite-push.js` bei jedem Versandversuch selbst aus
  `push_subscriptions` auf.

## Hosting: zwei Deployments, ein Backend

Die App läuft parallel auf zwei Hosts, beide zeigen auf **dasselbe**
Supabase-Projekt (`wlgvwpkqtiymlpctgufb`) — Hosting ist reine Auslieferung
von `dist/`, Lobby und Spielzustand leben in Supabase. Jemand auf der einen
URL kann deshalb problemlos mit jemandem auf der anderen spielen, solange
beide denselben Stand ausliefern.

| Ziel | URL | Deploy |
|---|---|---|
| Vercel (primär) | production-Domain im Vercel-Dashboard | automatisch bei Push auf `main` |
| Firebase Hosting | https://party-box-45d2b.web.app | **manuell**, s. u. |

**Nach jedem `git push` auf `main`, das `dist/`-relevanten Code ändert
(alles außer reinen Doku-/Migrations-Commits), zusätzlich auf Firebase
Hosting deployen** — sonst läuft dort weiter eine alte Version und die
beiden Deployments laufen auseinander:

```bash
npm run build && firebase deploy --only hosting --project party-box-45d2b
```

Config in [firebase.json](firebase.json) / [.firebaserc](.firebaserc)
(Public-Dir `dist`, SPA-Rewrite auf `index.html`, wie bei Vercel — keine
eigene Firebase-Hosting-Historie außer diesen beiden Dateien, das Original-
Setup von vor der Supabase-Migration existierte nur außerhalb des Repos).
Firebase-CLI ist bereits eingeloggt, kein erneuter `firebase login` nötig.

`VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` kommen beim lokalen Build aus
`.env.local` — dieselben Werte, die auch Vercel als Environment-Variable
gesetzt hat (s. Fallen unten). Ein Build mit abweichenden Werten würde
gegen ein anderes Supabase-Projekt laufen und beide Deployments würden
NICHT mehr zusammenspielen können.

## Fallen beim Arbeiten am Code

- **Zwei getrennte Env-Variablensätze für Vercel:** `VITE_SUPABASE_URL` /
  `VITE_SUPABASE_ANON_KEY` (mit `VITE_`-Präfix, backt Vite zur **Build-Zeit** in den
  Client-Bundle ein — ohne sie wirft [supabase.js](src/lib/supabase.js) beim Laden und die
  App bleibt leer) vs. `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` (ohne Präfix, nur für
  `api/keep-alive.js` und `api/send-invite-push.js`, niemals im Client). Nach Ändern der
  `VITE_`-Variablen ist ein Redeploy nötig, ein reines Hinzufügen reicht nicht. Dasselbe
  Muster bei den VAPID-Schlüsseln: `VITE_VAPID_PUBLIC_KEY` (Client) und `VAPID_PUBLIC_KEY`
  (Server, identischer Wert, zwei Namen) vs. `VAPID_PRIVATE_KEY` (nur Server, echtes
  Geheimnis). Siehe [.env.example](.env.example).
- **Realtime liefert verpasste Events nach einem Verbindungsabriss nicht nach.** Bricht der
  WebSocket kurz ab (Displaysperre, Hintergrund-Tab) und reconnectet automatisch, bleibt der
  Client sonst auf altem Stand eingefroren. `useLobby.js` refetcht deshalb bei jedem
  `SUBSCRIBED`-Status aktiv; `useFriends.js` hat diese Absicherung **noch nicht**.
- `src/App.css` und `src/assets/*` werden nirgends importiert (toter Code).
- `autoprefixer` + `postcss` sind DevDependencies ohne Config — Tailwind v4 braucht sie nicht.
