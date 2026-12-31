# Codemap: Frontend

Stand: 11.12.2026. Kein Router, kein Redux/Context: vier Hooks in `App.jsx`, Props nach unten.

## Einstieg

| Datei | Aufgabe |
|---|---|
| `src/main.jsx` | rendert `App`; im Dev-Server mit `?devLab=1` stattdessen das Entwicklungslabor |
| `src/App.jsx` | ruft die Hooks auf, hält Profil-Dialog-Zustand, reicht alles an `GameRouter` |
| `src/components/GameRouter.jsx` | ohne Lobby → `WelcomeScreen`; Lobby wartet → `LobbyWaitingScreen`; Spiel läuft → `switch (lobby.currentGame)` auf die Engine; Host weg → `GamePausedScreen` |
| `src/components/GameHeader.jsx` | gemeinsamer Kopf über allen Engines: in den Einstellungen (`SETUP_PHASES` in `GameRouter`) oben links „← Lobby“, rechts das Spielmenü (Neustart nur im laufenden Spiel). Beide Knöpfe klappen beim Scrollen auf das Symbol ein |

## Hooks (`src/hooks/`, TypeScript)

| Hook | Liefert | Hinweise |
|---|---|---|
| `useAuth.ts` | `user: AppUser` (Supabase-User + `uid`/`isAnonymous`), `userData: UserData`, `register`/`login` (Name#1234 oder E-Mail)/Passwort, `loginWithGoogle` (nur mit `VITE_GOOGLE_LOGIN`), `needsUsername`, `setUsername`, `setEmail`, `ownEmail`, Avatar | meldet jeden Besucher anonym an; verwaiste Sitzung → `ensureAnonymous` |
| `useLobby.ts` | `lobby: LobbyView`, `lobbyId`, `lobbyCode`, `isHost`, `onlineIds`, `handleCreateLobby`/`handleJoinLobby`/`joinLobby` (Grund als Ergebnis, für Einladungen)/`leaveLobby`, `updateLobbyStatus`, `kickPlayer`, `promotePlayer`, `claimHost` | ein Realtime-Kanal pro Lobby, Refetch bei jedem Event und bei `SUBSCRIBED`; optimistische Patches |
| `useFriends.ts` | Freunde, Anfragen, Einladungen, Beitrittsanfragen, zuletzt Mitspielende, `badgeCount`; löst Mitteilungen aus | Realtime auf eigene Zeilen, Refetch bei `SUBSCRIBED` und beim Zurückkommen, bei offenem Reiter zusätzlich beim Öffnen, bei jedem Kommen und Gehen in der Lobby und alle 10 s |
| `usePresence.ts` | `Set` der Online-IDs; `usePresenceHeartbeat` schreibt `touch_presence` | öffentlicher Presence-Kanal |
| `useWakeLock.ts` | hält den Bildschirm an, solange aktiv | Jeopardy am Fernseher; Tabu und Activity haben noch eigene Fassungen |
| `useInstallPrompt.ts` | Plattform, Standalone-Erkennung, `promptInstall` | für `InstallBanner` |
| `usePushNotifications.ts` | Stand der Mitteilungen, einschalten, Abo erneuern, beim Abmelden löschen | Web Push (VAPID), s. [pwa-push.md](../pwa-push.md) |

## Komponenten (`src/components/`)

| Ordner/Datei | Inhalt |
|---|---|
| `lobby/` | `WelcomeScreen` (Nickname, erstellen/beitreten), `LobbyWaitingScreen` (Einladen, Spielerliste, Gesamtpunkte, Kacheln aus `constants/games.ts`), `GamePausedScreen`, `HostOfflineBanner` (Host 30 s offline → „Partyleitung übernehmen“; hängt in `App.jsx`, gilt also in Lobby und allen Spielen) |
| `auth/` | `AuthMenu` (oben rechts), `AuthSheet` (Anmelden, Registrieren, Passwort), `ProfileModal` (Reiter Profil/Freunde/Einladungen), `CopyName`, `AvatarCropModal` |
| `friends/` | **`Avatar.jsx` (einzige Stelle, die ein Profilbild rendert)**, `FriendsPanel`, `RequestCards` (Karten für Einladungen und Anfragen), `QrScanner` |
| `SetupShell.tsx` | Rahmen der Spieleinstellungen: Startknopf mit Sperrgrund immer sichtbar, `SetupSection`, `Choice` (eine oder mehrere, lange Listen mit `grid` in zwei Spalten), `AllOrNone`, `SecondsChoice`, `Stepper`, `MoreRules`. Bereich `everyone` dürfen auch Mitspieler bedienen |
| `Sheet.tsx`, `PushCard.tsx`, `ui.ts` | Fenster über der App, Frage nach Mitteilungen, gemeinsame Tailwind-Klassen für Felder und Knöpfe |
| `RosterPanel.jsx` | Mitspielerliste der Ein-Handy-Modi und von Jeopardy am Fernseher (Gäste ohne Account) |
| `InstallBanner.jsx`, `InstallSteps.tsx` | Hinweis „Zum Startbildschirm hinzufügen“, Schritte für iPhone und Android (auch in `PushCard`) |
| `dev/DevPlayerLab.jsx` | nur Dev: mehrere Spieler in iframes (`?testSession=spieler-N`), per `postMessage` in eine Lobby |

## Gemeinsame Daten und Helfer

| Datei | Inhalt |
|---|---|
| `src/constants/games.ts` | Spielekatalog: Titel, Kurztext, Mindestspielerzahl (nur Anzeige), Symbol, Farbe. Neues Spiel hier eintragen |

## PWA

- `src/sw.js`: `injectManifest`, precacht **nur** Build-Artefakte, behandelt `push`/`notificationclick`.
- `public/manifest.json`, Icons nur über `node scripts/generate-icons.mjs`.
- Regeln und Fallen: [CLAUDE.md](../../CLAUDE.md) „PWA und Push“, [known-issues.md](../known-issues.md) §6–8.

## Konventionen

Tailwind inline, dunkles `slate-900`-Theme, `rounded-3xl`, einfarbige Buttons, `lucide-react`-Icons.
Überschriften mit `font-display` (Bricolage Grotesque, `src/assets/fonts/`, in `index.css` eingebunden). Banner am unteren
Rand tragen `data-bottom-banner`, damit Seiten darunter Platz lassen können.
Destruktive Aktionen mit `window.confirm`. Komponenten-Tests: Props + `vi.fn()`, Vorlage
`lobby/GamePausedScreen.test.jsx`.
